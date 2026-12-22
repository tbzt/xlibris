// S51 : Sudoc, Inventaire, couvertures de la BnF ; arbitrage entre sources. (Notices Sudoc en XML : tests/navigateur.html.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { agreeingChoice, consistentPicks, mergeCandidates } from '../js/merge.js';
import { coverUrl } from '../js/sources/bnf.js';
import { compact } from '../js/sources/common.js';
import { sourcesForCode } from '../js/sources/index.js';
import { editionToFields } from '../js/sources/inventaire.js';
import { ppnsFrom } from '../js/sources/sudoc.js';

const sample = (file) => JSON.parse(readFileSync(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8'));
const pick = (source, meta) => ({ source, fields: { meta, ids: {} } });

test('Inventaire : tome d\'une série, notice maigre, ISBN inconnu', () => {
  const response = sample('inventaire-isbn.json');
  const manga = compact(editionToFields(response, '9782344027523'));
  assert.deepEqual([manga.meta.titre, manga.meta.serie, manga.meta.tome, manga.meta.annee, manga.meta.langue],
    ['Opération régicide', 'One Piece', '86', 2018, 'fr']);
  assert.match(manga.meta.couvertureUrl, /^https:\/\/inventaire\.io\/img\/entities\/500x500\/[0-9a-f]{40}$/);
  const rpg = compact(editionToFields(response, '9782490703227'));
  assert.deepEqual([rpg.meta.titre, rpg.meta.sousTitre, rpg.meta.editeur, rpg.meta.pages], ['Les Chroniques de l’Étrange', 'Hong Kong', 'Antre Monde', 500]);
  assert.deepEqual([rpg.meta.annee, rpg.meta.auteurs], [undefined, undefined]); // absents de la base : rien n'est inventé
  assert.equal(editionToFields(response, '9782372553421'), null);
  assert.equal(editionToFields({}, '9782372553421'), null);
});

test('Sudoc : une ou plusieurs notices pour un ISBN', () => {
  assert.equal(ppnsFrom(sample('sudoc-isbn2ppn.json')).length, 4);
  assert.deepEqual(ppnsFrom({ sudoc: { query: { isbn: 'x', result: { ppn: '117074047' } } } }), ['117074047']);
  assert.deepEqual(ppnsFrom({ sudoc: { error: 'Aucune notice' } }), []);
});

test('Sources d\'un ISBN : Sudoc et Inventaire interrogés, pas pour un autre code', () => {
  const names = (kind) => sourcesForCode(kind, {}).map(({ name }) => name);
  assert.deepEqual(names('isbn'), ['bnf', 'sudoc', 'openlibrary', 'inventaire']);
  assert.ok(!names('ean').includes('sudoc') && !names('ean').includes('inventaire'));
});

test('Couverture BnF : demandée par la notice, jamais par l\'ISBN', () => {
  const url = new URL(coverUrl('ark:/12148/cb45576234s'));
  assert.equal(url.searchParams.get('idArk'), 'ark:/12148/cb45576234s');
  assert.equal(url.searchParams.has('ISBN'), false);
});

test('Couverture : la source la plus stable d\'abord, la BnF avant Google Books', () => {
  const cover = (sources) => mergeCandidates(Object.fromEntries(sources.map((source) => [source, pick(source, { titre: 'X', couvertureUrl: `https://${source}` })])), 'livre', 'd').meta.couvertureUrl;
  assert.equal(cover(['bnf', 'inventaire', 'openlibrary', 'googlebooks']), 'https://openlibrary');
  assert.equal(cover(['bnf', 'inventaire', 'googlebooks']), 'https://inventaire');
  assert.equal(cover(['bnf', 'googlebooks']), 'https://bnf');
});

test('Année : le Sudoc en dernier, sa notice peut décrire un retirage', () => {
  const picks = { sudoc: pick('sudoc', { titre: 'Watchmen', annee: 2005, editeur: 'DC Comics' }), openlibrary: pick('openlibrary', { titre: 'Watchmen', annee: 1987 }) };
  const { meta, sources } = mergeCandidates(picks, 'livre', 'd');
  assert.deepEqual([meta.annee, meta.editeur], [1987, 'DC Comics']);
  assert.deepEqual(sources.map(({ nom, champs }) => [nom, champs]), [['sudoc', ['titre', 'editeur']], ['openlibrary', ['annee']]]);
  assert.equal(mergeCandidates({ sudoc: picks.sudoc }, 'livre', 'd').meta.annee, 2005);
});

test('Inventaire : une description de Wikidata n\'est pas une série', () => {
  const response = sample('inventaire-isbn.json');
  const serie = Object.values(response.entities).find(({ labels }) => labels?.fr === 'One Piece');
  serie.labels.fr = 'philosophie d\'Albert Camus';
  const { meta } = compact(editionToFields(response, '9782344027523'));
  assert.deepEqual([meta.titre, meta.serie, meta.tome], ['One Piece', undefined, undefined]);
});

test('Plusieurs notices pour un code : celle que les autres sources confirment', () => {
  const groups = { bnf: [pick('bnf', { titre: 'Lewis & Clark' }), pick('bnf', { titre: 'L\'appel du Pacifique' })], sudoc: [pick('sudoc', { titre: 'L\'appel du Pacifique' })] };
  assert.deepEqual(agreeingChoice(groups), { bnf: 1, sudoc: 0 });
  assert.deepEqual(agreeingChoice({ bnf: groups.bnf }), { bnf: 0 }); // seule : la première, comme avant
  assert.deepEqual(agreeingChoice({ bnf: [], sudoc: groups.sudoc }), { sudoc: 0 });
});

test('Arbitrage : une source seule contre deux autres est écartée, même prioritaire', () => {
  const picks = { openlibrary: pick('openlibrary', { titre: 'Superman Kal' }), bnf: pick('bnf', { titre: 'Watchmen' }), inventaire: pick('inventaire', { titre: 'Watchmen' }) };
  assert.deepEqual(consistentPicks(picks, 'comics').rejected, ['openlibrary']);
  assert.deepEqual(consistentPicks(picks, 'comics', { trusted: 'openlibrary' }).rejected, ['bnf', 'inventaire']); // choisie à la main
  const { bnf, ...two } = picks;
  assert.deepEqual(consistentPicks(two, 'comics').rejected, ['inventaire']); // à deux, la source prioritaire l'emporte
});

test('Arbitrage : le nom de la série vaut titre', () => {
  const picks = { bnf: pick('bnf', { titre: 'Opération régicide', serie: 'One piece' }), openlibrary: pick('openlibrary', { titre: 'One Piece' }) };
  assert.deepEqual(consistentPicks(picks, 'manga').rejected, []);
});
