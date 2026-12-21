// S37 : étagères repliables — clés, bascule, tout replier / déplier, réglage nettoyé.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { foldAll, foldedShelves, shelfKey, toggleFold } from '../js/folding.js';

test('Clé d\'une étagère : rangement, rayon, nom', () => {
  assert.equal(shelfKey('type', { rayon: 'BD', name: 'Mangas' }), 'type|BD|Mangas');
  assert.equal(shelfKey('genre', { name: 'Roman' }), 'genre||Roman');
});

test('Replier, déplier, tout replier : les étagères d\'un autre rangement gardent leur état', () => {
  const other = 'genre||Roman';
  let keys = toggleFold([other], 'type||Livres');
  assert.deepEqual(keys, [other, 'type||Livres']);
  assert.deepEqual(toggleFold(keys, 'type||Livres'), [other]);
  const shown = ['type||Livres', 'type||BD', 'type||Disques'];
  keys = foldAll([other, 'type||BD'], shown, true);
  assert.deepEqual(keys.sort(), [other, ...shown].sort());
  assert.deepEqual(foldAll(keys, shown, false), [other]);
});

test('Réglage reçu : liste de textes, sans doublon ni valeur étrangère', () => {
  assert.deepEqual(foldedShelves(null), []);
  assert.deepEqual(foldedShelves('type||BD'), []);
  assert.deepEqual(foldedShelves(['a', 'a', '', 3, 'x'.repeat(201), 'b']), ['a', 'b']);
  assert.equal(foldedShelves(Array.from({ length: 400 }, (_, i) => `k${i}`)).length, 300);
});
