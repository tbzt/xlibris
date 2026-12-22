// S47 : fiche en notice — volumes de la même série ou gamme, cartouche.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { companions, companionsKey, headingOf } from '../js/companions.js';

const book = (id, meta, extra = {}) => ({ id, type: 'bd', possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, ...extra });
const shown = (found) => found?.entries.map(({ item, manquant }) => item?.id ?? manquant);

test('Série : dans l\'ordre des tomes, les manquants à leur place, le hors-série à la fin', () => {
  const items = [book('c', { serie: 'Nord', tome: '4' }), book('hs', { serie: 'Nord', tome: 'HS' }), book('a', { serie: 'nord', tome: '1' }),
    book('w', { serie: 'Nord', tome: '2' }, { possession: 'wishlist' }), book('x', { serie: 'Sud', tome: '1' }), book('r', { serie: 'Nord', tome: '3' }, { type: 'livre' })];
  const found = companions(items, items[0]);
  assert.equal(found.kind, 'serie');
  assert.deepEqual(shown(found), ['a', 'w', 3, 'c', 'hs']);
  assert.deepEqual(found.holdings.manquants, [3]);
});

test('Volume seul : rien, sauf s\'il manque des tomes avant lui', () => {
  const alone = book('a', { serie: 'Nord', tome: '1' });
  assert.equal(companions([alone], alone), null);
  assert.equal(companions([book('b', {})], book('b', {})), null);
  const third = book('t', { serie: 'Nord', tome: '3' });
  assert.deepEqual(shown(companions([third], third)), [1, 2, 't']);
});

test('Trop de manquants : pas de places réservées, le compte reste', () => {
  const late = book('t', { serie: 'Nord', tome: '40' });
  const found = companions([late], late);
  assert.deepEqual(shown(found), ['t']);
  assert.equal(found.holdings.manquants.length, 39);
});

test('Gamme : aucun manque annoncé ; la série passe avant', () => {
  const rpg = (id, meta) => book(id, { gamme: 'Lanternes', ...meta }, { type: 'jdr' });
  const items = [rpg('base', { titre: 'Lanternes', annee: 2020 }), rpg('ecran', { titre: 'Écran', annee: 2021 }), book('z', {})];
  const found = companions(items, items[1]);
  assert.equal(found.kind, 'gamme');
  assert.deepEqual(shown(found), ['base', 'ecran']);
  assert.equal(found.holdings, null);
  const campaign = [...items, rpg('c1', { serie: 'Campagne', tome: '1' }), rpg('c2', { serie: 'Campagne', tome: '2' })];
  assert.deepEqual(shown(companions(campaign, campaign[3])), ['c1', 'c2']);
});

test('Clé : change avec ce qui se voit, pas avec le reste', () => {
  const a = book('a', { serie: 'Nord', tome: '1' });
  const b = book('b', { serie: 'Nord', tome: '2' });
  const before = companionsKey([a, b], a);
  assert.equal(companionsKey([a, { ...b, lecture: { statut: 'lu' } }], a), before);
  assert.notEqual(companionsKey([a, { ...b, possession: 'wishlist' }], a), before);
});

test('Cartouche : le surtitre ne répète pas le titre', () => {
  assert.deepEqual(headingOf(book('i', { titre: 'Les Bas-Quais', serie: 'Lanternes', tome: '2' })), { surtitre: 'Lanternes · tome 2', titre: 'Les Bas-Quais', sousTitre: '' });
  assert.equal(headingOf(book('i', { titre: 'Cartographe', serie: 'cartographe', tome: '1' })).surtitre, 'tome 1');
  assert.equal(headingOf(book('i', { titre: 'Lanternes', gamme: 'Lanternes', sousTitre: 'Livre de base' }), 'Jeu de rôle').surtitre, 'Jeu de rôle');
});
