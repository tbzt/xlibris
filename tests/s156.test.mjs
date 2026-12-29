// S156 : au Classique, la ligne devient la page (read.js) et la loupe du Catalogue (loupe.js).
import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.window ??= { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} };
globalThis.matchMedia ??= window.matchMedia;
globalThis.document ??= { documentElement: {}, addEventListener() {} };
const { pairWords } = await import('../js/ui/read.js');
const { findTyped, lensAt, lensScale } = await import('../js/ui/loupe.js');
const { leavesOf } = await import('../js/notice.js');

const words = (text) => text.split(' ').map((one) => ({ text: one }));
const starts = (line, page) => pairWords(words(line), words(page)).map(({ start }) => start?.text ?? null);

test('Lire : chaque mot du titre part du même mot de la ligne, dans l\'ordre', () => {
  assert.deepEqual(starts('Le guide du voyageur', 'Le guide du voyageur'), ['Le', 'guide', 'du', 'voyageur']);
  assert.deepEqual(starts('La mort et la vie', 'La Mort, et la vie'), ['La', 'mort', 'et', 'la', 'vie']);
  assert.deepEqual(starts('Arzach', 'Arzach et autres'), ['Arzach', null, null], 'un mot absent de la ligne paraît à sa place');
});

test('Loupe : taper les premières lettres mène au nom, sinon au titre, sans tenir compte des accents', () => {
  const entries = [{ nom: 'Adams', titre: 'Moebius Labyrinthe' }, { nom: 'Mœbius', titre: 'Arzach' }, { nom: 'Élie', titre: 'Zut' }];
  assert.equal(findTyped(entries, 'eli'), 2);
  assert.equal(findTyped(entries, 'moeb'), 1, 'le nom passe avant le titre, œ vaut oe');
  assert.equal(findTyped(entries, 'zu'), 2);
  assert.equal(findTyped(entries, 'q'), -1);
});

test('Loupe : la ligne visée est la plus grande, les autres diminuent régulièrement', () => {
  assert.equal(lensScale(0), 1);
  for (let n = 0; n < 7; n += 1) assert.ok(lensScale(n) > lensScale(n + 1));
  assert.equal(lensScale(3), lensScale(-3));
});

test('Catalogue : chaque notice garde son nom de rangement, même quand il n\'est pas répété', () => {
  const item = (id, titre) => ({ id, type: 'livre', possession: 'possede', meta: { titre, auteurs: ['Ursula K. Le Guin'] } });
  const [leaf] = leavesOf([item('a', 'Les Dépossédés'), item('b', 'Terremer')]);
  assert.equal(leaf.notices[1].tete, null);
  assert.equal(leaf.notices[1].nom, leaf.notices[0].nom);
  assert.ok(leaf.notices[0].nom);
});

test('Loupe : sous la souris, une ligne grossit sur place, l\'ordre est gardé et presque rien ne bouge au loin', () => {
  assert.equal(lensAt(0).at, 0);
  assert.ok(lensAt(0).scale > 1.2);
  assert.ok(Math.abs(lensAt(700).at - 700) < 4 && Math.abs(lensAt(700).scale - 1) < .01);
  for (let d = 0; d < 700; d += 10) assert.ok(lensAt(d).scale > .95, 'aucune ligne ne devient illisible');
  let before = -Infinity;
  for (let d = -260; d <= 260; d += 5) { assert.ok(lensAt(d).at > before); before = lensAt(d).at; }
  assert.deepEqual(lensAt(120, 0), { at: 120, scale: 1 });
});
