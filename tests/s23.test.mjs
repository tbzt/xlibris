// S23 : serre-livres, « Que lire ensuite ? ».
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shelfRuns } from '../js/arrangement.js';
import { pileOf, seriesFollowUps, suggestNext } from '../js/next-read.js';

const book = (id, meta, extra = {}) => ({
  id, type: 'bd', possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, lecture: { statut: null }, ...extra,
});
const reading = (statut, fin = null) => ({ lecture: { statut, debut: null, fin } });

test('Serre-livres : une plaque par suite de deux volumes ou plus, rien pour un groupe d\'une seule série', () => {
  const items = [
    book('a1', { serie: 'Astérix', tome: '1' }), book('a2', { serie: 'Astérix', tome: '2' }),
    book('seul', {}),
    book('n1', { gamme: 'Néon Fracture' }),
    book('t1', { serie: 'Tintin', tome: '1' }), book('t2', { serie: 'tintin', tome: '2' }),
  ];
  assert.deepEqual(shelfRuns(items).map(({ name, items: members }) => [name, members.length]),
    [['Astérix', 2], [null, 1], [null, 1], ['Tintin', 2]]);
  const single = [items[0], items[1]];
  assert.deepEqual(shelfRuns(single).map(({ name, items: members }) => [name, members.length]), [[null, 2]]);
  assert.deepEqual(shelfRuns([]), [{ name: null, items: [] }]);
});

test('Que lire ensuite ? : suite de série, plus ancien, hasard, sans doublon', () => {
  const items = [
    book('b1', { serie: 'Blacksad', tome: '1' }, reading('lu', '2026-11-02')),
    book('b2', { serie: 'Blacksad', tome: '2' }, reading('lu', '2026-12-01')),
    book('b3', { serie: 'Blacksad', tome: '3' }, { ...reading('pile'), dates: { ajout: '2026-10-01T10:00:00Z' } }),
    book('b4', { serie: 'Blacksad', tome: '4' }, reading('pile')),
    book('vieux', {}, { ...reading('pile'), dates: { ajout: '2024-01-15T10:00:00Z' } }),
    book('x', {}, reading('pile')),
    book('y', {}, reading('pile')),
    book('wish', {}, { ...reading('pile'), possession: 'wishlist' }),
    { ...book('disque', {}, reading('pile')), type: 'cd' },
    book('lu', {}, reading('lu')),
  ];
  assert.deepEqual(pileOf(items).map(({ id }) => id), ['b3', 'b4', 'vieux', 'x', 'y']);
  assert.deepEqual(seriesFollowUps(items).map(({ item, raison }) => [item.id, raison]), [['b3', 'Suite de Blacksad (tome 2 lu)']]);
  const picks = suggestNext(items, () => 0);
  assert.deepEqual(picks.map(({ item }) => item.id), ['b3', 'vieux', 'b4']);
  assert.match(picks[1].raison, /depuis le 15\/01\/2024/);
  assert.equal(picks[2].raison, 'Au hasard de la pile');
  assert.equal(new Set(suggestNext(items, () => 0.99).map(({ item }) => item.id)).size, 3);
  assert.deepEqual(suggestNext([book('seul', {}, reading('pile'))]).map(({ item }) => item.id), ['seul']);
  assert.deepEqual(suggestNext([]), []);
  // Tome en cours : la suite vient après lui.
  const current = [book('c1', { serie: 'S', tome: '1' }, reading('en_cours')), book('c2', { serie: 'S', tome: '2' }, reading('pile'))];
  assert.equal(seriesFollowUps(current)[0].raison, 'Suite de S (tome 1 en cours)');
});
