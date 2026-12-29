// S158 : passer d'un volume à l'autre — quand un geste passe, quand il revient, comment la fiche cède au bout de la rangée.

import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= { matchMedia: () => ({ matches: false }) };
globalThis.document ??= { documentElement: {} };
const { passes, yields } = await import('../js/ui/leaf.js');

test('Passer : au tiers de l\'écran sans élan, ou d\'un geste vif et court', () => {
  assert.equal(passes(.4, 0), true);
  assert.equal(passes(.2, 0), false);
  assert.equal(passes(.12, .6), true);
});

test('Passer : renvoyé vivement en arrière, on reste, même loin ; un départ à peine dépassé ne passe pas', () => {
  assert.equal(passes(.6, -.5), false);
  assert.equal(passes(.03, 1), false);
});

test('Au bout de la rangée, la fiche cède de moins en moins, dans le sens du doigt', () => {
  const [a, b, c] = [40, 120, 300].map((dx) => yields(dx, 390));
  assert.ok(a > 0 && a < b && b < c && c < 390 * .16);
  assert.ok((b - a) / 80 > (c - b) / 180);
  assert.equal(yields(-120, 390), -b);
});
