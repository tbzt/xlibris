// Couvertures de Philibert (1.58.1) : grande image, marges blanches.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrateItem } from '../js/catalog.js';
import { bestCover, contentRatio } from '../js/cover-url.js';

const small = 'https://cdn1.philibertnet.com/560363-cart_default/livre-9782490703227.jpg';
const large = 'https://cdn1.philibertnet.com/560363-thickbox_default/livre-9782490703227.jpg';

test('Miniature remplacée par la grande image ; autres adresses intactes', () => {
  assert.equal(bestCover(small), large);
  assert.equal(bestCover(large), large);
  assert.equal(bestCover('https://covers.openlibrary.org/b/id/1-M.jpg'), 'https://covers.openlibrary.org/b/id/1-M.jpg');
  assert.equal(bestCover(undefined), undefined);
});

test('Fiche déjà enregistrée : corrigée à la lecture, couvertures proposées comprises', () => {
  const item = { id: 'a', type: 'jdr', meta: { titre: 'X', couvertureUrl: small }, preuves: { couvertureUrl: [{ source: 'philibert', valeur: small }], annee: [] } };
  const read = migrateItem(item);
  assert.equal(read.meta.couvertureUrl, large);
  assert.equal(read.preuves.couvertureUrl[0].valeur, large);
  assert.equal(item.meta.couvertureUrl, small, 'l\'original n\'est pas modifié');
  assert.equal(migrateItem(read), read, 'rien à refaire');
});

/** Image blanche de côté 100, avec un rectangle sombre. */
function picture({ left, right, top, bottom }) {
  const pixels = new Uint8ClampedArray(100 * 100 * 4).fill(255);
  for (let y = top; y < bottom; y += 1) for (let x = left; x < right; x += 1) pixels.fill(40, (y * 100 + x) * 4, (y * 100 + x) * 4 + 3);
  return pixels;
}

test('Marges blanches des côtés retirées ; image gardée entière dans le doute', () => {
  assert.equal(contentRatio(picture({ left: 15, right: 85, top: 0, bottom: 100 }), 100, 100), 0.7);
  assert.equal(contentRatio(picture({ left: 10, right: 85, top: 1, bottom: 99 }), 100, 100), 0.8, 'la marge la plus mince décide');
  assert.equal(contentRatio(picture({ left: 30, right: 70, top: 30, bottom: 60 }), 100, 100), 1, 'couverture blanche, ou marges tout autour');
  assert.equal(contentRatio(picture({ left: 0, right: 0, top: 0, bottom: 0 }), 100, 100), 1);
});
