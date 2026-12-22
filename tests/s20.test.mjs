// S20 : Vérifier par titre (numéro de tome, état de la série).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seriesHoldings } from '../js/series.js';
import { parseTitleQuery, verdictByTitle } from '../js/verify.js';

const bd = (id, titre, tome, possession = 'possede', extra = {}) => ({
  id, type: 'bd', possession, supports: ['papier'], meta: { titre, serie: tome ? 'Cartographe' : undefined, tome }, lecture: { statut: null }, ...extra,
});

test('Texte cherché : mots et numéro de tome', () => {
  assert.deepEqual(parseTitleQuery('Cartographe 3'), { words: ['cartographe'], tome: 3 });
  assert.deepEqual(parseTitleQuery('cartographe T3'), { words: ['cartographe'], tome: 3 });
  assert.deepEqual(parseTitleQuery('Cartographe tome 03'), { words: ['cartographe'], tome: 3 });
  assert.deepEqual(parseTitleQuery('1984 Orwell'), { words: ['1984', 'orwell'], tome: null });
  assert.deepEqual(parseTitleQuery('  '), { words: [], tome: null });
});

test('Série : tomes possédés, en wishlist, manquants', () => {
  const items = [bd('a', 'Cartographe', '1'), bd('b', 'Cartographe', '2'), bd('c', 'Cartographe', '5', 'wishlist'), bd('d', 'Germinal')];
  assert.deepEqual(seriesHoldings(items, [items[0]]), [
    { serie: 'Cartographe', type: 'bd', possedes: [1, 2], wishlist: [5], attendus: [], manquants: [3, 4] },
  ]);
  assert.deepEqual(seriesHoldings(items, [items[3]]), []);
});

test('Verdict par titre, toutes bibliothèques', () => {
  const here = { library: { id: 'l1', nom: 'Moi' }, items: [bd('a', 'Cartographe', '1'), bd('b', 'Cartographe', '2'), bd('w', 'Cartographe', '4', 'wishlist')] };
  const kid = { library: { id: 'l2', nom: 'Ado' }, items: [bd('k', 'Les 4 filles du docteur March', null)] };
  const groups = [here, kid];

  const t2 = verdictByTitle(groups, 'cartographe 2');
  assert.equal(t2.kind, 'possede');
  assert.deepEqual(t2.found.map(({ item }) => item.id), ['b']);
  assert.deepEqual(t2.series[0].manquants, [3]);

  const t3 = verdictByTitle(groups, 'cartographe t3');
  assert.equal(t3.kind, 'absent');
  assert.equal(t3.series[0].serie, 'Cartographe'); // la série reste décrite : « il vous manque le 3 »

  assert.equal(verdictByTitle(groups, 'cartographe 4').kind, 'wishlist');
  assert.equal(verdictByTitle(groups, 'Cartographe').total, 3);

  // Un nombre qui fait partie du titre n'est pas pris pour un tome.
  const march = verdictByTitle(groups, '4 filles march');
  assert.equal(march.kind, 'possede');
  assert.equal(march.text, 'Déjà dans « Ado »');

  assert.equal(verdictByTitle(groups, 'tome').kind, 'invalide');
});
