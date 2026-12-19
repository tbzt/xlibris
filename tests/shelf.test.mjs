import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dominantColor, toLeather } from '../js/cover-color.js';
import { filterItems } from '../js/search.js';
import { compareItems, createColorLookup, spineSize, spineTitle } from '../js/spine.js';

const make = (id, meta, rest = {}) => ({
  id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, ...rest,
});

test('largeur proportionnelle aux pages et bornée', () => {
  assert.equal(spineSize(make('a', { pages: 10 })).width, 18);
  assert.equal(spineSize(make('a', { pages: 300 })).width, 32);
  assert.equal(spineSize(make('a', { pages: 5000 })).width, 64);
  assert.ok(spineSize(make('a', {}, { type: 'cd' })).height < spineSize(make('a', {})).height);
});

test('titre du dos : sous-titre dans une gamme homonyme', () => {
  assert.equal(spineTitle(make('a', { titre: 'G', gamme: 'G', sousTitre: 'Bestiaire' })), 'Bestiaire');
  assert.equal(spineTitle(make('a', { titre: 'T', gamme: 'G', sousTitre: 'Supplément' })), 'T');
});

test('une série partage sa couleur', () => {
  const items = [make('a', { serie: 'S' }), make('b', { serie: 'S' }, { dos: { couleur: '#112233' } })];
  const colorOf = createColorLookup(items);
  assert.equal(colorOf(items[0]), '#112233');
  assert.match(createColorLookup([])(items[0]), /^var\(--leather-[0-6]\)$/);
});

test('tomes triés numériquement', () => {
  const tomes = ['10', '2', '1'].map((tome) => make(tome, { serie: 'S', tome }));
  assert.deepEqual(tomes.sort(compareItems).map((i) => i.id), ['1', '2', '10']);
});

test('recherche sans accents ni apostrophes, mots combinés, filtres', () => {
  const items = [
    make('a', { titre: 'Les rives d’ambre', auteurs: ['Élise Test'] }, { lecture: { statut: 'lu' } }),
    make('b', { titre: 'Autre' }, { possession: 'wishlist' }),
  ];
  const ids = (criteria) => filterItems(items, criteria).map((i) => i.id);
  assert.deepEqual(ids({ query: "d'AMBRE elise" }), ['a']);
  assert.deepEqual(ids({ query: 'ambre autre' }), []);
  assert.deepEqual(ids({ possession: 'wishlist' }), ['b']);
  assert.deepEqual(ids({ possession: '', statut: 'lu' }), ['a']);
  assert.deepEqual(ids({}), ['a', 'b']);
});

test('teinte cuir : vive dominante, lisible sous le titre crème', () => {
  const pixels = [...Array(60).fill([250, 250, 250, 255]), ...Array(40).fill([200, 20, 20, 255])].flat();
  const [r, g, b] = dominantColor(new Uint8ClampedArray(pixels));
  assert.ok(r > 190 && g < 30 && b < 30);

  const luminance = (hex) => [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const cream = luminance('#F3E9D2');
  for (const color of [[255, 255, 0], [0, 255, 0], [255, 255, 255], [0, 0, 0], [90, 140, 200]]) {
    assert.ok((cream + 0.05) / (luminance(toLeather(color)) + 0.05) >= 4.5, String(color));
  }
  assert.equal(toLeather([128, 128, 128]), '#454545');
});
