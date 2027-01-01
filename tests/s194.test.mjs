// S194 : la phrase d'un résumé ou d'une note où les mots cherchés apparaissent.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { passageOf } from '../js/passages.js';
import { normalize, searchItems, searchPassages } from '../js/search.js';

const book = (id, titre, more = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], ids: {}, sources: [], lecture: { statut: null }, ...more, meta: { titre, ...more.meta } });
const said = (parts) => parts.map(({ texte, trouve }) => (trouve ? `[${texte}]` : texte)).join('');
const find = (text, ...words) => { const found = passageOf(text, words, [], normalize); return found && said(found.parts); };

test('La phrase entière, le mot tel qu\'il est écrit', () => {
  const text = 'Un port sous la neige. Mme. Aldre mène des Enquêtes avec M. Brun, sans aide ! Le cœur des îles bat encore.';
  assert.equal(find(text, 'enquete'), 'Mme. Aldre mène des [Enquêtes] avec M. Brun, sans aide !');
  assert.equal(find(text, 'coeur'), 'Le [cœur] des îles bat encore.');
  assert.equal(find(text, 'train'), null);
  assert.equal(find('Il faut s\'entraîner.', 'train'), null, 'un morceau de mot n\'est pas le mot');
  assert.equal(find('Une île. Une île et un phare.', 'ile', 'phare'), 'Une [île] et un [phare].', 'la phrase qui réunit les mots');
});

test('Une très longue phrase est coupée autour du mot, entre deux mots', () => {
  const long = `${'avant '.repeat(80)}phare ${'après '.repeat(80)}`.trim();
  const shown = find(long, 'phare');
  assert.match(shown, /^…avant .*avant \[phare\] après .*après…$/);
  assert.ok(shown.length < 280);
});

test('Notes, résumés et titres : chacun à sa place, les exclusions tenues', () => {
  const shelf = [
    book('titre', 'Le Phare', { resume: 'Un phare.' }), book('resume', 'Autre', { resume: 'La nuit tombe. Le phare s\'éteint.' }),
    book('note', 'Encore', { avis: { texte: 'Le phare m\'a plu.' }, resume: 'Rien.' }), book('mot', 'Entre', { resume: 'Des pharesques.' }),
    book('envie', 'Loin', { possession: 'wishlist', resume: 'Deux phares et un vampire.' }),
  ];
  const ids = (query, more) => { const { notes, resumes } = searchPassages(shelf, { query, ...more }); return [notes, resumes].map((list) => list.map(({ item }) => item.id)); };
  assert.deepEqual(ids('phare'), [['note'], ['resume', 'envie']]);
  assert.equal(said(searchPassages(shelf, { query: 'phare' }).resumes[0].parts), 'Le [phare] s\'éteint.');
  assert.deepEqual(ids('phare -vampire'), [['note'], ['resume']]);
  assert.deepEqual(ids('phare', { possession: 'chez_moi' }), [['note'], ['resume']]);
  assert.deepEqual(ids('autre phare'), [[], ['resume']], 'un mot dans le titre, l\'autre dans le résumé');
  assert.deepEqual(ids(''), [[], []]);
  assert.deepEqual(searchItems(shelf, { query: 'phare' }).map(({ id }) => id), ['titre']);
});
