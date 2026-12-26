// S123 : la recherche de fond, et le genre précis d'un livre d'après ses autres éditions.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { formOf } from '../js/catalog.js';
import { answerItem, applyCompletion, completionFor, describeFields, findingOf, genreAnswer, toSearch, toSharpen } from '../js/completion.js';
import { withSuspicion } from '../js/diagnosis.js';
import { buildPiles, settleCard } from '../js/piles.js';
import { canSharpen, electGenre, genreInStyles, sameBook, sharpen } from '../js/precise.js';
import { localProposals } from '../js/proposals.js';
import { workGenres } from '../js/sources/inventaire.js';
import { ppnsFrom } from '../js/sources/sudoc.js';
import { refuseGenre, refusedFor } from '../js/upkeep.js';

const D = '2026-12-26';
const FULL = { auteurs: ['Fred Vargas'], editeur: 'E', annee: 2000, couvertureUrl: 'https://e.org/c.jpg' };
const vol = (meta = {}, extra = {}) => ({ id: 'a', type: 'livre', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: 'Un titre', ...FULL, ...meta }, lecture: { statut: null }, sources: [], ...extra });
const bnf = (champs) => [{ nom: 'bnf', date: D, champs }];
const none = () => false;

test('À préciser : genre absent ou simple forme, jamais un genre écrit à la main', () => {
  assert.deepEqual([undefined, 'Roman', 'nouvelles', 'Policier', 'Essai', 'Jeunesse'].map((genre) => canSharpen(vol({ genre }))), [true, true, true, false, false, false]);
  assert.equal(canSharpen(vol({ genre: 'Roman' }, { sources: [{ nom: 'manuel', date: D, champs: ['genre'] }] })), false);
  assert.equal(canSharpen(vol({ genre: 'Roman' }, { type: 'bd' })), false);
});

test('À chercher dans les autres éditions : une fois par six mois, et pas sans auteur ni avec un code illisible', () => {
  const ids = (item) => toSharpen([item], D).length;
  assert.equal(ids(vol({ genre: 'Roman' })), 1);
  assert.equal(ids(vol({ auteurs: [] })), 0);
  assert.equal(ids(vol({}, { ids: { isbn: '9782253033135' } })), 0);
  assert.equal(ids(vol({}, { recherches: { precis: '2026-10-01' } })), 0);
  assert.equal(ids(vol({}, { recherches: { precis: '2026-01-01' } })), 1);
  assert.equal(ids(vol({ genre: 'Roman', styles: ['Policier'] }, { sources: bnf(['genre', 'styles']) })), 0, 'la réponse est déjà sur la fiche');
});

test('Vote des éditions : le plus donné, sinon l\'œuvre ; une forme ne compte pas', () => {
  const votes = (...list) => electGenre(list.map(([source, genre]) => ({ source, genre })));
  assert.deepEqual(votes(['inventaire', 'Fantasy'], ['sudoc', 'Science-fiction'], ['sudoc', 'Science-fiction']), { genre: 'Science-fiction', sources: ['sudoc'] });
  assert.equal(votes(['sudoc', 'Fantastique'], ['inventaire', 'Fantasy']).genre, 'Fantasy');
  assert.equal(votes(['sudoc', 'Roman'], ['inventaire', null]), null);
});

test('Même ouvrage : titre entier, et un livre', () => {
  const record = (titre, type = 'livre') => ({ type, meta: { titre } });
  assert.ok(sameBook(record('Pars vite et reviens tard'), 'Pars vite, et reviens tard'));
  assert.equal(sameBook(record('Dune : la maison des Atréides'), 'Dune'), false);
  assert.equal(sameBook(record('L\'étranger', 'manga'), 'L\'étranger'), false);
});

test('Plusieurs ISBN en une requête (réponses réelles)', () => {
  const { inventaire, sudoc_isbn2ppn: sudoc } = JSON.parse(readFileSync(new URL('../docs/samples/genre-editions.json', import.meta.url)));
  assert.deepEqual(workGenres(inventaire.reponse), ['Science-fiction']);
  assert.deepEqual(ppnsFrom(sudoc.reponse), ['18878859X', '009689737', '179407260', '000372277']);
});

test('« Roman » laisse la place à « Policier » : forme gardée, provenance déplacée, style retiré', () => {
  const next = sharpen(vol({ genre: 'Nouvelles', styles: ['Policier', 'Historique'] }, { sources: bnf(['titre', 'genre']) }), 'Policier');
  assert.deepEqual([next.meta.genre, next.meta.styles, formOf(next).label], ['Policier', ['Historique'], 'Nouvelles']);
  assert.deepEqual(next.sources[0].champs, ['titre', 'forme']);
  const novel = sharpen(vol({ genre: 'Roman' }, { sources: bnf(['titre', 'genre']) }), 'Policier');
  assert.deepEqual([novel.meta.forme, formOf(novel).label, novel.sources[0].champs], [undefined, 'Roman', ['titre']]);
});

test('Réponse des autres éditions : à valider, refusable, et rien n\'est changé avant', () => {
  const item = vol({ genre: 'Roman' }, { sources: bnf(['genre']) });
  const answered = genreAnswer(item, { genre: 'Policier', sources: ['sudoc'] }, D);
  assert.equal(answered.meta.genre, 'Roman');
  assert.equal(describeFields(findingOf(answered).fields, answered), 'genre : Policier au lieu de « Roman »');
  const card = buildPiles([answered], null, D).valider[0];
  const kept = settleCard(card, { coches: new Set(['trouve:genre']) }, null, D).item;
  assert.deepEqual([kept.meta.genre, kept.trouve, kept.sources.find(({ champs }) => champs.includes('genre')).nom], ['Policier', undefined, 'sudoc']);
  const refused = settleCard(card, { coches: new Set() }, null, D);
  assert.equal(refused.item.meta.genre, 'Roman');
  assert.equal(findingOf(genreAnswer(refused.item, { genre: 'Policier', sources: ['sudoc'] }, D), refusedFor(refused.upkeep, 'a')), null);
  assert.deepEqual([genreAnswer(item, null, D).trouve, genreAnswer(item, null, D).recherches.precis], [undefined, D]);
});

test('Un genre écarté d\'après vos volumes ne revient pas par une source', () => {
  const answered = genreAnswer(vol(), { genre: 'Policier', sources: ['sudoc'] }, D);
  assert.equal(findingOf(answered, refusedFor(refuseGenre(null, 'a', 'Policier'), 'a')), null);
});

test('Le genre rejoint la réponse déjà trouvée par le code, sans la remplacer', () => {
  const item = { ...vol(), trouve: { date: D, champs: { pages: 200 }, sources: bnf(['pages']) } };
  const { trouve } = genreAnswer(item, { genre: 'Policier', sources: ['bnf'] }, D);
  assert.deepEqual([trouve.champs, trouve.sources], [{ pages: 200, genre: 'Policier' }, bnf(['pages', 'genre'])]);
});

test('Recherche par code : un genre précis remplace « Roman », un genre déjà précis reste', () => {
  const groups = { sudoc: [{ source: 'sudoc', score: 1, fields: { type: 'livre', ids: {}, meta: { titre: 'Un titre', genre: 'Policier' } } }] };
  const found = completionFor(vol({ genre: 'Roman' }), groups, D);
  assert.equal(found.fields.genre, 'Policier');
  assert.equal(applyCompletion(vol({ genre: 'Roman' }), found).meta.genre, 'Policier');
  assert.equal(completionFor(vol({ genre: 'Fantastique' }), groups, D).fields?.genre, undefined);
  const other = answerItem(vol({ titre: 'Rien à voir', auteurs: [] }), { groups: { sudoc: [{ ...groups.sudoc[0], fields: { ...groups.sudoc[0].fields, meta: { titre: 'Autre livre' } } }] }, pannes: [] }, D, { withSuspicion, refused: none });
  assert.equal(other.soupcon.titre, 'Autre livre');
  assert.deepEqual(toSearch([other], D), []);
});

test('« Policier » parmi les styles d\'un « Roman » : proposé sans rien demander à personne', () => {
  const item = vol({ genre: 'Roman', styles: ['Policier', 'Humour noir'] }, { sources: bnf(['genre', 'styles']) });
  assert.equal(genreInStyles(item, item.meta.styles), 'Policier');
  const proposal = localProposals([item], null, D).find(({ kind }) => kind === 'genre');
  const next = proposal.apply(item);
  assert.deepEqual([next.meta.genre, next.meta.styles, next.sources[0].champs.includes('genre')], ['Policier', ['Humour noir'], true]);
  assert.equal(localProposals([item], refuseGenre(null, 'a', 'Policier'), D).some(({ kind }) => kind === 'genre'), false);
});

test('La recherche de fond n\'utilise pas le relais de lecture', () => {
  for (const file of ['background-search.js', 'sources/editions.js']) assert.doesNotMatch(readFileSync(new URL(`../js/${file}`, import.meta.url), 'utf8'), /import .*relay/);
});
