// S38 : repli au mur et par rayon — clés de rayon, découpage en rayons, en-têtes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byRayon, foldAll, hasRayons, rayonCount, rayonKey, repeatsRayon, shelfKey } from '../js/folding.js';

const groups = [
  { name: 'Romans', rayon: 'Livres', items: [1, 2, 3] },
  { name: 'Bandes dessinées', rayon: 'Livres', items: [4] },
  { name: 'Albums', rayon: 'Musique', items: [5, 6] },
  { name: 'Films', rayon: 'Films', items: [7] },
];

test('Clé de rayon distincte de celle d\'une catégorie', () => {
  assert.equal(rayonKey('type', 'Livres'), 'type|Livres');
  assert.notEqual(rayonKey('type', 'Livres'), shelfKey('type', { rayon: 'Livres', name: '' }));
});

test('Rayons : seulement si chaque groupe en a un, et s\'il y a plus d\'un groupe', () => {
  assert.equal(hasRayons(groups), true);
  assert.equal(hasRayons([groups[0]]), false);
  assert.equal(hasRayons([...groups, { name: 'Roman', items: [] }]), false);
});

test('Découpage en rayons, en gardant l\'ordre', () => {
  assert.deepEqual(byRayon(groups).map(({ rayon, groups: members }) => [rayon, members.length]),
    [['Livres', 2], ['Musique', 1], ['Films', 1]]);
});

test('En-tête de rayon et catégorie qui répète son rayon', () => {
  assert.equal(rayonCount(groups.slice(0, 2)), '2 catégories · 4 volumes');
  assert.equal(rayonCount([groups[2]]), '1 catégorie · 2 volumes');
  assert.equal(repeatsRayon([groups[3]]), true);
  assert.equal(repeatsRayon([groups[2]]), false);
  assert.equal(repeatsRayon(groups.slice(0, 2)), false);
});

test('Tout replier les rayons puis tout déplier : rayons et catégories rouverts, autres rangements gardés', () => {
  const other = 'genre||Roman';
  const rayons = ['type|Livres', 'type|Musique'];
  const categories = ['type|Livres|Romans', 'type|Musique|Albums'];
  let keys = foldAll([other, categories[0]], rayons, true);
  assert.deepEqual(keys.sort(), [other, categories[0], ...rayons].sort());
  keys = foldAll(keys, [...rayons, ...categories], false);
  assert.deepEqual(keys, [other]);
});
