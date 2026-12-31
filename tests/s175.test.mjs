// S175 : Bédéthèque, SensCritique et Letterboxd, lus par le relais (échantillons réels, docs/samples/).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { albumFor, albumsOf, indexEntries, indexUrl, seriesNamed, seriesName, wholeSeries } from '../js/sources/bedetheque.js';
import { applySeries, seriesOf, toAskSeries } from '../js/sources/bedetheque-series.js';
import { isKnownPage, pageToFields, workSearchLinks } from '../js/sources/productpage.js';
import { checkTarget } from '../worker/relay.js';

const D = '2026-12-31';
const sample = (name) => readFileSync(new URL(`../docs/samples/${name}`, import.meta.url), 'utf8');
const ALBUM = 'https://www.bedetheque.com/BD-Blacksad-Tome-1-Quelque-part-entre-les-ombres-15161.html';

test('Relais : une série, un album, l\'index, une œuvre ; ni recherche ni membres', () => {
  for (const url of [ALBUM, 'https://www.bedetheque.com/serie-500-BD-Blacksad__10000.html', 'https://www.bedetheque.com/bandes_dessinees_T.html', 'https://www.bedetheque.com/bandes_dessinees_0.html',
    'https://www.senscritique.com/jeuvideo/star_wing/125150', 'https://letterboxd.com/film/fight-club/']) assert.ok(checkTarget(url).url, url);
  for (const url of ['https://www.bedetheque.com/search/albums?RechISBN=1', 'https://www.bedetheque.com/ajax/x', 'https://www.senscritique.com/recherche?query=x', 'https://www.senscritique.com/quelquun',
    'https://letterboxd.com/quelquun/films/', 'https://letterboxd.com/film/x/reviews/']) assert.match(checkTarget(url).error, /chemin/, url);
});

test('Bédéthèque : la page d\'une série', () => {
  const [first, whole] = albumsOf(sample('bedetheque-serie.html'));
  assert.deepEqual([first.meta.serie, first.meta.tome, first.meta.titre, first.meta.annee, first.meta.editeur, first.meta.langue, first.ids], ['Blacksad', '1', 'Quelque part entre les ombres', 2000, 'Dargaud', 'fr', { isbn: '9782205049657', pageUrl: ALBUM }]);
  assert.deepEqual(first.meta.auteurs, ['Juan Díaz Canalès', 'Juanjo Guarnido']);
  assert.deepEqual(first.meta.contributions.at(-1), { nom: 'Régis Loisel', role: 'prefacier' });
  assert.match(first.meta.couvertureUrl, /\/media\/Couvertures\/Couv_15161\.jpg$/);
  assert.deepEqual([whole.meta.titre, whole.meta.tome], ['L\'Intégrale', null], 'une intégrale n\'est pas le tome 1');
});

test('Bédéthèque : la page d\'un album et ses rééditions', () => {
  const html = sample('bedetheque-album.html');
  const page = pageToFields(html, ALBUM);
  assert.deepEqual([page.type, page.meta.serie, page.meta.tome, page.meta.titre, page.ids.isbn], ['bd', 'Blacksad', '1', 'Quelque part entre les ombres', '9782205049657']);
  assert.equal(albumsOf(html).length, 2);
  assert.equal(pageToFields(html, 'https://www.bedetheque.com/serie-500-BD-Blacksad.html'), null);
  assert.ok(isKnownPage(ALBUM));
});

test('Bédéthèque : retrouver une série dans l\'index', () => {
  const entries = indexEntries(sample('bedetheque-index.html'));
  assert.ok(entries.length > 4 && entries.every(({ url, nom }) => url && nom));
  assert.deepEqual(seriesName('Tour noire (La) (Brume Comics)'), { nom: 'La Tour noire', notes: ['Brume Comics'] });
  assert.deepEqual([indexUrl('La Tour noire'), indexUrl('L\'Été'), indexUrl('300'), indexUrl('…')].map((url) => url?.at(-6) ?? null), ['T', 'E', '0', null]);
  assert.equal(wholeSeries('https://www.bedetheque.com/serie-500-BD-Blacksad.html'), 'https://www.bedetheque.com/serie-500-BD-Blacksad__10000.html');
  const list = [['Tour noire (1997)', 'en'], ['Tour noire (Lune Comics)', 'fr'], ['Tour noire (Brume Comics)', 'fr'], ['Tour noire et blanche', 'fr']].map(([label, langue]) => ({ url: label, ...seriesName(label), langue }));
  assert.deepEqual(seriesNamed(list, 'La Tour noire', { editeurs: ['Brume'] }).map(({ url }) => url), ['Tour noire (Brume Comics)', 'Tour noire (Lune Comics)', 'Tour noire (1997)']);
  const authors = [['Joker noir (Bruno)', 'fr'], ['Joker noir (Lune/Brume)', 'fr']].map(([label, langue]) => ({ url: label, ...seriesName(label), langue }));
  assert.equal(seriesNamed(authors, 'Joker noir', { auteurs: ['Ada Lune'] })[0].url, 'Joker noir (Lune/Brume)');
});

const volume = (id, more, ids = {}) => ({ id, type: 'comics', possession: 'possede', ids, sources: [], meta: { auteurs: ['Ada Lune'], ...more } });
const album = (tome, titre, isbn) => ({ id: tome, meta: { titre, serie: 'La Tour noire', tome, auteurs: ['Ada Lune', 'Jean Brume'], contributions: [], editeur: 'Brume', annee: 2001, couvertureUrl: `https://exemple.org/${tome}.jpg` }, ids: { isbn, pageUrl: `https://www.bedetheque.com/BD-x-${tome}.html` } });

test('Reconnaître un volume : l\'ISBN, sinon le titre ou le tome du même auteur', () => {
  const albums = [album('1', 'Le grand retour', '9782070360024'), album('2', 'La nuit', '9782253030331')];
  assert.equal(albumFor(volume('a', { titre: 'Autre titre' }, { isbn: '9782070360024' }), albums).sur, true);
  const near = albumFor(volume('b', { titre: 'Le Grand Retour' }, { isbn: '9782070413119' }), albums);
  assert.deepEqual([near.sur, near.album.meta.tome, near.album.meta.annee, near.album.ids.isbn], [false, '1', undefined, null], 'une autre impression : ni son année, ni son code');
  assert.equal(albumFor(volume('c', { titre: 'La Tour noire', serie: 'Tour noire', tome: '2' }), albums).album.meta.titre, 'La nuit');
  assert.equal(albumFor(volume('d', { titre: 'Le Grand Retour', auteurs: ['Un Autre'] }), albums), null);
  assert.equal(albumFor(volume('e', { titre: 'Inconnu' }), albums), null);
  const elsewhere = albumFor(volume('f', { titre: 'Le Grand Retour', editeur: 'Lune Comics' }), albums);
  assert.deepEqual([elsewhere.proche, elsewhere.album.meta.tome, elsewhere.album.meta.couvertureUrl, elsewhere.album.meta.editeur], [false, '1', undefined, undefined], 'autre éditeur : pas sa couverture');
});

test('Une série entière : ce qui manque attend votre accord', () => {
  const items = [
    volume('a', { titre: 'Le grand retour', serie: 'La Tour noire', tome: '1', editeur: 'Le mien' }, { isbn: '9782070360024' }),
    volume('b', { titre: 'La nuit', serie: 'La Tour noire', tome: '2', editeur: 'Brume', couvertureUrl: 'https://exemple.org/mienne.jpg' }),
    { ...volume('w', { titre: 'La Tour noire', serie: 'La Tour noire', tome: '3' }), possession: 'wishlist' },
  ];
  assert.deepEqual(toAskSeries(items, D).map((group) => group.map(({ id }) => id)), [['a', 'b']]);
  assert.deepEqual(seriesOf(items, items[1]).map(({ id }) => id), ['a', 'b']);
  const { next, reconnus } = applySeries([items[0], items[1]], { albums: [album('1', 'Le grand retour', '9782070360024'), album('2', 'La nuit', '9782253030331')] }, D);
  assert.equal(reconnus, 2);
  assert.deepEqual([next[0].trouve.champs.couvertureUrl, next[0].trouve.champs.editeur, next[0].meta.editeur, next[0].meta.couvertureUrl], ['https://exemple.org/1.jpg', undefined, 'Le mien', undefined]);
  assert.equal(next[1].trouve?.champs.couvertureUrl, undefined);
  assert.deepEqual(toAskSeries(next, D), [], 'pas redemandée');
  assert.equal(applySeries([items[0]], null, D).reconnus, 0);
});

test('SensCritique et Letterboxd : films, séries, livres, jeux vidéo, disques', () => {
  const works = JSON.parse(sample('pages-oeuvres.json'));
  const read = (name, comment = false) => {
    const json = JSON.stringify(works[name]);
    return pageToFields(`<script type="application/ld+json">${comment ? `\n/* <![CDATA[ */\n${json}\n/* ]]> */\n` : json}</script>`, works[name].url);
  };
  assert.deepEqual(['film', 'serie', 'livre', 'jeuvideo', 'album'].map((name) => read(name).type), ['film', 'serie', 'livre', 'jeuvideo', 'album']);
  const film = read('letterboxd', true);
  assert.deepEqual([film.type, film.meta.titre, film.meta.auteurs, film.meta.annee, film.meta.genre], ['film', 'Fight Club', ['David Fincher'], 1999, 'Drame']);
  const livre = read('livre');
  assert.deepEqual([livre.meta.titreOriginal, livre.meta.annee, livre.ids.isbn], ['Pride and Prejudice', null, undefined], 'l\'ISBN d\'une édition quelconque n\'est pas le vôtre');
  assert.equal(read('serie').meta.auteurs[0], 'Hwang Dong-Hyuk');
  assert.deepEqual(workSearchLinks('x', 'comics').map(({ label }) => label), ['Bédéthèque', 'SensCritique']);
  assert.deepEqual(workSearchLinks('x', 'jdr'), []);
});

test('Relais : un refus du site se dit, il ne se confond pas avec une panne', async (t) => {
  const { default: relay } = await import('../worker/relay.js');
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const ask = async (status) => {
    globalThis.fetch = async () => new Response('non', { status });
    return (await relay.fetch(new Request(`https://relais.test/?url=${encodeURIComponent(ALBUM)}`, { headers: { Origin: 'https://tbzt.github.io' } }))).status;
  };
  assert.deepEqual([await ask(403), await ask(429), await ask(500), await ask(404)], [429, 429, 502, 404]);
});
