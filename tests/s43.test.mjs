// S43 : élision et majuscule (revue design n° 5, D33) ; ajouts du Bilan détaillés (D32).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capitalize, ofName } from '../js/words.js';
import { yearStats } from '../js/reading.js';

test('« de » ou « d\' » devant un nom', () => {
  assert.equal(ofName('Artiste fictif'), 'd\'Artiste fictif');
  assert.equal(ofName('Hergé'), 'd\'Hergé');
  assert.equal(ofName('Émile Zola'), 'd\'Émile Zola');
  assert.equal(ofName('Moebius'), 'de Moebius');
});

test('Majuscule initiale', () => {
  assert.equal(capitalize('emprunté, rendu'), 'Emprunté, rendu');
  assert.equal(capitalize(''), '');
});

test('Bilan : part des ajouts en wishlist et empruntés', () => {
  const item = (possession, ajout) => ({ id: `${possession}${ajout}`, type: 'livre', possession, meta: { titre: 'x' }, supports: ['papier'], dates: { ajout } });
  const stats = yearStats([item('possede', '2026-02-01'), item('wishlist', '2026-03-01'), item('emprunte', '2026-04-01'), item('wishlist', '2025-03-01')], 2026);
  assert.equal(stats.ajoutes, 3);
  assert.equal(stats.ajoutesWishlist, 1);
  assert.equal(stats.ajoutesEmprunts, 1);
});
