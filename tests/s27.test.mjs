// S27 : rayons, catégories, supports, conversion des anciens types.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  categoryOf, categoryPath, knownCategories, migrateItem, rayonOf, resolveKind, statusLabelsFor,
} from '../js/catalog.js';
import { buildItem } from '../js/merge.js';
import { yearStats } from '../js/reading.js';
import { validateItem } from '../js/schema.js';
import { filterItems } from '../js/search.js';
import { spineSize } from '../js/spine.js';

const item = (id, type, extra = {}, meta = {}) => ({
  id, type, possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, lecture: { statut: null }, ...extra,
});

test('Conversion : cd et vinyle deviennent des albums, support gardé', () => {
  const old = item('v', 'vinyle', { supports: ['vinyle'] });
  assert.deepEqual([migrateItem(old).type, migrateItem(old).supports], ['album', ['vinyle']]);
  assert.deepEqual(migrateItem(item('c', 'cd', { supports: [] })).supports, ['cd']);
  const current = item('b', 'bd');
  assert.equal(migrateItem(current), current); // inchangé, même objet
  assert.deepEqual(validateItem(old), []); // un volume d'avant reste valide
});

test('Ajout : catégorie seule, ancien type ou catégorie:support', () => {
  assert.deepEqual(resolveKind('cd'), { type: 'album', supports: ['cd'] });
  assert.deepEqual(resolveKind('film:bluray'), { type: 'film', supports: ['bluray'] });
  assert.deepEqual(resolveKind('jeu'), { type: 'jeu', supports: ['boite'] });
  assert.deepEqual(resolveKind('manga'), { type: 'manga', supports: ['papier'] });
  const film = buildItem({ meta: { titre: 'Les Marées lentes' }, ids: {}, sources: [] }, { type: 'film:dvd', possession: 'possede' });
  assert.deepEqual([film.type, film.supports, film.lecture], ['film', ['dvd'], { statut: null }]);
  const disc = buildItem({ meta: { titre: 'OK' }, ids: {}, sources: [] }, { type: 'vinyle', possession: 'possede' });
  assert.equal(disc.lecture, undefined); // pas de statut pour la musique
});

test('Catégorie affichée : forme d\'un livre d\'après son genre, rayon, chemin', () => {
  assert.equal(categoryOf(item('p', 'livre', {}, { genre: 'Policier' })).label, 'Roman');
  assert.equal(categoryOf(item('e', 'livre', {}, { genre: 'essai' })).plural, 'Essais');
  assert.equal(categoryOf(item('x', 'livre')).label, 'Livre');
  assert.equal(categoryPath(item('j', 'jdr')), 'Ludothèque › Jeu de rôle');
  assert.equal(rayonOf(item('f', 'serie')), 'films');
  assert.deepEqual(knownCategories([item('j', 'jdr'), item('r', 'livre', {}, { genre: 'Roman' }), item('a', 'cd')]), ['Roman', 'Album', 'Jeu de rôle']);
});

test('Statuts selon l\'activité ; filtres Rayon et Catégorie ; recherche par support', () => {
  assert.equal(statusLabelsFor(item('f', 'film')).lu, 'Vu');
  assert.equal(statusLabelsFor(item('g', 'jeu')).pile, 'À jouer');
  assert.equal(statusLabelsFor(item('a', 'album')), null);
  const items = [item('f', 'film', { supports: ['bluray'] }), item('r', 'livre', {}, { genre: 'Roman' }), item('a', 'album', { supports: ['vinyle'] })];
  assert.deepEqual(filterItems(items, { rayon: 'films' }).map(({ id }) => id), ['f']);
  assert.deepEqual(filterItems(items, { type: 'Roman' }).map(({ id }) => id), ['r']);
  assert.deepEqual(filterItems(items, { query: 'blu-ray' }).map(({ id }) => id), ['f']);
  assert.deepEqual(filterItems(items, { query: 'vinyle' }).map(({ id }) => id), ['a']);
});

test('Bilan : lectures seulement ; dos : taille selon le support', () => {
  const day = '2026-03-01';
  const stats = yearStats([item('l', 'livre', { lecture: { statut: 'lu', fin: day } }), item('f', 'film', { lecture: { statut: 'lu', fin: day } })], 2026);
  assert.equal(stats.lus, 1);
  assert.ok(spineSize(item('v', 'album', { supports: ['vinyle'] })).height > spineSize(item('c', 'album', { supports: ['cd'] })).height);
  assert.equal(spineSize(item('j', 'jeu', { supports: ['boite'] })).width, 48);
});
