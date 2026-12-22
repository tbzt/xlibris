// S22 : genre des livres (BnF, zone UNIMARC 105) et des disques (Discogs) ; filtre, rangement, complétion.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { arrangeItems } from '../js/arrangement.js';
import { GENRE_SEARCH, completionFor, toComplete } from '../js/completion.js';
import { genreFromBnf, genreFromClassification, genreFromDiscogs, genreFromUnimarc, genreSuggestions } from '../js/genre.js';
import { applyEdit } from '../js/item-edit.js';
import { mergeCandidates } from '../js/merge.js';
import { validateItem } from '../js/schema.js';
import { NO_GENRE, filterItems, knownGenres, knownPublishers } from '../js/search.js';

const item = (id, type, meta, extra = {}) => ({
  id, type, possession: 'possede', supports: type === 'cd' ? ['cd'] : ['papier'], meta: { titre: id, ...meta }, lecture: { statut: null }, ...extra,
});

test('BnF : cadre de classement officiel (686), puis zone 105', async () => {
  // Valeurs réelles (docs/samples/bnf-cadre-classement.txt) : Les Fleurs du mal 801 avec 105 « a », Cyrano 802 non codé.
  assert.equal(genreFromBnf({ classification: ['801'], coded: '||||z   00|a|' }), 'Poésie');
  assert.equal(genreFromBnf({ classification: ['802'], coded: '||||z   00|||' }), 'Théâtre');
  assert.equal(genreFromClassification(['803']), 'Roman');
  assert.equal(genreFromClassification(['804']), 'Essai');
  assert.equal(genreFromClassification(['920']), 'Biographie');
  assert.equal(genreFromClassification(['944']), 'Documentaire');
  // Anciens codes, sens établi par relevé (docs/samples/bnf-anciens-codes.txt, S54) ; les trop mêlés restent ignorés.
  assert.deepEqual(['83', '823', '821', '822', '820'].map((code) => genreFromClassification([code])), ['Roman', 'Roman', 'Poésie', 'Théâtre', 'Critique littéraire']);
  assert.deepEqual(['82', '84', '840', '824', '1'].map((code) => genreFromClassification([code])), [null, null, null, null, null]);
  assert.equal(genreFromBnf({ classification: ['805'], coded: '||||z   00|g|' }), null); // BD : le type le dit
  assert.equal(genreFromBnf({ classification: [], coded: '||||z   00|a|' }), null); // « a » seul : pas « Roman »
  assert.equal(genreFromBnf({ classification: ['803'], coded: '||||t   00|a|' }), null); // BD classée en romans (S54)
  assert.equal(genreFromBnf({ classification: [], coded: '||||z   00|g|' }), 'Poésie');
  assert.equal(genreFromUnimarc('a   z   00|c|'), 'Essai');
  assert.equal(genreFromUnimarc('a   z   00|fa'), 'Nouvelles');
  assert.equal(genreFromUnimarc('a   z   00|yb'), 'Biographie');
  assert.equal(genreFromUnimarc('a   t   00|g|'), null); // bande dessinée
  assert.equal(genreFromUnimarc('||||z 00|g|'), null); // blancs perdus : positions fausses
  assert.equal(genreFromUnimarc(null), null);
});

test('Discogs : genre (le premier) et styles', async () => {
  const sample = JSON.parse(await readFile(new URL('../docs/samples/discogs-search-vinyle.json', import.meta.url), 'utf8'));
  assert.deepEqual(genreFromDiscogs(sample.results[0]).genre, sample.results[0].genre[0]);
  assert.deepEqual(genreFromDiscogs({ genre: [], style: [] }), { genre: null, styles: null });
  assert.deepEqual(genreFromDiscogs({ genre: ['Rock'], style: ['Punk', 'Punk', ''] }), { genre: 'Rock', styles: ['Punk'] });
});

test('Fusion, saisie, validation', () => {
  const merged = mergeCandidates({ bnf: { source: 'bnf', fields: { meta: { titre: 'Germinal', genre: 'Roman' } } } }, 'livre', '2026-12-20');
  assert.equal(merged.meta.genre, 'Roman');
  assert.ok(merged.sources[0].champs.includes('genre'));
  const disc = item('d', 'cd', { genre: 'Electronic', styles: ['Disco'] });
  const edited = applyEdit(disc, { genre: ' Pop ', styles: 'Disco, synth-pop, disco' }, '2026-12-20');
  assert.equal(edited.meta.genre, 'Pop');
  assert.deepEqual(edited.meta.styles, ['Disco', 'synth-pop']);
  assert.ok(edited.sources.find(({ nom }) => nom === 'manuel').champs.includes('genre'));
  assert.deepEqual(validateItem({ ...edited, meta: { ...edited.meta, styles: [''] } }), ['styles invalides']);
  assert.equal(applyEdit(disc, { genre: '' }, '2026-12-20').meta.genre, undefined);
});

test('Filtres Genre et Éditeur ou label, recherche, rangement Genre, propositions', () => {
  const items = [
    item('a', 'livre', { genre: 'Roman', editeur: 'Gallimard' }),
    item('b', 'livre', { genre: 'roman', editeur: 'gallimard' }),
    item('c', 'livre', { editeur: 'Robert Laffont' }),
    item('d', 'cd', { genre: 'Electronic', styles: ['Synth-pop'], editeur: 'Columbia' }),
  ];
  assert.deepEqual(knownGenres(items), ['Electronic', 'Roman']);
  assert.deepEqual(knownPublishers(items), ['Columbia', 'Gallimard', 'Robert Laffont']);
  assert.deepEqual(filterItems(items, { genre: 'ROMAN' }).map(({ id }) => id), ['a', 'b']);
  assert.deepEqual(filterItems(items, { genre: NO_GENRE }).map(({ id }) => id), ['c']);
  assert.deepEqual(filterItems(items, { editeur: 'Columbia' }).map(({ id }) => id), ['d']);
  assert.deepEqual(filterItems(items, { query: 'synth' }).map(({ id }) => id), ['d']);
  assert.deepEqual(arrangeItems(items, 'genre').map(({ name, items: members }) => [name, members.length]),
    [['Electronic', 1], ['Roman', 2], ['Sans genre', 1]]);
  const books = genreSuggestions(items, 'livre');
  assert.equal(books[0], 'Roman');
  assert.ok(books.includes('Essai') && !books.includes('Electronic'));
  assert.deepEqual(genreSuggestions(items, 'vinyle'), ['Electronic']);
});

test('Genres à trouver : livres et disques avec code, genre seul proposé', () => {
  const novel = item('n', 'livre', { auteurs: ['Zola'], editeur: 'X', annee: 1885, couvertureUrl: 'u' }, { ids: { isbn: '9782070360024' } });
  const comic = item('b', 'bd', {}, { ids: { isbn: '9782205046731' } });
  const nocode = item('z', 'livre', {});
  assert.deepEqual(toComplete([novel, comic, nocode]).map(({ item: { id } }) => id), ['b'], 'le roman complet sauf le genre n\'est pas une fiche à compléter');
  assert.deepEqual(toComplete([novel, comic, nocode], GENRE_SEARCH).map(({ item: { id } }) => id), ['n']);
  const groups = { bnf: [{ source: 'bnf', fields: { meta: { titre: 'n', genre: 'Roman', pages: 500 } } }] };
  const found = completionFor(novel, groups, '2026-12-20', GENRE_SEARCH);
  assert.deepEqual(found.fields, { genre: 'Roman' }); // pages manquantes, mais non demandées ici
});
