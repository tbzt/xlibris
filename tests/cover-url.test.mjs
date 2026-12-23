// Couvertures de Philibert (1.58.1) : grande image, marges blanches.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrateItem } from '../js/catalog.js';
import { bestCover, boxRatio, contentBox } from '../js/cover-url.js';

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

const near = (box, expected) => {
  for (const [side, value] of Object.entries(expected)) assert.ok(Math.abs(box[side] - value) <= 0.011, `${side} : ${box[side]} au lieu de ${value}`);
};

test('Couverture nette : le blanc est retiré des quatre côtés, même mince ou inégal', () => {
  near(contentBox(picture({ left: 15, right: 85, top: 0, bottom: 100 }), 100, 100), { left: 0.17, right: 0.17, top: 0, bottom: 0 });
  near(contentBox(picture({ left: 10, right: 80, top: 1, bottom: 98 }), 100, 100), { left: 0.12, right: 0.22, top: 0.03, bottom: 0.04 });
  near(contentBox(picture({ left: 20, right: 80, top: 20, bottom: 80 }), 100, 100), { left: 0.22, right: 0.22, top: 0.22, bottom: 0.22 });
  assert.equal(contentBox(picture({ left: 0, right: 100, top: 0, bottom: 100 }), 100, 100), null, 'rien à retirer');
});

test('Bord flou : un peu d\'air ; dessin trop petit ou image blanche : gardée entière', () => {
  const pixels = picture({ left: 48, right: 52, top: 10, bottom: 90 }); // croix : ses bords sont presque vides
  for (let y = 48; y < 52; y += 1) for (let x = 10; x < 90; x += 1) pixels.fill(40, (y * 100 + x) * 4, (y * 100 + x) * 4 + 3);
  near(contentBox(pixels, 100, 100), { left: 0.08, right: 0.08, top: 0.08, bottom: 0.08 });
  assert.equal(contentBox(picture({ left: 45, right: 55, top: 45, bottom: 55 }), 100, 100), null);
  assert.equal(contentBox(picture({ left: 0, right: 0, top: 0, bottom: 0 }), 100, 100), null);
});

test('Proportions de ce qui reste', () => {
  assert.equal(boxRatio(null, 100, 100), 1);
  assert.ok(Math.abs(boxRatio({ left: 0.15, right: 0.15, top: 0, bottom: 0 }, 100, 100) - 0.7) < 1e-9);
});
