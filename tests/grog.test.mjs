// GRoG : fiches d'ouvrage enregistrées par l'utilisateur (docs/samples/grog-*.html, extraits).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { frontArticle, grogPageToFields, singleVolumePages } from '../js/sources/grog.js';
import { pageToFields } from '../js/sources/productpage.js';

const page = (file) => readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8');
const FRANCE = 'https://www.legrog.org/jeux/shadowrun/sr-6eme-edition-/france-des-ombres-fr';

test('GRoG : supplément (France des Ombres), via le lecteur de pages', async () => {
  const { meta, ids } = pageToFields(await page('grog-france-des-ombres.html'), FRANCE);
  assert.equal(meta.titre, 'La France des Ombres');
  assert.equal(meta.gamme, 'Shadowrun');
  assert.equal(meta.edition, '6e Édition (2080+)');
  assert.equal(meta.editeur, 'Black Book Editions');
  assert.equal(meta.annee, 2023);
  assert.equal(meta.pages, 160);
  assert.equal(meta.langue, 'fr');
  assert.equal(meta.couvertureUrl, 'https://www.legrog.org/visuels/details/19711.jpg');
  assert.equal(meta.auteurs.length, 15);
  assert.equal(meta.auteurs[0], 'Michel Barthomeuf'); // surnom « 'Indiana Bougnat' » retiré
  assert.ok(meta.auteurs.includes('Thomas Bizet'));
  assert.equal(ids.isbn, '9782382276068');
  assert.equal(ids.pageUrl, FRANCE);
});

test('GRoG : coffret (Te Deum), ISBN mal découpé, illustrateurs écartés, pas de nombre de pages', async () => {
  const { meta, ids } = grogPageToFields(await page('grog-te-deum.html'), 'https://www.legrog.org/jeux/te-deum-pour-un-massacre/2eme-edition/te-deum-pour-un-massacre-2eme-ed-fr');
  assert.equal(meta.titre, 'Te Deum Pour un Massacre');
  assert.equal(meta.edition, '2e édition');
  assert.equal(meta.editeur, 'Editions du Matagot');
  assert.equal(meta.annee, 2010);
  assert.equal(meta.pages, null); // « 2 livres … de 546 pages et 558 pages »
  assert.ok(meta.auteurs.includes('Jean-Philippe Jaworski'));
  assert.ok(!meta.auteurs.includes('Rolland Barthélémy')); // illustrateur
  assert.equal(ids.isbn, '9782916323121'); // « 978-2916323-12-1 »
});

test('GRoG : kit de démo (Premier Cahier Gris), ISBN 979-10, sans sous-gamme', async () => {
  const { meta, ids } = grogPageToFields(await page('grog-premier-cahier-gris.html'), 'https://www.legrog.org/jeux/penombre/premier-cahier-gris-fr');
  assert.equal(meta.titre, 'Le Premier Cahier Gris');
  assert.equal(meta.gamme, 'Pénombre');
  assert.equal(meta.edition, null);
  assert.equal(meta.editeur, 'Aether Labs');
  assert.equal(meta.annee, 2025);
  assert.equal(meta.pages, null); // coffret de deux livrets
  assert.ok(meta.auteurs.includes('Julien Arnaud') && meta.auteurs.includes('Mathieu Gaborit'));
  assert.ok(!meta.auteurs.includes('Franck Achard')); // couverture, maquette
  assert.equal(ids.isbn, '9791097805500');
});

test('GRoG : article en tête, pages d\'un ouvrage unique, page qui n\'est pas une fiche', () => {
  assert.equal(frontArticle('France des Ombres (La)'), 'La France des Ombres');
  assert.equal(frontArticle('Arbre (L\')'), 'L\'Arbre');
  assert.equal(frontArticle('Shadowrun'), 'Shadowrun');
  assert.equal(singleVolumePages('Livre à couverture rigide de 160 pages.'), 160);
  assert.equal(singleVolumePages('Un coffret contenant 2 livrets de 64 et 48 pages'), null);
  assert.equal(grogPageToFields('<meta property="og:type" content="website"/>', 'https://www.legrog.org/jeux/x'), null);
});
