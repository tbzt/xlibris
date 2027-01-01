// S196 : champs montrés d'abord, voisins d'une longue suite, ambiance qui suit l'appareil.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nearest } from '../js/companions.js';
import { MEDIA_FIELDS, comesFirst, fieldFits } from '../js/media.js';
import { AMBIANCES, themeOf } from '../js/style.js';

const range = (count) => Array.from({ length: count }, (_, at) => ({ item: { id: `v${at}` } }));
const ids = (entries) => entries.map(({ item, manquant }) => item?.id ?? manquant);

test('une longue gamme : trois voisins de chaque côté, sept en tout même près d\'un bout', () => {
  assert.deepEqual(ids(nearest(range(72), 'v40')), ['v37', 'v38', 'v39', 'v40', 'v41', 'v42', 'v43']);
  assert.deepEqual(ids(nearest(range(72), 'v0')), ['v0', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6']);
  assert.deepEqual(ids(nearest(range(72), 'v71')), ['v65', 'v66', 'v67', 'v68', 'v69', 'v70', 'v71']);
});

test('une suite courte reste entière, une place manquante compte', () => {
  assert.equal(nearest(range(8), 'v3').length, 8);
  const holes = [...range(5), { manquant: 6 }, { manquant: 7 }, { item: { id: 'v8' } }, { item: { id: 'v9' } }];
  assert.deepEqual(ids(nearest(holes, 'v8')), ['v2', 'v3', 'v4', 6, 7, 'v8', 'v9']);
});

test('« Modifier » : chaque catégorie montre le titre et l\'éditeur, jamais un champ qui ne la concerne pas', () => {
  for (const type of ['livre', 'bd', 'jdr', 'jeu', 'album', 'film', 'magazine']) {
    assert.ok(comesFirst('titre', type) && comesFirst('editeur', type), type);
    for (const name of MEDIA_FIELDS) if (comesFirst(name, type)) assert.ok(fieldFits(name, type), `${type} ${name}`);
  }
  assert.deepEqual(['gamme', 'typeOuvrage', 'serie', 'langue'].map((name) => comesFirst(name, 'jdr')), [true, true, false, false]);
  assert.ok(comesFirst('serie', 'bd') && !comesFirst('auteurs', 'magazine'));
});

test('suivre l\'appareil : l\'ambiance choisie reste si elle convient', () => {
  const settings = { style: 'classique', theme: 'acajou', clarte: 'choisie' };
  assert.equal(themeOf(settings, false), 'acajou');
  const follows = { ...settings, clarte: 'appareil' };
  assert.deepEqual([themeOf(follows, true), themeOf(follows, false)], ['acajou', 'velin']);
  const cabinet = { style: 'cabinet', cabinetAmbiance: 'cabinet-clair', clarte: 'appareil' };
  assert.deepEqual([themeOf(cabinet, true), themeOf(cabinet, false)], ['cabinet-nuit', 'cabinet-clair']);
  for (const { labels, sombres } of Object.values(AMBIANCES)) for (const theme of sombres) assert.ok(theme in labels);
});
