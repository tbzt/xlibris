// S28 : actions groupées (genre, étiquettes, emplacement, catégorie, statut, possession).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BULK_STATUS_LABELS, applyBulk, sharedValue, statusWordsFor, tagCoverage } from '../js/bulk.js';
import { validateItem } from '../js/schema.js';

const DATE = '2026-12-20';
const item = (id, type = 'livre', extra = {}, meta = {}) => ({
  id, type, possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, lecture: { statut: null }, ...extra,
});
const afters = ({ changed }) => changed.map(({ after }) => after);

test('Genre : posé sur tous, provenance manuelle, déjà à jour laissé', () => {
  const items = [item('a', 'livre', {}, { genre: 'Roman' }), item('b'), item('c')];
  const result = applyBulk(items, 'genre', ' Roman ', DATE);
  assert.equal(result.unchanged, 1);
  assert.deepEqual(afters(result).map(({ meta }) => meta.genre), ['Roman', 'Roman']);
  assert.ok(afters(result)[0].sources.some(({ nom, champs }) => nom === 'manuel' && champs.includes('genre')));
  const cleared = afters(applyBulk(items, 'genre', '', DATE));
  assert.deepEqual(cleared.map(({ id, meta }) => [id, meta.genre]), [['a', undefined]]); // vide : genre retiré
});

test('Étiquettes : ajout sans doublon (casse, accents), retrait', () => {
  const items = [item('a', 'livre', { etiquettes: ['Noël'] }), item('b')];
  const added = afters(applyBulk(items, 'tagAdd', 'noel, à vendre', DATE));
  assert.deepEqual(added.map(({ etiquettes }) => etiquettes), [['Noël', 'à vendre'], ['noel', 'à vendre']]);
  const removed = applyBulk(added, 'tagRemove', 'NOËL', DATE);
  assert.deepEqual(afters(removed).map(({ etiquettes }) => etiquettes), [['à vendre'], ['à vendre']]);
  const none = afters(applyBulk([item('c', 'livre', { etiquettes: ['x'] })], 'tagRemove', 'x', DATE));
  assert.equal('etiquettes' in none[0], false); // plus d'étiquette : champ retiré
  assert.throws(() => applyBulk(items, 'tagAdd', ' , ', DATE), /au moins une étiquette/);
});

test('Emplacement : posé puis retiré', () => {
  const [after] = afters(applyBulk([item('a')], 'place', 'Salon', DATE));
  assert.equal(after.manuel.emplacement, 'Salon');
  const [cleared] = afters(applyBulk([after], 'place', '', DATE));
  assert.equal(cleared.manuel, undefined);
});

test('Catégorie : supports du nouveau rayon, sinon celui par défaut', () => {
  const items = [item('a', 'livre', { supports: ['papier', 'pdf'] }), item('b', 'album', { supports: ['cd'] })];
  const [bd, fromAlbum] = afters(applyBulk(items, 'type', 'bd', DATE));
  assert.deepEqual([bd.type, bd.supports], ['bd', ['papier', 'pdf']]);
  assert.deepEqual([fromAlbum.type, fromAlbum.supports], ['bd', ['papier']]);
  const [game] = afters(applyBulk([item('c')], 'type', 'jeu', DATE));
  assert.deepEqual(game.supports, ['papier']); // papier existe aussi en ludothèque
  const [film] = afters(applyBulk([item('d')], 'type', 'film', DATE));
  assert.deepEqual(film.supports, ['dvd']);
  for (const result of [bd, fromAlbum, game, film]) assert.deepEqual(validateItem(result), []);
  assert.throws(() => applyBulk(items, 'type', 'inconnu', DATE), /« a » : Catégorie inconnue/);
});

test('Statut en masse : sans date (S56), disques laissés', () => {
  const items = [item('a'), item('b', 'album', { supports: ['cd'] }), item('c', 'film', { supports: ['dvd'] })];
  const result = applyBulk(items, 'statut', 'lu', DATE);
  assert.equal(result.unchanged, 1);
  assert.deepEqual(afters(result).map(({ id, lecture }) => [id, lecture.statut, lecture.fin]), [['a', 'lu', null], ['c', 'lu', null]]);
  const back = afters(applyBulk(afters(result), 'statut', '', DATE));
  assert.deepEqual(back.map(({ lecture }) => lecture.statut), [null, null]);
});

test('Possession : wishlist → possédé note l\'achat et retire le souhait', () => {
  const wished = item('a', 'livre', { possession: 'wishlist', souhait: { envie: 1 } });
  assert.equal(applyBulk([wished, item('b')], 'possession', 'possede', DATE).unchanged, 1);
  const result = applyBulk([wished], 'possession', 'possede', DATE); // plusieurs à la fois : sans date (S86)
  const [bought] = afters(result);
  assert.deepEqual([bought.possession, bought.manuel.dateAchat, 'souhait' in bought], ['possede', DATE, false]);
  const [back] = afters(applyBulk([bought], 'possession', 'wishlist', DATE));
  assert.equal(back.possession, 'wishlist');
});

test('Les volumes d\'origine ne sont pas modifiés (annulation)', () => {
  const original = item('a', 'livre', { etiquettes: ['x'] });
  const copy = structuredClone(original);
  applyBulk([original], 'tagAdd', 'y', DATE);
  applyBulk([original], 'genre', 'Essai', DATE);
  assert.deepEqual(original, copy);
});

test('Panneau : mots des statuts selon la sélection', () => {
  assert.equal(statusWordsFor([item('a', 'film'), item('b', 'film')]).lu, 'Vu');
  assert.equal(statusWordsFor([item('a'), item('b', 'album')]).lu, 'Lu'); // le disque ne compte pas
  assert.equal(statusWordsFor([item('a'), item('b', 'jeu')]), BULK_STATUS_LABELS);
  assert.equal(statusWordsFor([item('a', 'album')]), null);
});

test('Panneau : valeur commune', () => {
  const items = [item('a', 'livre', {}, { genre: 'Roman' }), item('b', 'livre', {}, { genre: 'Roman' })];
  assert.equal(sharedValue(items, (i) => i.meta.genre), 'Roman');
  assert.equal(sharedValue([...items, item('c')], (i) => i.meta.genre), undefined);
  assert.equal(sharedValue([item('c'), item('d')], (i) => i.meta.genre), ''); // aucun n'en a
  assert.equal(sharedValue([], (i) => i.type), undefined);
});

test('Panneau : étiquettes portées puis connues', () => {
  const items = [item('a', 'livre', { etiquettes: ['Noël', 'prêt'] }), item('b', 'livre', { etiquettes: ['noel'] })];
  assert.deepEqual(tagCoverage(items, ['Noël', 'à vendre', 'prêt', 'zèbre'], 3), [
    { tag: 'Noël', count: 2 }, { tag: 'prêt', count: 1 }, { tag: 'à vendre', count: 0 },
  ]);
  assert.equal(tagCoverage(items, [], 1).length, 2); // les étiquettes portées sont toutes gardées
});
