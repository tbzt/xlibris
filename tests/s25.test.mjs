// S25 : wishlist enrichie (envie, prix visé, lien), colonne « Envie » de la liste.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listColumns, sortForList } from '../js/arrangement.js';
import { markBought } from '../js/reading.js';
import { validateItem } from '../js/schema.js';
import { compareWish, siteOf, wishErrors, wishSummary, withWish } from '../js/wish.js';

const wish = (id, souhait) => ({
  id, type: 'livre', possession: 'wishlist', supports: ['papier'], meta: { titre: id }, lecture: { statut: null }, ...(souhait && { souhait }),
});

test('Souhait : envie, prix visé, lien ; valeurs vides retirées ; erreurs lisibles', () => {
  let item = withWish(wish('a'), { envie: '1' });
  assert.deepEqual(item.souhait, { envie: 1 });
  item = withWish(item, { prixVise: '24,90 €', lien: ' https://www.philibertnet.com/fr/x ' });
  assert.deepEqual(item.souhait, { envie: 1, prixVise: 24.9, lien: 'https://www.philibertnet.com/fr/x' });
  assert.deepEqual(validateItem(item), []);
  assert.equal(siteOf(item.souhait.lien), 'philibertnet.com');
  assert.equal(wishSummary(item.souhait), 'Très envie · 24,9 €');
  const cleared = withWish(item, { envie: null, prixVise: '', lien: '' });
  assert.equal(cleared.souhait, undefined);
  assert.throws(() => withWish(item, { prixVise: 'cher' }), /prix visé/i);
  assert.throws(() => withWish(item, { lien: 'javascript:alert(1)' }), /http/);
  assert.throws(() => withWish(item, { envie: 7 }), /envie/i);
  assert.deepEqual(wishErrors({ envie: 4 }), ['envie inconnue']);
  assert.ok(validateItem({ ...item, souhait: { lien: 'ftp://x' } }).length);
});

test('Achat : le souhait disparaît, l\'achat garde sa date et son prix', () => {
  const bought = markBought(withWish(wish('a'), { envie: 1, prixVise: '20' }), '2026-12-20', 18);
  assert.equal(bought.possession, 'possede');
  assert.equal(bought.souhait, undefined);
  assert.deepEqual(bought.manuel, { dateAchat: '2026-12-20', prixPaye: 18 });
});

test('Liste : « Envie » remplace « Lecture » pour une wishlist seule ; tri par envie puis prix', () => {
  const items = [wish('sans'), wish('un-jour', { envie: 3 }), wish('cher', { envie: 1, prixVise: 60 }), wish('abordable', { envie: 1, prixVise: 15 }), wish('envie', { envie: 2 })];
  assert.ok(listColumns(items).includes('envie') && !listColumns(items).includes('statut'));
  const mixed = [...items, { ...wish('possede'), possession: 'possede' }];
  assert.ok(!listColumns(mixed).includes('envie') && listColumns(mixed).includes('statut'));
  assert.ok(!listColumns([]).includes('envie'));
  assert.deepEqual(sortForList(items, 'envie').map(({ id }) => id), ['abordable', 'cher', 'envie', 'un-jour', 'sans']);
  assert.deepEqual(sortForList(items, 'envie', true).map(({ id }) => id), ['un-jour', 'envie', 'cher', 'abordable', 'sans']);
  assert.ok(compareWish(wish('x', { envie: 1 }), wish('y')) < 0);
});
