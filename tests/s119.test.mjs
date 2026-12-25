// S119 : un genre sûr. Une déduction ne sert pas de preuve, se dit, et suit son origine ; une seule orthographe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBulk } from '../js/bulk.js';
import { categoryOf } from '../js/catalog.js';
import { inFamily } from '../js/deduce.js';
import { genreSpellings } from '../js/diagnosis.js';
import { deducedStyles, fieldState, solidGenre, solidStyles } from '../js/evidence.js';
import { spellingKey } from '../js/genre.js';
import { applyEdit } from '../js/item-edit.js';
import { buildPiles, settleCard } from '../js/piles.js';
import { localProposals } from '../js/proposals.js';
import { filterItems, NO_GENRE, searchItems } from '../js/search.js';

const D = '2026-12-25';
const vol = (id, type, meta = {}) => ({ id, type, possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: id, ...meta }, lecture: { statut: null }, sources: [{ nom: 'manuel', date: D, champs: Object.keys(meta) }] });
const texts = (items, memory = null) => localProposals(items, memory, D).map(({ item, text }) => `${item.id} ${text}`);
const applied = (items) => { const list = localProposals(items, null, D); return items.map((item) => list.filter((one) => one.item.id === item.id).reduce((now, one) => one.apply(now), item)); };

test('Un seul genre saisi : les tomes déduits ne comptent pas comme preuves, et suivent la correction', () => {
  const tome = (n, meta = {}) => vol(`t${n}`, 'livre', { serie: 'S', tome: String(n), ...meta });
  let items = [tome(1, { genre: 'Horreur' })];
  for (const n of [2, 3]) items.push(inFamily(tome(n), items, D));
  assert.deepEqual(items.map(({ meta }) => meta.genre), ['Horreur', 'Horreur', 'Horreur']);
  assert.deepEqual(items.map(solidGenre), ['Horreur', null, null]);
  assert.deepEqual(texts([...items, tome(4)]), ['t4 genre : Horreur, comme votre autre volume de la série « S »']);

  items[0] = applyEdit(items[0], { genre: 'Policier' }, D);
  assert.deepEqual(texts(items), ['t2', 't3'].map((id) => `${id} genre : Policier au lieu de « Horreur » (déduit), comme votre autre volume de la série « S »`));
  assert.deepEqual(texts(items, { refus: { t2: ['policier'] } }).length, 1, 'refusé : ne revient pas');
  items = applied(items);
  assert.deepEqual([items.map(({ meta }) => meta.genre), solidGenre(items[1])], [['Policier', 'Policier', 'Policier'], null]);
  assert.deepEqual(texts(items), []);
});

test('Genre corrigé de votre main : il n\'est plus déduit, et devient une preuve', () => {
  const items = [vol('a', 'jdr', { gamme: 'G', genre: 'Horreur' })];
  const b = applyEdit(inFamily(vol('b', 'jdr', { gamme: 'G' }), items, D), { genre: 'Fantasy' }, D);
  assert.equal(solidGenre(b), 'Fantasy');
  assert.ok(!b.sources.some(({ deduit }) => deduit));
  assert.deepEqual(texts([...items, b, vol('c', 'jdr', { gamme: 'G' })]), [], 'deux avis : rien n\'est déduit');
});

test('Styles : ceux qu\'on ajoute sont à vous, les autres restent déduits ; vidés, ils ne reviennent pas', () => {
  const a = vol('a', 'jdr', { gamme: 'G', styles: ['Occulte', 'Enquête'] });
  const b = inFamily(vol('b', 'jdr', { gamme: 'G' }), [a], D);
  assert.deepEqual([deducedStyles(b), solidStyles(b)], [['Occulte', 'Enquête'], []]);
  const more = applyEdit(b, { styles: 'Occulte, Enquête, Historique' }, D);
  assert.deepEqual([deducedStyles(more), solidStyles(more)], [['Occulte', 'Enquête'], ['Historique']]);
  const fewer = applyBulk([more], 'styleRemove', 'Enquête', D).changed[0].after;
  assert.deepEqual([deducedStyles(fewer), solidStyles(fewer)], [['Occulte'], ['Historique']]);
  const none = applyEdit(b, { styles: '' }, D);
  assert.deepEqual([texts([a, none]), none.sources.some(({ deduit }) => deduit)], [[], false]);
  assert.deepEqual(texts([a, applyEdit(inFamily(vol('g', 'livre', { serie: 'S' }), [vol('h', 'livre', { serie: 'S', genre: 'Essai' })], D), { genre: '' }, D), vol('h', 'livre', { serie: 'S', genre: 'Essai' })]), []);
  const old = { ...b, sources: b.sources.map(({ styles, ...source }) => source) };
  assert.deepEqual(deducedStyles(old), ['Occulte', 'Enquête'], 'fiche d\'avant S119');
  assert.equal(fieldState(old, 'styles'), 'deduit');
});

test('Styles déduits : à revoir quand plus aucun volume ne les porte, pas parce qu\'un autre en porte moins', () => {
  const a = vol('a', 'jdr', { gamme: 'G', styles: ['Occulte', 'Enquête'] });
  const b = inFamily(vol('b', 'jdr', { gamme: 'G' }), [a], D);
  assert.deepEqual(texts([a, b, vol('c', 'jdr', { gamme: 'G', styles: ['Occulte'] })]), []);
  const changed = [applyEdit(a, { styles: 'Historique' }, D), b];
  assert.deepEqual(texts(changed), ['b styles : Historique au lieu de « Occulte, Enquête » (déduits), comme un autre volume de la gamme « G »']);
  const after = applied(changed)[1];
  assert.deepEqual([after.meta.styles, deducedStyles(after)], [['Historique'], ['Historique']]);
});

test('Orthographes : la plus fréquente, l\'application départage, une abréviation ne gagne jamais', () => {
  assert.equal(spellingKey('Super-héros'), spellingKey('superhéros'));
  assert.equal(spellingKey('Enquêtes'), spellingKey('enquête'));
  assert.notEqual(spellingKey('Fantasy'), spellingKey('Fantastique'));
  const g = (...names) => names.map((genre, n) => vol(`v${n}`, 'livre', { genre }));
  assert.deepEqual([...genreSpellings(g('SF', 'SF', 'SF', 'Science-fiction'))], [['SF', 'Science-fiction']]);
  assert.deepEqual([...genreSpellings(g('Science Fiction', 'Science-fiction'))], [['Science Fiction', 'Science-fiction']]);
  assert.deepEqual([...genreSpellings(g('Science Fiction', 'Science Fiction', 'Science-fiction'))], [['Science-fiction', 'Science Fiction']]);
  assert.equal(genreSpellings(g('Conte', 'Contes')).size, 0, 'égalité sans nom proposé');
  assert.equal(genreSpellings(g('SF', 'sf')).size, 0);
  assert.equal(genreSpellings([vol('a', 'album', { genre: 'Hip Hop' }), vol('b', 'album', { genre: 'Hip-Hop' })]).size, 0);
});

test('Orthographes : proposées dans l\'Entretien, appliquées sans perdre la provenance, laissées pour de bon', () => {
  const items = [vol('a', 'livre', { genre: 'Science-fiction' }), vol('b', 'livre', { genre: 'SF', styles: ['Science Fiction', 'Enquêtes'] }), vol('c', 'jdr', { gamme: 'G', styles: ['Enquête'] })];
  const card = buildPiles(items, null, D).valider.find(({ item }) => item.id === 'b');
  assert.match(card.lignes[0].texte, /« SF » à écrire « Science-fiction »/);
  const { item } = settleCard(card, { coches: new Set([card.lignes[0].cle]) }, null, D);
  assert.deepEqual([item.meta.genre, item.meta.styles], ['Science-fiction', ['Enquête']]);
  const { upkeep } = settleCard(card, { coches: new Set() }, null, D);
  assert.ok(!buildPiles(items, upkeep, D).valider.some((one) => one.item.id === 'b'));

  const d = inFamily(vol('d', 'jdr', { gamme: 'H' }), [vol('e', 'jdr', { gamme: 'H', styles: ['Enquêtes'] })], D);
  const [, renamed] = applied([items[2], d, vol('f', 'jdr', { styles: ['Enquête'] })]);
  assert.deepEqual([renamed.meta.styles, deducedStyles(renamed)], [['Enquête'], ['Enquête']], 'un style déduit réécrit reste déduit');
});

test('Filtre Genre : le genre ou un style ; « sf » aussi', () => {
  const items = [vol('a', 'livre', { genre: 'Science-fiction' }), vol('b', 'livre', { genre: 'Roman', styles: ['Science-fiction'] }), vol('c', 'livre', { styles: ['Enquête'] })];
  assert.deepEqual(filterItems(items, { genre: 'science-fiction' }).map(({ id }) => id), ['a', 'b']);
  assert.deepEqual(filterItems(items, { genre: NO_GENRE }).map(({ id }) => id), ['c']);
  assert.deepEqual(filterItems(items, { style: 'Science-fiction' }).map(({ id }) => id), ['b']);
  assert.deepEqual(searchItems(items, { query: 'sf' }).map(({ id }) => id).sort(), ['a', 'b']);
});

test('Préciser le genre d\'un roman ne le sort pas des Romans', () => {
  const label = (genre) => categoryOf(vol('a', 'livre', { genre })).label;
  assert.deepEqual(['Western', 'Romance', 'Aventure', 'Espionnage', 'SF'].map(label), Array(5).fill('Roman'));
  assert.deepEqual(['Cuisine', 'Historique', 'Biographie'].map(label), ['Livre', 'Livre', 'Documentaire']);
});
