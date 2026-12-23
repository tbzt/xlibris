// S36 : page lue par le relais mais non reconnue — l'application dit ce qu'elle a reçu.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { receivedPage } from '../js/sources/productpage.js';

test('Page non reconnue : titre, type Open Graph, page anti-robots signalée', () => {
  assert.match(receivedPage('<html><head><title>Just a moment...</title></head><body>cf-challenge</body></html>'), /vérification anti-robots.*« Just a moment\.\.\. »/);
  const range = receivedPage('<head><meta property="og:type" content="website"/><title>Trône de Fer (Le) - GRoG</title></head>');
  assert.match(range, /pas une fiche d'ouvrage reconnue \(« Trône de Fer \(Le\) - GRoG », type website/);
});

import { readFileSync } from 'node:fs';
import { BOOKMARKLET_SOURCE, CLIP_PREFIX, bookmarkletHref, isClip, parseClip } from '../js/pageclip.js';
import { fromClip, openGraphFields } from '../js/sources/productpage.js';

const grogPage = readFileSync(new URL('../docs/samples/grog-te-deum.html', import.meta.url), 'utf8');
const clipOf = (url, html) => CLIP_PREFIX + JSON.stringify({ v: 1, url, html });

test('Favori « Copier la fiche » : code valide, adresse javascript: sur une ligne', () => {
  assert.doesNotThrow(() => new Function(BOOKMARKLET_SOURCE)); // eslint-disable-line no-new-func
  assert.doesNotThrow(() => new Function(BOOKMARKLET_SOURCE.replace(/\n/g, ''))); // telle qu'elle part dans le favori
  const href = bookmarkletHref();
  assert.match(href, /^javascript:/);
  assert.equal(decodeURIComponent(href.slice('javascript:'.length)), BOOKMARKLET_SOURCE.replace(/\n/g, ''));
  assert.ok(!/[\s#]/.test(href), 'ni espace ni # en clair');
});

test('Fiche copiée : lue comme une page du relais (GRoG), adresse sans ancre ; texte abîmé refusé', () => {
  const [page] = fromClip(clipOf('https://www.legrog.org/jeux/te-deum/x-fr#haut', grogPage));
  assert.equal(page.source, 'grog');
  assert.equal(page.fields.meta.titre, 'Te Deum Pour un Massacre');
  assert.equal(page.fields.ids.isbn, '9782916323121');
  assert.equal(parseClip(clipOf('https://www.legrog.org/jeux/a#b', '')).url, 'https://www.legrog.org/jeux/a');
  assert.equal(isClip('https://www.legrog.org/'), false);
  assert.throws(() => parseClip(`${CLIP_PREFIX}{"v":1,"url":"https://x.fr/","n":4096,"html":"<html>${'x'.repeat(1000)}`), /coupée au collage \(1 Ko reçus sur 4 Ko\).*Coller la fiche/);
  assert.throws(() => parseClip(clipOf('javascript:alert(1)', '')), /illisible/);
  assert.throws(() => fromClip(clipOf('https://exemple.fr/', '<title>Accueil</title>')), /Page : la page reçue n'est pas une fiche/);
});

test('Couverture jointe par le favori : photo de la fiche, à la place de l\'adresse ; image douteuse ignorée', () => {
  const url = 'https://www.legrog.org/jeux/te-deum/x-fr';
  const clip = (img) => CLIP_PREFIX + JSON.stringify({ v: 1, url, n: grogPage.length, img, html: grogPage });
  const image = 'data:image/jpeg;base64,/9j/4AAQ';
  const [page] = fromClip(clip(image));
  assert.equal(page.photo, image);
  assert.equal(page.fields.meta.couvertureUrl ?? null, null);
  assert.equal(page.fields.meta.titre, 'Te Deum Pour un Massacre');
  for (const bad of ['https://x.fr/a.jpg', 'data:image/svg+xml;base64,AAAA', 'data:image/jpeg;base64,"><script>', 3]) {
    const [other] = fromClip(clip(bad));
    assert.equal(other.photo, undefined, String(bad));
    assert.match(other.rappel, /Refaites le favori/);
    assert.match(other.fields.meta.couvertureUrl, /legrog\.org\/visuels/, 'fiche d\'un ancien favori : rien ne change');
  }
});

test('Site quelconque : JSON-LD d\'un livre, sinon Open Graph d\'un livre ou d\'un produit', () => {
  const book = '<script type="application/ld+json">{"@type":"Book","name":"Le Trône de Fer","isbn":"9788415334439","publisher":{"name":"Edge"}}</script>';
  const [fromLd] = fromClip(clipOf('https://occasion.example/livre/1', book));
  assert.equal(fromLd.source, 'page');
  assert.equal(fromLd.fields.meta.titre, 'Le Trône de Fer');
  assert.equal(fromLd.fields.meta.editeur, 'Edge');
  const og = '<meta property="og:type" content="product"><meta property="og:title" content="Trône de Fer JdR"><meta property="og:image" content="https://occasion.example/a.jpg">';
  assert.deepEqual(openGraphFields(og, 'https://occasion.example/p'),
    { meta: { titre: 'Trône de Fer JdR', couvertureUrl: 'https://occasion.example/a.jpg' }, ids: { isbn: null, ean: null, pageUrl: 'https://occasion.example/p' } });
  assert.equal(openGraphFields('<meta property="og:type" content="website"><meta property="og:title" content="Accueil">', 'https://x.fr/'), null);
});

test('Fiche GRoG réelle copiée sur téléphone (Trône de Fer) : toute la fiche, gamme article en tête', () => {
  const html = readFileSync(new URL('../docs/samples/grog-trone-de-fer.html', import.meta.url), 'utf8');
  const [page] = fromClip(clipOf('https://www.legrog.org/jeux/trone-de-fer/song-of-ice-and-fire-2eme-edition/trone-de-fer-fr', html));
  const { meta, ids, notes } = page.fields;
  assert.equal(page.source, 'grog');
  assert.deepEqual([meta.titre, meta.gamme, meta.edition, meta.editeur, meta.annee, meta.pages, meta.typeOuvrage, meta.langue],
    ['Le Trône de Fer', 'Le Trône de Fer', '2e édition', 'Edge Entertainment', 2012, 320, 'Livre de base', 'fr']);
  assert.equal(meta.auteurs.length, 9);
  assert.ok(meta.auteurs.includes('Stephen Kenson')); // surnom retiré ; traducteurs et illustrateurs écartés
  assert.equal(ids.isbn, '9788415334439');
  assert.equal(meta.couvertureUrl, 'https://www.legrog.org/visuels/details/12510.jpg');
  assert.match(notes, /^Cette nouvelle édition du Jeu de Rôle du Trône de Fer/); // description du GRoG enfin testée
  assert.match(notes, /Matériel : Le Jeu de Rôle du Trône de Fer - Édition des Trônes\. Livre à couverture rigide de 320 pages/);
});
