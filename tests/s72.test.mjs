// S72 : retrouver — recherche large de la Collection, recherches gardées.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterItems, savedSearches, searchItems } from '../js/search.js';
import { verdictByTitle } from '../js/verify.js';

const make = (id, type, meta = {}, extra = {}) => ({ id, type, possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: id, ...meta }, lecture: { statut: null }, ...extra });
const items = [
  make('Emeraude', 'jdr', { gamme: 'Shadowrun', typeOuvrage: 'Scénario', annee: 1996, langue: 'fr', systeme: 'Six dés' }, { jdr: { etats: ['mene'] } }),
  make('Seattle', 'jdr', { gamme: 'Shadowrun', typeOuvrage: 'Supplément', annee: 1984, langue: 'en' }),
  make('Kumo', 'bd', { genre: 'Policier' }),
  make('Abdication', 'livre', { genre: 'Science-fiction', langue: 'fr' }, { manuel: { notes: 'Dédicacé à Bastia' } }),
  make('Vagabond', 'livre', { genre: 'Roman' }, { avis: { note: 5, texte: 'Inoubliable Zéphyrine.' } }),
];
const ids = (query, options) => searchItems(items, { query }, options).map(({ id }) => id);

test('Recherche : abréviations, sans confondre « bd » et « Abdication »', () => {
  assert.deepEqual(ids('jdr'), ['Emeraude', 'Seattle']);
  assert.deepEqual(ids('BD'), ['Kumo']);
  assert.deepEqual(ids('sf'), ['Abdication']);
  assert.deepEqual(ids('polar'), ['Kumo']);
});

test('Recherche : type d\'ouvrage, pluriel, année, langue, système', () => {
  assert.deepEqual(ids('scénarios shadowrun'), ['Emeraude']);
  assert.deepEqual(ids('1984'), ['Seattle']);
  assert.deepEqual(ids('jdr anglais'), ['Seattle']);
  assert.deepEqual(ids('six dés'), ['Emeraude']);
});

test('Recherche : « - » en tête exclut, un trait d\'union non', () => {
  assert.deepEqual(ids('shadowrun -scénario'), ['Seattle']);
  assert.deepEqual(ids('-jdr -roman'), ['Kumo']); // la science-fiction est rangée parmi les romans
  assert.deepEqual(ids('science-fiction'), ['Abdication']);
  assert.equal(ids('-').length, items.length, 'tiret en cours de frappe');
});

test('Recherche : notes et avis seulement à la demande', () => {
  assert.deepEqual(ids('bastia'), []);
  assert.deepEqual(ids('bastia', { notes: true }), ['Abdication']);
  assert.deepEqual(ids('zephyrine', { notes: true }), ['Vagabond']);
});

test('Vérifier garde la recherche stricte', () => {
  const groups = [{ library: { id: 'l', nom: 'Moi' }, items }];
  assert.equal(verdictByTitle(groups, 'vagabonds').kind, 'absent');
  assert.equal(verdictByTitle(groups, 'jdr').kind, 'absent');
  assert.deepEqual(filterItems(items, { query: 'scénario' }), []);
});

test('Filtre « Ni mené ni joué » : jeux de rôle seulement', () => {
  assert.deepEqual(searchItems(items, { jdr: 'jamais' }).map(({ id }) => id), ['Seattle']);
});

test('Recherches gardées : nettoyées à la lecture', () => {
  assert.deepEqual(savedSearches([{ nom: ' À  mener ', criteres: { jdr: 'a_mener', inconnu: 'x', query: 3 } }, { nom: 'a mener', criteres: { query: 'x' } }, { nom: 'Vide', criteres: {} }, null]),
    [{ nom: 'À mener', criteres: { jdr: 'a_mener' } }]);
  assert.deepEqual(savedSearches('x'), []);
  assert.equal(savedSearches(Array.from({ length: 12 }, (_, n) => ({ nom: `r${n}`, criteres: { query: 'x' } }))).length, 8);
});
