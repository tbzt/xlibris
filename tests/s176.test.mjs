// S176 : les tomes parus d'une série, gardés de la page lue à la Bédéthèque ; pages SensCritique et Letterboxd relues.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createBackup, parseBackup } from '../js/backup.js';
import { shopPageOf } from '../js/pages.js';
import { albumLine, knownTotal, missingTomes, publishedOf, publishedTome, seriesAlbum, wishlistTome } from '../js/series.js';
import { albumsOf, seriesState } from '../js/sources/bedetheque.js';
import { toAskSeries } from '../js/sources/bedetheque-series.js';
import { siteLabelOf } from '../js/sources/productpage.js';
import { checkTarget } from '../worker/relay.js';
import { household, settle, volume } from './outils/appareils.mjs';

const D = '2026-12-31';
const ID = 'comics~la-tour-noire';
const tome = (n, more = {}) => ({ id: `t${n}`, type: 'comics', possession: 'possede', supports: ['papier'], ids: {}, sources: [], meta: { titre: `Tome ${n}`, serie: 'La Tour noire', tome: String(n), auteurs: ['Ada Lune'], editeur: 'Brume' }, ...more });
const album = (n, titre = `Titre ${n}`) => ({ id: String(n), meta: { titre, serie: 'La Tour noire', tome: n && String(n), editeur: 'Brume', annee: 2000, couvertureUrl: `https://exemple.org/${n}.jpg` }, ids: { isbn: '9782070360024', pageUrl: `https://www.bedetheque.com/BD-x-${n}.html` } });
const page = (finie, numbers = [1, 2, 3, 4], more = {}) => ({ url: 'https://www.bedetheque.com/serie-1-BD-x.html', serie: 'La Tour noire', finie, vous: true, albums: numbers.map((n) => album(n)), ...more });

test('La page dit si la série est finie', () => {
  const html = readFileSync(new URL('../docs/samples/bedetheque-serie.html', import.meta.url), 'utf8');
  assert.deepEqual(seriesState(html), { serie: 'Blacksad', finie: false });
  assert.equal(seriesState(html.replace('Série en cours', 'Série finie')).finie, true);
  assert.equal(seriesState('<h1>x</h1>').finie, null);
  assert.deepEqual(publishedOf({ url: 'https://x', vous: true, finie: false, albums: albumsOf(html) }, D).tomes.map(({ n, titre }) => [n, titre]), [[1, 'Quelque part entre les ombres']], 'l\'intégrale n\'est pas un tome');
});

test('Tomes parus : une fois chacun, et seulement de votre édition', () => {
  const parus = publishedOf(page(true, [2, 1, 2, null]), D);
  assert.deepEqual(parus.tomes.map(({ n }) => n), [1, 2]);
  assert.equal(publishedOf(page(true, [1], { vous: false }), D), null, 'une autre édition peut se découper autrement');
  assert.equal(publishedOf(page(true, [null]), D), null);
  assert.equal(publishedOf(null, D), null);
});

test('Série finie : le total est connu ; le vôtre passe avant', () => {
  const parus = publishedOf(page(true), D);
  assert.deepEqual(knownTotal({ parus }), { total: 4, selon: 'bedetheque' });
  assert.deepEqual(knownTotal({ total: 3, date: D, parus }), { total: 3, selon: 'vous' });
  assert.equal(knownTotal({ parus: { ...parus, finie: false } }), null);
  assert.equal(knownTotal(undefined), null);
  const whole = seriesAlbum([1, 2, 3, 4].map((n) => tome(n)), ID, { parus });
  assert.deepEqual([whole.complete, whole.selon, albumLine(whole)], [true, 'bedetheque', '4 sur 4 · complète']);
});

test('Série en cours : les tomes parus se voient, elle n\'est jamais dite complète', () => {
  const parus = publishedOf(page(false), D);
  const some = seriesAlbum([tome(1), tome(2)], ID, { parus });
  assert.deepEqual([some.manquants, some.total, albumLine(some)], [[3, 4], null, '2 sur 4 parus · il manque les 3, 4']);
  const all = seriesAlbum([1, 2, 3, 4].map((n) => tome(n)), ID, { parus });
  assert.deepEqual([all.complete, albumLine(all)], [false, '4 sur 4 parus']);
  assert.equal(albumLine(seriesAlbum([tome(6)], ID, { parus })).includes('parus'), false, 'un tome plus récent que la page lue');
});

test('Tomes manquants : ceux parus après votre dernier aussi, sauf au-delà du total que vous dites', () => {
  const parus = publishedOf(page(false), D);
  const items = [tome(1), tome(2)];
  assert.deepEqual(missingTomes(items), []);
  assert.deepEqual(missingTomes(items, new Map([[ID, { parus }]]))[0].manquants, [3, 4]);
  assert.deepEqual(missingTomes(items, new Map([[ID, { total: 3, date: D, parus }]]))[0].manquants, [3]);
});

test('Une envie prend le titre, la couverture et la provenance de la liste', () => {
  const declared = { parus: publishedOf(page(false), D) };
  const wish = wishlistTome(tome(1), 3, D, publishedTome(declared, 3));
  assert.deepEqual([wish.meta.titre, wish.meta.tome, wish.meta.couvertureUrl, wish.ids.isbn], ['Titre 3', '3', 'https://exemple.org/3.jpg', '9782070360024']);
  assert.ok(wish.sources.find(({ nom }) => nom === 'bedetheque').champs.includes('titre'));
  assert.ok(!wish.sources[0].champs.includes('titre'));
  const bare = wishlistTome(tome(1), 3, D);
  assert.deepEqual([bare.meta.titre, 'ids' in bare, bare.sources.length], ['La Tour noire', false, 1]);
});

test('Demander aussi pour un genre ou des contributeurs ; pas pour ce qui attend déjà', () => {
  const full = { titre: 'Tome 1', serie: 'La Tour noire', tome: '1', auteurs: ['Ada Lune'], editeur: 'Brume', couvertureUrl: 'https://exemple.org/1.jpg', genre: 'Fantasy', contributions: [{ nom: 'Ada Lune', role: 'scenariste' }] };
  const asked = (meta, more) => toAskSeries([tome(1, { meta, ...more })], D).length;
  assert.equal(asked(full), 0);
  assert.equal(asked({ ...full, genre: '' }), 1);
  assert.equal(asked({ ...full, contributions: undefined }), 1);
  assert.equal(asked({ ...full, genre: undefined }, { trouve: { date: D, champs: { genre: 'Fantasy' }, sources: [] } }), 0);
});

test('SensCritique et Letterboxd : la page gardée se relit, telle que le relais l\'admet', () => {
  for (const [url, label] of [['https://www.senscritique.com/jeuvideo/star_wing/125150', 'SensCritique'], ['https://letterboxd.com/film/fight-club/', 'Letterboxd']]) {
    assert.equal(shopPageOf({ ids: { pageUrl: url } }), url);
    assert.ok(checkTarget(url).url);
    assert.equal(siteLabelOf(url), label);
  }
  assert.equal(shopPageOf({ ids: { pageUrl: 'https://www.senscritique.com/recherche?query=x' } }), null);
  assert.equal(shopPageOf({ ids: { pageUrl: 'https://www.bedetheque.com/BD-x-1.html' } }), null, 'un album se lit avec sa série');
});

test('Sauvegarde : la liste des tomes revient, une liste mal faite non', () => {
  const parus = publishedOf(page(true), D);
  const series = { [ID]: { parus }, 'bd~a': { total: 9, date: D, parus }, 'bd~b': { parus: { ...parus, tomes: [{ n: 0 }] } }, 'bd~c': { parus: { ...parus, url: 'javascript:alert(1)' } }, 'bd~d': {} };
  assert.deepEqual(Object.keys(parseBackup(createBackup([tome(1)], {}, {}, null, { series })).series), [ID, 'bd~a']);
});

test('Deux appareils : le total dit sur l\'un et la liste lue sur l\'autre se gardent tous deux', async () => {
  const home = await household([volume('v1')]);
  const phone = await home.open('telephone');
  const desk = await home.open('ordinateur');
  const parus = publishedOf(page(false), D);
  phone.cut();
  phone.store.saveSeriesTotal(ID, { total: 5, date: D });
  desk.store.saveSeriesPublished(ID, parus);
  await settle();
  await phone.reconnect();
  await settle();
  for (const { store } of [phone, desk]) assert.deepEqual(store.getSeriesTotals().get(ID), { total: 5, date: D, parus });
  desk.store.saveSeriesTotal(ID, null);
  await settle();
  assert.deepEqual(phone.store.getSeriesTotals().get(ID), { parus });
});
