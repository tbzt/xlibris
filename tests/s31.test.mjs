// S31 : films et séries par la BnF (code-barres EAN, titre). La lecture des notices XML (DOMParser) est vérifiée
// dans le navigateur sur docs/samples/bnf-film-ean.xml, bnf-film-bluray.xml et bnf-serie-titre.xml.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { videoSupport } from '../js/sources/bnf.js';
import { sourcesForCode } from '../js/sources/index.js';
import { detectedKind, mergeCandidates } from '../js/merge.js';
import { resolveKind } from '../js/catalog.js';

const noKeys = { googlebooks: '', discogs: '' };

test('Support d\'après la zone 215 (échantillons réels)', () => {
  assert.equal(videoSupport('1 DVD vidéo monoface zone 2 (1 h 52 min)'), 'dvd');
  assert.equal(videoSupport('4 DVD vidéo monofaces double couche zone 2'), 'dvd');
  assert.equal(videoSupport('1 BD vidéo'), 'bluray');
  assert.equal(videoSupport('1 disque Blu-ray'), 'bluray');
  assert.equal(videoSupport('1 vol. (332 p.)'), null);
});

test('Codes : la BnF lit ISBN et EAN ; Open Library les ISBN seulement ; MusicBrainz les EAN', () => {
  const names = (kind) => sourcesForCode(kind, noKeys).map(({ name }) => name);
  assert.deepEqual(names('isbn'), ['bnf', 'sudoc', 'openlibrary', 'inventaire']); // S51
  assert.deepEqual(names('ean'), ['bnf', 'musicbrainz', 'wikidata']); // S35 : jeux de société par Wikidata
  assert.deepEqual(names('upc'), ['bnf', 'musicbrainz', 'wikidata']);
});

test('Catégorie proposée : film ou série avec son support ; la BnF l\'emporte pour un film', () => {
  const bnf = { source: 'bnf', confidence: 0.9, fields: { type: 'serie:dvd', meta: { titre: 'Kaamelott', auteurs: ['Alexandre Astier'] }, ids: { ean: '3475001013668' } } };
  const mb = { source: 'musicbrainz', confidence: 0.8, fields: { type: 'cd', meta: { titre: 'Autre chose' }, ids: {} } };
  assert.equal(detectedKind({ musicbrainz: mb, bnf }), 'serie:dvd');
  assert.deepEqual(resolveKind('film:bluray'), { type: 'film', supports: ['bluray'] });
  const merged = mergeCandidates({ musicbrainz: mb, bnf }, 'serie:dvd', '2026-12-20');
  assert.equal(merged.meta.titre, 'Kaamelott');
});
