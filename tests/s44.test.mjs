// S44 : recherche et Vérifier (revue UX n° 6) — ligatures, numéros de tome, codes, fautes de frappe ; tri par ajout.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sortForList } from '../js/arrangement.js';
import { filterItems, hasNumber, normalize, queryWords, suggestQuery, typoDistance } from '../js/search.js';
import { verdictByTitle } from '../js/verify.js';

const bd = (tome, isbn, extra = {}) => ({
  id: `t${tome}`, type: 'bd', possession: 'possede', supports: ['papier'], ids: { isbn },
  meta: { titre: 'Cartographe', serie: 'Cartographe', tome, auteurs: ['Élise Marchand'], ...extra }, lecture: { statut: null },
});
const book = (id, titre, meta = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre, ...meta }, lecture: { statut: null } });
const series = [bd('1', '9782070612758'), bd('2', '9782811603410')];
const groups = (items) => [{ library: { id: 'l1', nom: 'Moi' }, items }];
const ids = (items, query) => filterItems(items, { query }).map(({ id }) => id);

test('Vérifier : un chiffre de l\'ISBN ne fait pas posséder un tome absent', () => {
  for (const tome of [3, 4, 9]) {
    const verdict = verdictByTitle(groups(series), `cartographe ${tome}`);
    assert.equal(verdict.kind, 'absent', `tome ${tome}`);
    assert.deepEqual(verdict.series[0].possedes, [1, 2]);
    assert.equal(verdict.suggestion, null);
  }
  assert.deepEqual(verdictByTitle(groups(series), 'cartographe 2').found.map(({ item }) => item.id), ['t2']);
});

test('Vérifier : l\'édition compte pour un volume sans tome seulement', () => {
  const rpg = { ...book('sr', 'Shadowrun', { gamme: 'Shadowrun', edition: '6e édition' }), type: 'jdr' };
  assert.equal(verdictByTitle(groups([rpg]), 'shadowrun 6').kind, 'possede');
  assert.equal(verdictByTitle(groups([rpg]), 'shadowrun 5').kind, 'absent');
  assert.equal(verdictByTitle(groups([bd('1', null, { edition: '3e édition' })]), 'cartographe 3').kind, 'absent');
});

test('Vérifier : titre fait d\'un nombre', () => {
  assert.equal(verdictByTitle(groups([book('a', '300')]), '300').kind, 'possede');
  assert.equal(verdictByTitle(groups(series), '300').kind, 'absent');
});

test('Vérifier : faute de frappe signalée, jamais corrigée d\'office', () => {
  const verdict = verdictByTitle(groups(series), 'cartografe 9');
  assert.equal(verdict.kind, 'absent');
  assert.equal(verdict.suggestion, 'Cartographe 9');
  assert.equal(verdictByTitle(groups(series), 'germinal').suggestion, null);
});

test('Collection : le numéro cherche le tome, pas l\'ISBN', () => {
  assert.deepEqual(ids(series, 'cartographe 2'), ['t2']);
  assert.deepEqual(ids(series, 'cartographe tome 2'), ['t2']);
  assert.deepEqual(ids(series, 'cartographe T.02'), ['t2']);
  assert.deepEqual(ids(series, 'cartographe 9'), []);
  assert.deepEqual(ids(series, '978-2-07-061275-8'), ['t1']);
  assert.deepEqual(ids(series, '061275'), ['t1']);
});

test('Ligatures, traits d\'union', () => {
  assert.equal(normalize('Un Cœur, Ægir'), 'un coeur, aegir');
  const items = [book('c', 'Un cœur simple'), book('s', 'Spider Man'), book('r', 'Tee-shirt')];
  assert.deepEqual(ids(items, 'coeur'), ['c']);
  assert.deepEqual(ids(items, 'cœur'), ['c']);
  assert.deepEqual(ids(items, 'spider-man'), ['s']);
  assert.deepEqual(ids(items, 'tee-shirt'), ['r']);
  assert.deepEqual(queryWords('L\'Appel tome 3'), ['l', 'appel', 't3']);
});

test('Nombre entier, fautes de frappe', () => {
  assert.ok(hasNumber('3e edition', 3) && hasNumber('tome 03', 3));
  assert.ok(!hasNumber('1933', 3) && !hasNumber('13', 3));
  assert.equal(typoDistance('lanterne', 'lanternes', 1), 1);
  assert.equal(typoDistance('lune', 'lnue', 1), 1); // inversion
  assert.equal(typoDistance('lune', 'mare', 1), Infinity);
  assert.equal(suggestQuery(series, 'marchnad'), 'Marchand');
  assert.equal(suggestQuery(series, 'cartographe'), null); // connu : rien à proposer
  assert.equal(suggestQuery(series, 'xyz'), null); // trop court
});

test('Tri par ajout : le plus récent d\'abord, sans date à la fin', () => {
  const at = (id, ajout) => ({ ...book(id, id), dates: { ajout } });
  const items = [at('a', '2026-01-01'), at('b', '2026-05-01'), book('c', 'c')];
  assert.deepEqual(sortForList(items, 'ajout', true).map(({ id }) => id), ['b', 'a', 'c']);
});
