// S96 : les marées — l'archipel année après année, d'après des dates vraies.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shownAt, tideSentence, tideYears, yearsOf } from '../js/tide.js';

const vol = (id, more = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: id, auteurs: [], ...(more.meta ?? {}) }, lecture: { statut: null }, sources: [], ...more });
const shelf = [
  vol('a', { meta: { titre: 'a', annee: 1957 }, dates: { ajout: '2026-12-01T10:00:00Z' }, manuel: { dateAchat: '2019-03-02' } }),
  vol('b', { meta: { titre: 'b', annee: 1999 }, dates: { ajout: '2026-12-01T10:00:00Z' }, lecture: { statut: 'lu', fin: '2025-04-10', passees: [{ statut: 'lu', fin: '2021-08-01' }] } }),
  vol('c', { meta: { titre: 'c' }, dates: { ajout: '2025-02-01T10:00:00Z' } }),
  vol('d', { meta: { titre: 'd', annee: 2020 } }),
];

test('Parutions et arrivées : l\'achat saisi passe avant l\'entrée au catalogue ; sans date, rien n\'est deviné', () => {
  assert.deepEqual(yearsOf(shelf[0], 'parutions'), [1957]);
  assert.deepEqual(yearsOf(shelf[0], 'arrivees'), [2019]);
  assert.deepEqual(yearsOf(shelf[1], 'arrivees'), [2026]);
  assert.deepEqual(yearsOf(shelf[2], 'parutions'), []);
  assert.deepEqual(yearsOf(shelf[3], 'arrivees'), []);
});

test('Lectures : une année par tampon daté, une seule fois', () => {
  assert.deepEqual(yearsOf(shelf[1], 'lectures'), [2021, 2025]);
  assert.deepEqual(yearsOf(shelf[0], 'lectures'), []);
});

test('Années de la marée et volumes sans date', () => {
  assert.deepEqual(tideYears(shelf, 'parutions'), { years: [1957, 1999, 2020], undated: 1 });
  assert.deepEqual(tideYears(shelf, 'arrivees'), { years: [2019, 2025, 2026], undated: 1 });
  assert.deepEqual(tideYears(shelf, 'lectures'), { years: [2021, 2025], undated: 3 });
});

test('Parutions et arrivées s\'accumulent ; les lectures ne montrent que leur année', () => {
  assert.deepEqual([...shownAt(shelf, 'parutions', 1999)], ['a', 'b']);
  assert.deepEqual([...shownAt(shelf, 'parutions', 1956)], []);
  assert.deepEqual([...shownAt(shelf, 'arrivees', 2025)], ['a', 'c']);
  assert.deepEqual([...shownAt(shelf, 'lectures', 2021)], ['b']);
  assert.deepEqual([...shownAt(shelf, 'lectures', 2022)], []);
});

test('La phrase de l\'année', () => {
  assert.equal(tideSentence('parutions', 1999, 2, 2), '1999 : 2 volumes dans une édition parue jusque-là, sur 2 îles.');
  assert.equal(tideSentence('lectures', 2021, 1, 1), '2021 : un volume lu, vu, joué ou écouté cette année-là, sur une île.');
  assert.equal(tideSentence('lectures', 2022, 0, 0), '2022 : aucune lecture datée.');
});
