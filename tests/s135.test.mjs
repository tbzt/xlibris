// La réserve et l'accrochage du Cabinet (S135).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reserveOf } from '../js/reserve.js';
import { heroOf, hungOf } from '../js/style.js';
import { essai } from './outils/collection.mjs';

const { items } = essai();
const groups = (list) => [['livres', 'Livres', 'livre'], ['bd', 'Bandes dessinées', 'bd'], ['jdr', 'Jeux de rôle', 'jdr']].map(([salle, rayon, type]) => ({ salle, rayon, items: list.filter((item) => item.type === type) }));

test('Réserve : tous les volumes, dans l\'ordre du mur, un trait chacun', () => {
  const { volumes, salles, traits } = reserveOf(groups(items));
  const count = (type) => items.filter((item) => item.type === type).length;
  assert.deepEqual(salles.map(({ salle, debut, nombre }) => [salle, debut, nombre]), [['livres', 0, count('livre')], ['bd', count('livre'), count('bd')], ['jdr', count('livre') + count('bd'), count('jdr')]]);
  assert.equal(traits.reduce((sum, { d }) => sum + d.split('M').length - 1, 0), volumes.length);
});
test('Réserve : trois mille volumes tiennent en quelques centaines de traits, sans sortir du cadre', () => {
  const { volumes, traits } = reserveOf(groups(essai(80).items));
  assert.ok(volumes.length > 2500);
  assert.ok(traits.reduce((sum, { d }) => sum + d.split('M').length - 1, 0) < 700);
  for (const { d } of traits) for (const [, x] of d.matchAll(/H([\d.]+)/g)) assert.ok(Number(x) <= volumes.length + .01);
});
test('Accrochage : la première est celle d\'avant, une seule par série, jamais sans couverture ni souhaitée', () => {
  const comics = items.filter(({ type }) => type === 'bd');
  const hung = hungOf(comics, 4);
  assert.equal(hung[0], heroOf(comics));
  assert.equal(new Set(hung.map(({ id, meta }) => meta.serie ?? id)).size, hung.length);
  assert.ok(hung.every(({ meta, possession }) => meta.couvertureUrl && possession !== 'wishlist'));
});
