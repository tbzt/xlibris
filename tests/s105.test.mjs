// S105 : Dévoiler — un volume ajouté seul au Scanner se dévoile ; un lot garde la bande d'étagère ; rien hors de l'étagère.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sceneFor } from '../js/finds.js';

const vol = (id, possession, more = {}) => ({ id, type: 'livre', possession, meta: { titre: id }, sources: [], ...more });

test('Seul et sur l\'étagère : dévoiler ; en lot ou depuis la file : ranger', () => {
  assert.equal(sceneFor([vol('a', 'possede')], { single: true }), 'devoiler');
  assert.equal(sceneFor([vol('a', 'emprunte', { emprunt: { lieu: 'Médiathèque' } })], { single: true }), 'devoiler');
  assert.equal(sceneFor([vol('a', 'possede')]), 'ranger', 'la file : la bande d\'étagère, comme en S89');
  assert.equal(sceneFor([vol('a', 'possede'), vol('b', 'possede')], { single: true }), 'ranger');
});

test('Rien pour la wishlist, les attendus ni un emprunt déjà rendu', () => {
  assert.equal(sceneFor([vol('a', 'wishlist')], { single: true }), null);
  assert.equal(sceneFor([vol('a', 'attendu')], { single: true }), null);
  assert.equal(sceneFor([vol('a', 'emprunte', { emprunt: { lieu: 'Médiathèque', rendu: '2026-12-24' } })], { single: true }), null);
});
