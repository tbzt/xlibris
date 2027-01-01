// S87 : la fiche parle de l'objet (revue d'expérience n° 4, G4 à G7, F14).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { statusWordsFor } from '../js/bulk.js';
import { CATEGORIES, statusChoicesFor } from '../js/catalog.js';
import { MEDIA_FIELDS, endWord, factsText, fieldFits, genreHint } from '../js/media.js';
import { filterItems, searchExamples, searchItems } from '../js/search.js';

const nb = (text) => text.replaceAll(' ', ' ');
const item = (id, type, meta = {}, more = {}) => ({ id, type, possession: 'possede', supports: ['papier'], meta: { titre: `Titre ${id}`, auteurs: [], ...meta }, ...more });
const colons = item('colons', 'jeu', { joueursMin: 3, joueursMax: 4, dureeMin: 60, dureeMax: 90, ageMin: 10, mecanismes: ['Placement', 'Négociation'] }, { supports: ['boite'] });

test('Ligne de faits : ce qui décide, selon le média', () => {
  assert.equal(nb(factsText(colons)), '3 à 4 joueureuses · 1 h à 1 h 30 · dès 10 ans');
  assert.equal(nb(factsText(item('a', 'jdr', { typeOuvrage: 'Scénario', systeme: 'd20', pages: 64 }, { supports: ['papier', 'pdf'] }))), 'Scénario · d20 · 64 pages, papier et PDF');
  assert.equal(nb(factsText(item('a', 'livre', { pages: 320, genre: 'Roman' }))), '320 pages, papier', 'un livre ne change pas');
  assert.equal(factsText(item('a', 'album', { genre: 'Rock' }, { supports: ['cd'] })), 'CD · Rock');
  assert.equal(factsText(item('a', 'film', { genre: 'Drame' }, { supports: ['dvd'] })), 'DVD · Drame');
  assert.equal(factsText(item('a', 'jeu', {}, { supports: ['boite'] })), 'Boîte', 'rien de mieux à dire');
  assert.equal(factsText(item('a', 'livre', {}, { supports: [] })), '');
});

test('« Modifier » : les champs étrangers au média', () => {
  const hidden = (type) => MEDIA_FIELDS.filter((name) => !fieldFits(name, type));
  for (const name of ['pages', 'isbn', 'tome', 'gamme', 'pdf']) {
    assert.ok(hidden('film').includes(name) && hidden('album').includes(name), name);
  }
  assert.ok(!hidden('jeu').includes('joueurs') && !hidden('jeu').includes('gamme'));
  assert.ok(!hidden('jdr').includes('pages') && !hidden('bd').includes('tome') && !hidden('serie').includes('tome'));
  assert.ok(Object.keys(CATEGORIES).every((type) => fieldFits('titre', type)));
  assert.match(genreHint('film'), /^Comédie/);
});

test('Jeu de société : « À jouer » et « Joué » ; un autre statut déjà porté reste', () => {
  const values = (type, statut) => Object.keys(statusChoicesFor({ type, lecture: { statut } }));
  assert.deepEqual(values('jeu', null), ['pile', 'lu']);
  assert.deepEqual(values('jeu', 'en_cours'), ['pile', 'en_cours', 'lu']);
  assert.equal(values('jeuvideo', null).length, 4, 'un jeu vidéo se commence et s\'abandonne');
  assert.equal(values('livre', null).length, 4);
  assert.equal(statusChoicesFor({ type: 'album' }), null);
  assert.deepEqual(Object.keys(statusWordsFor([colons, item('b', 'jeu')])), ['pile', 'lu']);
  assert.deepEqual(Object.keys(statusWordsFor([colons, item('b', 'jeu', {}, { lecture: { statut: 'abandonne' } })])), ['pile', 'lu', 'abandonne']);
  assert.equal(Object.keys(statusWordsFor([colons, item('b', 'jeuvideo')])).length, 4);
});

test('Dates : vu un film, joué à un jeu, terminé un livre', () => {
  assert.deepEqual(['film', 'jeu', 'livre', 'jeuvideo'].map((type) => endWord(type, 'lu')), ['vu', 'joué', 'terminé', 'terminé']);
  assert.equal(endWord('film', 'abandonne'), 'abandonné');
});

test('Recherche : « 4 joueurs », mécanismes ; Vérifier reste strict', () => {
  const duel = item('duel', 'jeu', { joueursMin: 2, joueursMax: 2 });
  const open = item('open', 'jeu', { joueursMin: 1, joueursMax: null });
  const book = item('livre', 'livre', { titre: 'Partie à 4 joueurs' });
  const items = [colons, duel, open, book, item('x', 'jeu')];
  const ids = (query) => searchItems(items, { query }).map(({ id }) => id);
  assert.deepEqual(ids('4 joueurs'), ['colons', 'open', 'livre']);
  assert.deepEqual(ids('2 Joueurs'), ['duel', 'open']);
  assert.deepEqual(ids('14 joueurs'), ['open']);
  assert.deepEqual(ids('placement 4 joueurs'), ['colons']);
  assert.deepEqual(ids('negociation'), ['colons']);
  assert.deepEqual(ids('4 joueurs -placement'), ['open', 'livre']);
  assert.deepEqual(filterItems(items, { query: 'placement' }), []);
  assert.ok(searchExamples([colons]).includes('4 joueureuses'));
});
