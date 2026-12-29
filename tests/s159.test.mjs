// S159 : en main — prêter plusieurs volumes d'un geste, à qui l'on prête d'habitude, l'ordre d'un florilège.

import test from 'node:test';
import assert from 'node:assert/strict';
import { addToAnthology, newAnthology } from '../js/anthology.js';
import { applyBulk } from '../js/bulk.js';
import { canLend, currentLoan, knownBorrowers } from '../js/item-edit.js';

const D = '2026-12-29';
const book = (id, extra = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: id }, sources: [], ...extra });

test('Prêter ensemble : le même prêt pour tous ; ce qui ne se prête pas reste tel quel', () => {
  const away = book('b', { prets: [{ a: 'Maud', depuis: '2026-11-02', rendu: null }] });
  const { changed, unchanged } = applyBulk([book('a'), away, book('c', { supports: ['pdf'] }), book('d', { possession: 'wishlist' }), book('e')], 'lend', { a: 'Ambre', member: { uid: 'u1' } }, D);
  assert.deepEqual(changed.map(({ after }) => after.id), ['a', 'e']);
  assert.equal(unchanged, 3);
  assert.deepEqual(currentLoan(changed[0].after), { a: 'Ambre', depuis: D, rendu: null, uid: 'u1' });
  assert.equal(changed[0].before.prets, undefined);
});

test('Se prête : possédé, chez soi, et pas seulement numérique', () => {
  assert.equal(canLend(book('a')), true);
  assert.equal(canLend(book('a', { supports: ['pdf', 'papier'] })), true);
  assert.equal(canLend(book('a', { supports: ['pdf'] })), false);
  assert.equal(canLend(book('a', { possession: 'emprunte' })), false);
  assert.equal(canLend(book('a', { prets: [{ a: 'Maud', depuis: D, rendu: D }] })), true);
});

test('À qui l\'on prête : chacun une fois, le dernier emprunteur d\'abord', () => {
  const items = [book('a', { prets: [{ a: 'Maud', depuis: '2025-01-01', rendu: '2025-02-01' }, { a: 'Ambre', depuis: '2026-03-01', rendu: null }] }), book('b', { prets: [{ a: 'Maud', depuis: '2026-05-01', rendu: null }] }), book('c')];
  assert.deepEqual(knownBorrowers(items), ['Maud', 'Ambre']);
});

test('Un florilège garde l\'ordre dans lequel on a pris les volumes', () => {
  const made = newAnthology('moi', 'Villes', ['c', 'a', 'b'], D);
  assert.deepEqual(addToAnthology(made, ['e', 'a', 'd'], D).volumes, ['c', 'a', 'b', 'e', 'd']);
});
