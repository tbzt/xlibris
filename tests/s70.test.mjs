// S70 : défauts trouvés en passant toutes les pages en revue.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareRange, rangeTimeline } from '../js/ranges.js';
import { longestWord } from '../js/words.js';

test('Chronologie d\'une gamme sans liste lue : les volumes de la bibliothèque y sont, une fois chacun', () => {
  const item = (id, titre, annee) => ({ id, type: 'jdr', possession: 'possede', meta: { titre, gamme: 'Lanternes', annee }, ids: {} });
  const items = [item('b', 'Écran', 2024), item('a', 'Livre de base', 2023), item('c', 'Aides de jeu', null)];
  const comparison = compareRange(undefined, items, 'Lanternes');
  assert.equal(comparison.connue, false);
  const years = rangeTimeline(comparison);
  assert.deepEqual(years.map(({ annee, entrees }) => [annee, entrees.map(({ item: { id } }) => id)]), [[2023, ['a']], [2024, ['b']], [null, ['c']]]);
});

test('Mot le plus long d\'un titre : il décide de la taille, traits d\'union et barres coupent', () => {
  assert.equal(longestWord('SF'), 2);
  assert.equal(longestWord('Médiéval-fantastique'), 11);
  assert.equal(longestWord('Policier / thriller'), 8);
  assert.equal(longestWord('Anticonstitutionnellement'), 25);
  assert.equal(longestWord(''), 1);
});
