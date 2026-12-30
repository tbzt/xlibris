// Analyse des réponses réelles (docs/samples). La BnF (XML) se teste dans le navigateur : tests/navigateur.html.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { cleanCode, isbn10To13, isbn13To10, parseCode } from '../js/isbn.js';
import { compact } from '../js/sources/common.js';
import { bookToFields, workToFields } from '../js/sources/openlibrary.js';

const sample = async (file) => JSON.parse(await readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8'));

test('ISBN : nettoyage, contrôle, conversions', () => {
  assert.equal(cleanCode('978-2-07-036002-4'), '9782070360024');
  assert.equal(cleanCode('2-253-00422-x'), '225300422X');
  assert.equal(isbn10To13('2253004227'), '9782253004226');
  assert.equal(isbn13To10('9782070360024'), '2070360024');
  assert.equal(isbn13To10('9791028432744'), null);
  assert.deepEqual(parseCode('2-07-036002-4'), { kind: 'isbn', code: '2070360024', isbn13: '9782070360024', isbn10: '2070360024' });
  assert.equal(parseCode('9782070360025'), null); // clé fausse
  assert.equal(parseCode('5099902987613').kind, 'ean');
  assert.equal(parseCode('036000291452').kind, 'upc');
  assert.equal(parseCode('abc'), null);
});

test('compact retire les valeurs vides en profondeur', () => {
  assert.equal(compact('e\u0301'), '\u00e9');
  assert.deepEqual(compact({ a: null, b: '', c: [], d: { e: undefined }, f: ' x ', g: 0, h: [null, 'y'] }), { f: 'x', g: 0, h: ['y'] });
});

test('Open Library api/books → édition', async () => {
  const books = await sample('openlibrary-books.json');
  const fields = compact(bookToFields(books['ISBN:9782012101333'], '9782012101333'));
  assert.deepEqual(fields.meta, {
    titre: 'Astérix le Gaulois', auteurs: ['René Goscinny', 'Albert Uderzo'], editeur: 'Hachette Livre', annee: 2006, pages: 48,
  });
  assert.deepEqual(fields.ids, { isbn: '9782012101333', olid: 'OL21632116M' });
  assert.equal(compact(bookToFields(books['ISBN:9782070360024'], '9782070360024')).meta.annee, 1972);
});

test('Open Library search.json → œuvre, sans éditeur ni ISBN', async () => {
  const { docs } = await sample('openlibrary-search.json');
  const fields = compact(workToFields(docs.find((doc) => doc.cover_i)));
  assert.match(fields.meta.couvertureUrl, /^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-M\.jpg$/);
  assert.equal(fields.meta.editeur, undefined);
  assert.equal(fields.ids?.isbn, undefined);
});

// ——— Google Books (échantillons relevés avec la clé de l'utilisateur) ———
import { lookupByCode as googleLookup, matchingVolumes, volumeToFields } from '../js/sources/googlebooks.js';

const googleSample = async (file) => JSON.parse(await readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8'));

test('Google Books : notice portant l\'ISBN demandé, vignette en https sans effet de page', async () => {
  const code = parseCode('9782012101333');
  const [volume] = matchingVolumes(await googleSample('googlebooks-isbn.json'), code);
  assert.deepEqual(compact(volumeToFields(volume)), {
    meta: {
      titre: 'Astérix le Gaulois', annee: 2010, pages: 48, langue: 'fr',
      couvertureUrl: 'https://books.google.com/books/content?id=ihkWngEACAAJ&printsec=frontcover&img=1&zoom=1&source=gbs_api',
    },
    ids: { isbn: '9782012101333', googleId: 'ihkWngEACAAJ' },
  });
});

test('Google Books : une autre édition (sans l\'ISBN) et une réponse vide ne donnent rien', async () => {
  assert.deepEqual(matchingVolumes(await googleSample('googlebooks-autre-edition.json'), parseCode('9782070360024')), []);
  assert.deepEqual(matchingVolumes(await googleSample('googlebooks-vide.json'), parseCode('9782374414836')), []);
});

test('Google Books : sans clé, aucun appel', async () => {
  assert.deepEqual(await googleLookup('9782012101333', {}), []);
});

// ——— MusicBrainz (échantillons du 2026-12-19, Random Access Memories) ———
import { barcodeForms, formatType, releaseToFields, sortReleases } from '../js/sources/musicbrainz.js';

test('MusicBrainz : formes EAN / UPC d\'un code de disque', () => {
  assert.deepEqual(barcodeForms('0888837168625'), ['0888837168625', '888837168625']);
  assert.deepEqual(barcodeForms('888837168625'), ['0888837168625', '888837168625']);
  assert.deepEqual(barcodeForms('4006381333931'), ['4006381333931']);
  assert.equal(barcodeForms('9782012101333'), null);
  assert.equal(barcodeForms('123'), null);
});

test('MusicBrainz : cinq pressages CD pour un code, la France en tête', async () => {
  const { releases } = await googleSample('musicbrainz-barcode-cd.json');
  const sorted = sortReleases(releases);
  assert.deepEqual(sorted.map(({ country }) => country), ['FR', 'BR', 'AU', 'US', 'CA']);
  assert.deepEqual(compact(releaseToFields(sorted[0])), {
    type: 'cd',
    meta: {
      titre: 'Random Access Memories', auteurs: ['Daft Punk'], editeur: 'Columbia', annee: 2013,
      edition: 'FR · 2013-05-20 · CD · réf. 88883716862',
    },
    ids: { ean: '0888837168625', mbid: 'f6758afb-ecff-410e-8979-b131cfa3c6d3', mbGroupe: 'aa997ea0-2936-40bd-884d-3af8a0e064dc' },
  });
  assert.equal(releaseToFields(sorted.find(({ country }) => country === 'US')).ids.ean, '0888837168625', 'UPC ramené à l\'EAN');
});

test('MusicBrainz : vinyle reconnu à son format', async () => {
  const { releases } = await googleSample('musicbrainz-barcode-vinyle.json');
  assert.deepEqual(releases.map(({ media }) => formatType(media)), ['vinyle', 'vinyle']);
  assert.equal(formatType([{ format: 'Digital Media' }]), null);
  assert.equal(formatType([{ format: 'Enhanced CD' }]), 'cd');
});

// ——— Discogs (échantillons du 2026-12-19, jeton retiré) ———
import { matchingResults, resultToFields, sortResults, splitTitle, statsToEstimation } from '../js/sources/discogs.js';
import { barcodeForms as forms } from '../js/isbn.js';

test('Discogs : pressages officiels en CD ou vinyle, code exact, Europe avant les autres', async () => {
  const cd = matchingResults(await googleSample('discogs-search-cd.json'), forms('0888837168625'));
  assert.deepEqual(cd.map(({ country }) => country), ['South Korea', 'Colombia'], 'cassette non officielle écartée');
  const vinyl = sortResults(matchingResults(await googleSample('discogs-search-vinyle.json'), forms('888837168618')));
  assert.deepEqual(vinyl.map(({ country }) => country), ['UK, Europe & US', 'US']);
  assert.deepEqual(compact(resultToFields(vinyl[0], forms('888837168618'))), {
    type: 'vinyle',
    meta: {
      titre: 'Random Access Memories', auteurs: ['Daft Punk'], editeur: 'Columbia', annee: 2013,
      edition: 'UK, Europe & US · 2013 · Vinyl LP Album Stereo · 180 Gram · réf. 88883716861',
      genre: 'Electronic',
      styles: ['Disco', 'Funk', 'Synth-pop', 'Electro', 'French House', 'Pop'], // S120 : autres genres à la fin, sans « Funk / Soul » (Funk y est)
    },
    ids: { ean: '0888837168618', discogsReleaseId: '4570366', discogsMaster: '556257' },
  });
});

test('Discogs : titre « Artiste - Titre », homonymes et compilations', () => {
  assert.deepEqual(splitTitle('Daft Punk - Random Access Memories'), { titre: 'Random Access Memories', auteurs: ['Daft Punk'] });
  assert.deepEqual(splitTitle('Air (2) - Moon Safari'), { titre: 'Moon Safari', auteurs: ['Air'] });
  assert.deepEqual(splitTitle('Various - Now 1'), { titre: 'Now 1', auteurs: [] });
});

test('Discogs : cote = prix le plus bas demandé, avec lien et date ; rien si rien en vente', async () => {
  const stats = await googleSample('discogs-marketplace-stats.json');
  assert.deepEqual(statsToEstimation(stats.release_23575493, '23575493', '2026-12-19'), {
    min: 27.49, devise: 'EUR', date: '2026-12-19', methode: 'discogs', confiance: 'moyenne', enVente: 26,
    comparables: [{ url: 'https://www.discogs.com/sell/release/23575493', prix: 27.49, date: '2026-12-19', source: 'discogs', etat: null }],
  });
  assert.equal(statsToEstimation(stats.release_36628624, '36628624', 'd'), null);
});

test('Fusion musique : Discogs prime, mais la pochette vient de Cover Art Archive', async () => {
  const { mergeCandidates } = await import('../js/merge.js');
  const picks = {
    discogs: { source: 'discogs', fields: { meta: { titre: 'RAM', couvertureUrl: 'https://i.discogs.com/x.jpg', annee: 2013 }, ids: { discogsReleaseId: '1' } } },
    musicbrainz: { source: 'musicbrainz', fields: { meta: { titre: 'RAM (MB)', couvertureUrl: 'https://coverartarchive.org/release/y/front-250' }, ids: { mbid: 'y' } } },
  };
  const merged = mergeCandidates(picks, 'vinyle', 'd');
  assert.equal(merged.meta.titre, 'RAM');
  assert.equal(merged.meta.couvertureUrl, 'https://coverartarchive.org/release/y/front-250');
  assert.deepEqual(merged.sources.find(({ nom }) => nom === 'musicbrainz').champs, ['couvertureUrl', 'mbid']);
});
