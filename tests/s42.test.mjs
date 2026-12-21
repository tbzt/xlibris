// S42 : accord des nombres (revue design n° 4, D25).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agree, countOf } from '../js/plural.js';

test('Nombre accordé, zéro en toutes lettres sur demande', () => {
  assert.equal(countOf(1, 'volume'), '1 volume');
  assert.equal(countOf(3, 'volume'), '3 volumes');
  assert.equal(countOf(0, 'volume'), '0 volume');
  assert.equal(countOf(0, 'volume', 'volumes', { none: 'aucun volume' }), 'aucun volume');
  assert.equal(countOf(2, 'volume estimé', 'volumes estimés'), '2 volumes estimés');
  assert.equal(countOf(1245, 'volume').replace(/\s/u, ' '), '1 245 volumes');
});

test('Accord d\'un mot seul', () => {
  assert.equal(agree(1, 'reste', 'restent'), 'reste');
  assert.equal(agree(2, 'estimé'), 'estimés');
  assert.equal(agree(0, 'estimé'), 'estimé');
});
