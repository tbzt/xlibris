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

test('Gamme : regroupée par édition, sans édition à la fin ; série : le tome d\'abord', async () => {
  const { compareItems } = await import('../js/spine.js');
  const { filterItems, knownEditions } = await import('../js/search.js');
  const jdr = (titre, edition, annee) => ({ id: titre, type: 'jdr', possession: 'possede', supports: ['papier'], meta: { titre, gamme: 'Shadowrun', edition, annee } });
  const items = [jdr('Anarchy 2.0', 'Anarchy 2', 2023), jdr('Livre de base 6', '6e édition', 2019), jdr('Anarchy', 'Anarchy', 2016),
    jdr('Écran 6', '6e édition', 2020), jdr('Core Rules', undefined, 2019)];
  assert.deepEqual([...items].sort(compareItems).map(({ meta }) => meta.titre),
    ['Livre de base 6', 'Écran 6', 'Anarchy', 'Anarchy 2.0', 'Core Rules']);
  const bd = (tome, edition) => ({ type: 'bd', meta: { titre: `T${tome}`, serie: 'Série', tome: String(tome), edition } });
  assert.deepEqual([bd(3), bd(2, 'Collector'), bd(1)].sort(compareItems).map(({ meta }) => meta.tome), ['1', '2', '3']);
  assert.deepEqual(knownEditions(items), ['6e édition', 'Anarchy', 'Anarchy 2']);
  assert.deepEqual(filterItems(items, { edition: '6E EDITION' }).map(({ meta }) => meta.titre), ['Livre de base 6', 'Écran 6']);
});
