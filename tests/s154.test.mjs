// S154 : dos du Rayonnage, dessin par maison d'édition et hauteur réelle.
import assert from 'node:assert/strict';
import test from 'node:test';
import { houseKey, spineLook } from '../js/house.js';
import { spineHeight } from '../js/spine.js';

const item = (type, meta = {}, more = {}) => ({ id: 'x', type, meta: { titre: 'T', ...meta }, ...more });

test('Dos : une même maison, quelle que soit la façon de l\'écrire, donne le même dessin', () => {
  assert.equal(houseKey('Éditions Gallimard'), 'gallimard');
  assert.equal(houseKey('Gallimard (Paris)'), 'gallimard');
  assert.equal(houseKey('Les Éditions de Minuit'), 'de minuit');
  assert.deepEqual(spineLook(item('livre', { editeur: 'Éditions Gallimard' })), spineLook(item('bd', { editeur: 'gallimard' })));
});

test('Dos : sans éditeur, un dos nu ; plusieurs maisons, plusieurs dessins', () => {
  assert.equal(spineLook(item('livre')).look, 'nu');
  assert.equal(spineLook(item('livre', { editeur: 'Éditions' })).look, 'nu');
  const looks = new Set(['Seuil', 'Denoël', 'Delcourt', 'Casterman', 'Pika', 'Glénat', 'La Volte', 'Hachette', 'Bragelonne', 'Actes Sud', 'Dargaud', 'Minuit'].map((editeur) => { const { look, sans } = spineLook(item('livre', { editeur })); return look + sans; }));
  assert.ok(looks.size >= 5, [...looks].join(' '));
});

test('Dos : la hauteur suit celle du volume, sinon celle de son format', () => {
  assert.ok(spineHeight(item('livre', { hauteur: 24 })) > spineHeight(item('livre', { hauteur: 18 })));
  assert.equal(spineHeight(item('livre')), spineHeight(item('livre', { hauteur: 19 })));
  assert.equal(spineHeight(item('livre', { hauteur: 190 })), spineHeight(item('livre')), 'une hauteur en millimètres est écartée');
  assert.ok(spineHeight(item('bd')) > spineHeight(item('manga')));
  assert.equal(spineHeight(item('livre', { hauteur: 24 }, { dos: { hauteur: 150 } })), 150);
});
