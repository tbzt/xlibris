// Pages produit (JSON-LD schema.org) : extraits réels dans docs/samples/page-*.html.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { isKnownPage, jsonLdBlocks, pageToFields, titleWithoutRange } from '../js/sources/productpage.js';

const page = (file) => readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8');
const BBE = 'https://shop.black-book-editions.fr/produit/135660PHY/0/chroniques-oubliees-contemporain-2e-edition/blockbusters-chroniques-oubliees-contemporain-2eme-edition';
const PHILIBERT = 'https://www.philibertnet.com/fr/iello/181602-le-dilemme-de-la-reine-3701551706799.html';

test('Page Black Book : titre sans la gamme, gamme du fil d\'Ariane, ISBN, prix éditeur', async () => {
  const { meta, ids } = pageToFields(await page('page-blackbook.html'), BBE);
  assert.equal(meta.titre, 'Blockbusters');
  assert.equal(meta.gamme, 'Chroniques Oubliées Contemporain 2e édition');
  assert.equal(meta.editeur, 'Black Book Éditions');
  assert.equal(meta.annee, 2026);
  assert.equal(meta.langue, 'fr');
  assert.match(meta.couvertureUrl, /^https:\/\/img\.black-book-editions\.fr\/.+blobusters1\.png$/);
  assert.deepEqual(meta.prixInitial, { montant: 29.9, devise: 'EUR', source: 'blackbook' });
  assert.equal(ids.isbn, '9782386781421');
  assert.equal(ids.pageUrl, BBE);
});

test('Page Philibert : éditeur d\'après « Par éditeurs », EAN, prix du jour (S34)', async () => {
  const { meta, ids } = pageToFields(await page('page-philibert.html'), PHILIBERT);
  assert.equal(meta.titre, 'Le Dilemme de la Reine');
  assert.equal(meta.editeur, 'Iello');
  assert.equal(meta.gamme, null);
  assert.deepEqual(meta.prixInitial, { montant: 149.95, devise: 'EUR', source: 'philibert' });
  assert.equal(ids.isbn, null);
  assert.equal(ids.ean, '3701551706799');
  assert.match(meta.couvertureUrl, /^https:\/\/cdn1\.philibertnet\.com\/\d+-thickbox_default\//, 'la grande image, pas la miniature');
});

test('Page produit : JSON-LD mal formé ignoré, page sans produit → null', () => {
  const html = '<script type="application/ld+json">{oups</script><script type="application/ld+json">{"@graph":[{"@type":"WebSite","name":"x"}]}</script>';
  assert.equal(jsonLdBlocks(html).length, 1);
  assert.equal(pageToFields(html, 'https://www.legrog.org/jeux/x'), null);
});

test('Titre sans gamme : seulement si la fin du titre est la gamme', () => {
  assert.equal(titleWithoutRange('Blockbusters - Chroniques Oubliées Contemporain 2ème édition', 'Chroniques Oubliées Contemporain 2e édition'), 'Blockbusters');
  assert.equal(titleWithoutRange('Cats ! - La Mascarade', 'Pathfinder'), 'Cats ! - La Mascarade');
  assert.equal(titleWithoutRange('Sans tiret', 'Gamme'), 'Sans tiret');
});

test('Sites lisibles par le relais', () => {
  assert.ok(isKnownPage(PHILIBERT));
  assert.ok(!isKnownPage('https://www.decitre.fr/livres/x.html'));
  assert.ok(!isKnownPage('pas une adresse'));
});
