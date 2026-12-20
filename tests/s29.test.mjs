// S29 : emprunts à la médiathèque ; catégorie d'un disque d'après MusicBrainz.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  addDays, borrow, dueBorrows, dueText, extendBorrow, giveBackBorrowed, isAtHome, knownLenders, readOnSite,
} from '../js/borrow.js';
import { applyBulk } from '../js/bulk.js';
import { kindLabel, resolveKind } from '../js/catalog.js';
import { applyEdit } from '../js/item-edit.js';
import { verdictAcross } from '../js/libraries.js';
import { detectedKind } from '../js/merge.js';
import { suggestNext } from '../js/next-read.js';
import { markBought, yearStats } from '../js/reading.js';
import { validateItem } from '../js/schema.js';
import { filterItems } from '../js/search.js';
import { rowsToItems } from '../js/spreadsheet.js';
import { releaseCategory, releaseKind } from '../js/sources/musicbrainz.js';

const TODAY = '2026-12-20';
const item = (id, type = 'livre', extra = {}, meta = {}) => ({
  id, type, possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, lecture: { statut: null }, ...extra,
});

test('Emprunt chez moi : trois semaines par défaut, souhait retiré, valide', () => {
  const borrowed = borrow(item('a', 'livre', { possession: 'wishlist', souhait: { envie: 1 } }), { lieu: '  Médiathèque  Zola ' }, TODAY);
  assert.deepEqual(borrowed.emprunt, { lieu: 'Médiathèque Zola', depuis: TODAY, retour: '2027-01-10', rendu: null });
  assert.equal(borrowed.possession, 'emprunte');
  assert.equal('souhait' in borrowed, false);
  assert.ok(isAtHome(borrowed));
  assert.deepEqual(validateItem(borrowed), []);
  assert.throws(() => borrow(item('b'), { depuis: TODAY, retour: '2026-12-01' }, TODAY), /retour avant le début/);
  assert.deepEqual(validateItem({ ...item('c'), possession: 'emprunte' }), ['emprunt : lieu attendu']);
});

test('Lu sur place : rendu le jour même, statut Lu ; un disque garde son absence de statut', () => {
  const read = readOnSite(item('a'), {}, TODAY);
  assert.deepEqual([read.emprunt.lieu, read.emprunt.rendu, read.lecture.statut, read.lecture.fin], ['Médiathèque', TODAY, 'lu', TODAY]);
  assert.equal(isAtHome(read), false);
  const disc = readOnSite(item('d', 'album', { supports: ['cd'] }), {}, TODAY);
  assert.equal(disc.lecture.statut, null);
});

test('Rendu, prolongé, acheté', () => {
  const borrowed = borrow(item('a'), { depuis: '2026-12-01', retour: '2026-12-22' }, TODAY);
  assert.equal(giveBackBorrowed(borrowed, TODAY).emprunt.rendu, TODAY);
  assert.equal(extendBorrow(borrowed, TODAY).emprunt.retour, '2027-01-12'); // trois semaines après l'ancienne date
  const late = borrow(item('b'), { depuis: '2026-11-01', retour: '2026-11-22' }, TODAY);
  assert.equal(extendBorrow(late, TODAY).emprunt.retour, addDays(TODAY, 21)); // retard : à partir d'aujourd'hui
  const bought = markBought(borrowed, TODAY);
  assert.deepEqual([bought.possession, 'emprunt' in bought], ['possede', false]);
  assert.throws(() => giveBackBorrowed(item('c'), TODAY), /pas emprunté/);
});

test('Rappels : à rendre dans trois jours ou en retard, le plus urgent d\'abord', () => {
  const soon = borrow(item('soon'), { depuis: '2026-12-01', retour: '2026-12-22' }, TODAY);
  const late = borrow(item('late'), { depuis: '2026-11-01', retour: '2026-12-18' }, TODAY);
  const far = borrow(item('far'), {}, TODAY);
  const back = giveBackBorrowed(late, TODAY);
  assert.deepEqual(dueBorrows([soon, late, far, back], TODAY).map(({ item: { id }, jours }) => [id, jours]), [['late', -2], ['soon', 2]]);
  assert.deepEqual([0, 1, 4, -1, -3].map(dueText), ['à rendre aujourd\'hui', 'à rendre demain', 'à rendre dans 4 jours', 'en retard de 1 jour', 'en retard de 3 jours']);
});

test('Filtres, médiathèques connues, Vérifier, Bilan', () => {
  const home = borrow(item('home'), { lieu: 'Zola', depuis: '2026-12-10' }, TODAY);
  const read = readOnSite(item('read', 'livre', {}, { pages: 200 }), { lieu: 'Bourg' }, '2026-12-01');
  const items = [home, read, item('mine')];
  assert.deepEqual(filterItems(items, { possession: 'emprunte', emprunt: 'chez_moi' }).map(({ id }) => id), ['home']);
  assert.deepEqual(filterItems(items, { emprunt: 'rendu' }).map(({ id }) => id), ['read']);
  assert.deepEqual(filterItems(items, { query: 'zola' }).map(({ id }) => id), ['home']);
  assert.deepEqual(knownLenders(items), ['Zola', 'Bourg', 'Médiathèque']);
  const library = { id: 'l', nom: 'Moi' };
  assert.equal(verdictAcross([{ library, items: [read] }], (list) => list).text, 'Déjà lu, emprunté (Bourg)');
  assert.equal(verdictAcross([{ library, items: [home] }], (list) => list).text, 'Emprunté, chez vous (Zola)');
  const stats = yearStats(items, 2026);
  assert.deepEqual([stats.lus, stats.lusEmpruntes], [1, 1]);
});

test('Que lire ensuite ? : l\'emprunt pas encore lu passe en tête', () => {
  const pile = [item('p1', 'livre', { lecture: { statut: 'pile' }, dates: { ajout: '2026-01-01' } })];
  const home = borrow(item('home'), { depuis: '2026-12-01', retour: '2026-12-22' }, TODAY);
  const [first, second] = suggestNext([...pile, home], () => 0, TODAY);
  assert.equal(first.item.id, 'home');
  assert.match(first.raison, /Médiathèque.*à rendre dans 2 jours/);
  assert.equal(second.item.id, 'p1');
});

test('Modifier, actions groupées, tableur', () => {
  const borrowed = borrow(item('a'), { depuis: '2026-12-01' }, TODAY);
  const edited = applyEdit(borrowed, { possession: 'emprunte', empruntLieu: 'Zola', empruntDepuis: '2026-12-01', empruntRetour: '2026-12-29', empruntRendu: '' }, TODAY);
  assert.deepEqual(edited.emprunt, { lieu: 'Zola', depuis: '2026-12-01', retour: '2026-12-29', rendu: null });
  assert.equal('emprunt' in applyEdit(borrowed, { possession: 'possede' }, TODAY), false);
  const { changed, unchanged } = applyBulk([borrowed, item('b')], 'giveBack', '', TODAY);
  assert.deepEqual([changed.length, unchanged, changed[0].after.emprunt.rendu], [1, 1, TODAY]);
  const [viaBulk] = applyBulk([item('c')], 'possession', 'emprunte', TODAY).changed.map(({ after }) => after);
  assert.deepEqual([viaBulk.possession, viaBulk.emprunt.retour], ['emprunte', '2027-01-10']);
  const { items } = rowsToItems([['Les Jardins', 'Médiathèque']], ['titre', 'possession'], { date: TODAY });
  assert.deepEqual([items[0].possession, items[0].emprunt.rendu], ['emprunte', TODAY]);
});

test('Disque : catégorie d\'après le groupe de parutions MusicBrainz (échantillon réel)', async () => {
  const samples = JSON.parse(await readFile(new URL('../docs/samples/musicbrainz-types.json', import.meta.url), 'utf8'));
  const kinds = Object.fromEntries(Object.entries(samples).map(([key, { releases }]) => [key, releases.map(releaseKind)]));
  assert.deepEqual(kinds, {
    single: ['single:cd', 'single:cd'], ep: ['single:cd', 'single:cd'], compilation: ['compilation:cd', 'compilation:cd'], soundtrack: ['bo:cd', 'bo:cd'],
  });
  assert.equal(releaseCategory({ 'primary-type': 'Album' }), 'album');
  assert.equal(releaseKind({ media: [{ format: '12" Vinyl' }], 'release-group': { 'primary-type': 'Album' } }), 'vinyle');
  assert.deepEqual(resolveKind('bo:vinyle'), { type: 'bo', supports: ['vinyle'] });
  assert.equal(kindLabel('single:cd'), 'Single, EP — CD');
  assert.equal(detectedKind({ discogs: { fields: { type: 'cd' } }, musicbrainz: { fields: { type: 'compilation:cd' } } }), 'compilation:cd');
  assert.equal(detectedKind({ discogs: { fields: { type: 'vinyle' } } }), 'vinyle');
});

test('Bilan réel : les lectures personnelles reprennent la possession du volume (emprunt compté)', async () => {
  const { enrichReadings } = await import('../js/insights.js');
  const { readingsAsItems, readingKey } = await import('../js/libraries.js');
  const read = readOnSite(item('read', 'livre', {}, { pages: 200 }), { lieu: 'Bourg' }, '2026-12-01');
  const readings = readingsAsItems([{ key: readingKey('lib', 'read'), bibliotheque: 'lib', item: 'read', lecture: read.lecture, volume: { titre: 'read', type: 'livre' } }]);
  const byKey = new Map([[readingKey('lib', 'read'), read]]);
  assert.equal(yearStats([read], 2026, enrichReadings(readings, byKey)).lusEmpruntes, 1);
});
