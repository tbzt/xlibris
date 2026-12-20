import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangeItems, hueKey, sortForList, stackFamilies } from '../js/arrangement.js';

const make = (id, meta = {}, rest = {}) => ({
  id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, ...rest,
});
const ids = (items) => items.map((item) => item.id);

test('rangement par rayon (S27) : livres par forme, musique réunie, ludothèque à la fin', () => {
  const items = [make('cd', {}, { type: 'cd' }), make('jdr', {}, { type: 'jdr' }), make('vin', {}, { type: 'vinyle' }),
    make('polar', { genre: 'Policier' }), make('essai', { genre: 'Essai' }), make('autre')];
  const groups = arrangeItems(items, 'type', () => '#000000');
  assert.deepEqual(groups.map((g) => [g.rayon, g.name, ids(g.items)]), [
    ['Livres', 'Romans', ['polar']], ['Livres', 'Essais', ['essai']], ['Livres', 'Autres livres', ['autre']],
    ['Musique', 'Albums', ['cd', 'vin']], ['Ludothèque', 'Jeux de rôle', ['jdr']]]);
});

test('rangement par univers : alphabétique, « Sans univers » en dernier', () => {
  const items = [make('a'), make('b', {}, { univers: { valeur: 'Néon' } }), make('c', {}, { univers: { valeur: 'Cartographe' } })];
  assert.deepEqual(arrangeItems(items, 'univers', () => '#000000').map((g) => g.name), ['Cartographe', 'Néon', 'Sans univers']);
});

test('rangement par teinte : rouge, vert, bleu, puis gris', () => {
  const colors = { gris: '#474C55', bleu: '#23344F', rouge: '#6B2737', vert: '#2F4A3A' };
  const items = Object.keys(colors).map((id) => make(id));
  const [group] = arrangeItems(items, 'teinte', (item) => colors[item.id]);
  assert.deepEqual(ids(group.items), ['vert', 'bleu', 'rouge', 'gris'].sort((a, b) => hueKey(colors[a]) - hueKey(colors[b])));
  assert.equal(ids(group.items).at(-1), 'gris');
  assert.ok(hueKey(colors.rouge) > hueKey(colors.bleu)); // rouge pourpre (346°) après le bleu (217°)
  assert.deepEqual(arrangeItems([], 'teinte', () => '#000000'), []);
});

test('piles : une par série, volumes isolés à part, ordre conservé', () => {
  const items = [make('s1', { serie: 'S' }), make('x'), make('s2', { serie: 's' })];
  assert.deepEqual(stackFamilies(items).map((s) => ids(s.items)), [['s1', 's2'], ['x']]);
});

test('tri de liste : sens, vides à la fin dans les deux sens', () => {
  const items = [make('a', { annee: 2001 }), make('b'), make('c', { annee: 1999 })];
  assert.deepEqual(ids(sortForList(items, 'annee')), ['c', 'a', 'b']);
  assert.deepEqual(ids(sortForList(items, 'annee', true)), ['a', 'c', 'b']);
  const titles = [make('Tome 10'), make('Tome 2')];
  assert.deepEqual(ids(sortForList(titles, 'titre')), ['Tome 2', 'Tome 10']);
  const statuses = [make('x'), make('l', {}, { lecture: { statut: 'lu' } }), make('p', {}, { lecture: { statut: 'pile' } })];
  assert.deepEqual(ids(sortForList(statuses, 'statut')), ['p', 'l', 'x']);
});
