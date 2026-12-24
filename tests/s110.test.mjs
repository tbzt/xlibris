// S110 : trancher — le geste, et le refus durable d'un genre proposé.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanRefusals, isRefused, mergeRefusals, refuseGenre, swipeOutcome } from '../js/upkeep.js';

test('Le geste : un tiers de la largeur, ou un geste vif dans le même sens', () => {
  assert.equal(swipeOutcome(130, 360), 'garder');
  assert.equal(swipeOutcome(-130, 360), 'ecarter');
  assert.equal(swipeOutcome(100, 360), null, 'trop court : la carte revient');
  assert.equal(swipeOutcome(40, 360, 0.8), 'garder', 'geste vif');
  assert.equal(swipeOutcome(40, 360, -0.8), null, 'revenu en arrière : rien');
  assert.equal(swipeOutcome(10, 360, 2), null, 'un tressaillement ne tranche pas');
});

test('Refus : propre au volume et au genre, sans casse ni accents', () => {
  const refusals = refuseGenre(null, 'a', 'Policier');
  assert.equal(isRefused(refusals, 'a', 'policier'), true);
  assert.equal(isRefused(refusals, 'a', 'Roman'), false, 'un autre genre déduit sera proposé');
  assert.equal(isRefused(refusals, 'b', 'Policier'), false);
  assert.deepEqual(refuseGenre(refusals, 'a', 'POLICIER'), refusals, 'pas de doublon');
});

test('Refus lus et réunis : formes inconnues écartées, rien ne se perd', () => {
  assert.deepEqual(cleanRefusals({ refus: { a: ['Roman', 3, ''], b: 'x', '': ['y'] } }), { refus: { a: ['roman'] } });
  assert.deepEqual(mergeRefusals({ refus: { a: ['roman'] } }, { refus: { a: ['poesie'], c: ['essai'] } }), { refus: { a: ['roman', 'poesie'], c: ['essai'] } });
});
