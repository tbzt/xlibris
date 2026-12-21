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
  assert.throws(() => parseClip(`${CLIP_PREFIX}{"url":"https://x.fr/","html":`), /incomplète/);
  assert.throws(() => parseClip(clipOf('javascript:alert(1)', '')), /illisible/);
  assert.throws(() => fromClip(clipOf('https://exemple.fr/', '<title>Accueil</title>')), /Page : la page reçue n'est pas une fiche/);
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
