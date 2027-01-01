// S193 : des tomes dits manquants à tort, « bd à lire », des réponses montrées dès qu'elles arrivent, une fiche abîmée mise de côté.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { household, settle, volume } from './outils/appareils.mjs';
import { asTheyCome } from '../js/arrivals.js';
import { companions } from '../js/companions.js';
import { flawOf } from '../js/readable.js';
import { searchItems, stateWithin } from '../js/search.js';
import { albumLine, missingTomes, seriesAlbum, seriesDocId, seriesHoldings, shownSlots, tomesOf } from '../js/series.js';
import { verdictByTitle } from '../js/verify.js';

let count = 0;
const tome = (serie, numero, more = {}) => {
  count += 1;
  return { id: `t${count}`, type: 'bd', possession: 'possede', supports: ['papier'], ids: {}, sources: [], lecture: { statut: null }, ...more, meta: { titre: serie, serie, tome: numero, ...more.meta } };
};

test('Une intégrale « 1-3 » tient la place de ses trois tomes', () => {
  for (const said of ['1-3', '1 à 3', 'Intégrale 1-3', 'Tomes 1 à 3', '1, 2, 3', '1, 2 et 3']) assert.deepEqual(tomesOf(tome('Série fictive', said)), [1, 2, 3], said);
  assert.deepEqual(tomesOf(tome('Série fictive', '', { meta: { titre: 'Série fictive, intégrale tomes 1 à 3' } })), [1, 2, 3]);
  for (const other of ['1,5', '3/5', '3-1', '1950-1952', 'HS', 'Intégrale 1']) assert.deepEqual(tomesOf(tome('Série fictive', other)), [], other);
  assert.deepEqual(tomesOf(tome('Série fictive', '1', { meta: { titre: 'Tome 1 - 3 hommes et un chat' } })), [1]);

  const shelf = [tome('Série fictive', '1-3'), tome('Série fictive', '4'), tome('Série fictive', '5')];
  assert.deepEqual(missingTomes(shelf), []);
  assert.deepEqual(seriesHoldings(shelf, [shelf[1]])[0].possedes, [1, 2, 3, 4, 5]);
  assert.deepEqual(companions(shelf, shelf[1]).entries.map(({ item, manquant }) => item?.meta.tome ?? manquant), ['1-3', '4', '5']);
  const album = seriesAlbum(shelf, seriesDocId(shelf[0]), { total: 5 });
  assert.equal(album.complete, true);
  assert.deepEqual(shownSlots(album.slots).map(({ numeros }) => numeros), [[1, 2, 3], [4], [5]], 'montrée une seule fois');
  assert.deepEqual(missingTomes([shelf[0], shelf[2]])[0].manquants, [4], 'un vrai trou reste dit');
  assert.equal(searchItems(shelf, { query: 'fictive 2' })[0], shelf[0]);
  assert.equal(verdictByTitle([{ library: { id: 'moi', nom: 'Moi' }, items: shelf }], 'fictive 2').found.length, 1, 'en boutique : le tome 2 est dans l\'intégrale');
});

test('Une intégrale qui ne dit pas ses tomes : rien n\'est annoncé', () => {
  const shelf = [tome('Série fictive', 'Intégrale 1'), tome('Série fictive', '4'), tome('Série fictive', '5')];
  assert.deepEqual(missingTomes(shelf), []);
  const album = seriesAlbum(shelf, seriesDocId(shelf[0]), { total: 5 });
  assert.deepEqual([album.incertain, album.complete, album.manquants], [true, false, []]);
  assert.equal(albumLine(album), '2 tomes · une intégrale ne dit pas ses tomes');
  const only = ['1', '3'].map((n) => tome('Autre fictive', n, { meta: { titre: 'Autre fictive, intégrale' } }));
  assert.deepEqual(missingTomes(only)[0].manquants, [2], 'une série faite d\'intégrales se compte comme une autre');
});

test('« Homme-Radar » et « Homme Radar » sont la même série, sous le même identifiant enregistré', () => {
  const shelf = [tome('Homme-Radar', '1'), tome('Homme-Radar', '2'), tome('Homme Radar', '3')];
  assert.deepEqual(missingTomes(shelf), []);
  assert.deepEqual(new Set(shelf.map(seriesDocId)), new Set(['bd~homme-radar']));
  assert.equal(seriesDocId(tome('« L’Été »', '1')), 'bd~-l-ete', 'inchangé : le total dit par vous vit sous cette clé');
});

test('« bd à lire » : l\'état, et le reste des mots', () => {
  const pile = { lecture: { statut: 'pile' } };
  const shelf = [tome('Une', '1', pile), tome('Deux', '1'), tome('Trois', '1', { ...pile, type: 'livre' })];
  const ask = (query) => { const state = stateWithin(query); return state && searchItems(shelf, { ...state.values, query: state.reste }).length; };
  for (const query of ['bd à lire', 'à lire bd', 'mes BD à lire']) assert.equal(ask(query), 1, query);
  assert.deepEqual([stateWithin('bd lues').label, stateWithin('bd lues').reste], ['Lus', 'bd']);
  assert.equal(stateWithin('à lire').reste, '');
  assert.equal(stateWithin('germinal'), null);
});

test('Les réponses rapides n\'attendent pas la source lente', async () => {
  const later = (ms, value) => new Promise((resolve) => { setTimeout(resolve, ms, value); });
  const seen = [];
  await asTheyCome([later(5, ['a']), later(120, ['b']), later(5).then(() => { throw new Error('en panne'); })], (state) => seen.push(state), { patience: 30 });
  assert.deepEqual(seen, [{ values: [['a']], failures: ['en panne'], waiting: 1 }, { values: [['a'], ['b']], failures: ['en panne'], waiting: 0 }]);
  const quick = [];
  await asTheyCome([later(1, ['a']), later(5, ['b'])], (state) => quick.push(state.waiting), { patience: 200 });
  assert.deepEqual(quick, [0], 'toutes rapides : montrées ensemble, classées ensemble');
  let current = true;
  const old = [];
  const run = asTheyCome([later(30, ['a'])], (state) => old.push(state), { patience: 5, isCurrent: () => current });
  current = false;
  await run;
  assert.deepEqual(old, [], 'une autre recherche a commencé');
});

test('Une fiche abîmée est mise de côté ; les autres s\'affichent, rien n\'est effacé', async () => {
  assert.equal(flawOf(volume('v1')), null);
  assert.equal(flawOf({ type: 'bd', supports: ['papier'], meta: { titre: 'T', auteurs: null, annee: 'vers 1990' } }), null, 'ce qui s\'affiche reste à l\'écran');
  const home = await household([volume('v1'), volume('v2')]);
  const broken = { type: 'bd', possession: 'possede', supports: ['papier'] };
  home.server.documents.set('libraries/moi/items/cassee', broken);
  const { store } = await home.open('telephone');
  await settle();
  assert.deepEqual(store.getItems().map(({ id }) => id).sort(), ['v1', 'v2']);
  assert.deepEqual(store.getUnreadable().map(({ item, raison }) => [item.id, raison]), [['cassee', 'sans titre']]);
  assert.deepEqual((await store.getLibraryItems('moi')).length, 2);
  assert.deepEqual(home.server.documents.get('libraries/moi/items/cassee'), broken);
});

test('Un écran en panne n\'empêche pas les autres de suivre', async (t) => {
  t.mock.method(console, 'error', () => {});
  const home = await household([volume('v1')]);
  const { store } = await home.open('telephone');
  let told = 0;
  store.subscribe(() => { throw new Error('écran en panne'); });
  store.subscribe(() => { told += 1; });
  store.addReader('Léa');
  await settle();
  assert.ok(told > 0);
});
