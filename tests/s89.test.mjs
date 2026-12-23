// S89 : Ranger — place d'un volume qui arrive et trouvailles (docs/proposition-ressenti.md § 3 A).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findFor, isOnShelf, neighboursOf, placeText, shelving } from '../js/finds.js';

const item = (id, meta = {}, more = {}) => ({
  id, type: 'bd', possession: 'possede', supports: ['papier'], meta: { titre: id, auteurs: [], ...meta }, lecture: { statut: null }, sources: [], ...more,
});
const tome = (n, more = {}) => item(`t${n}`, { serie: 'Les Cités', tome: String(n), titre: `Cités ${n}` }, more);
const deduced = (field) => ({ sources: [{ nom: 'deduit', date: '2026-12-23', champs: [field], deduit: true }] });

test('Série qui se rejoint : le tome comble un trou, les tomes qui se suivent sont nommés', () => {
  const others = [tome(1), tome(2), tome(4), tome(5)];
  assert.deepEqual(findFor(tome(3), others), { texte: 'Les tomes 1 à 5 de « Les Cités » se suivent désormais.', champs: ['serie', 'tome'] });
  assert.equal(findFor(tome(6), others)?.champs?.[0] === 'serie', false, 'un tome qui prolonge la suite ne comble aucun trou');
  assert.equal(findFor(tome(3), [tome(2), tome(4, { possession: 'wishlist' })])?.champs?.[0] === 'serie', false, 'le souhait n\'est pas sur l\'étagère');
});

test('Plus ancien de la catégorie, parmi au moins trois autres années', () => {
  const others = [item('a', { annee: 1990 }), item('b', { annee: 2001 }), item('c', { annee: 2010 })];
  assert.deepEqual(findFor(item('n', { annee: 1972 }), others), { texte: 'Paru en 1972 : rien n\'est plus ancien parmi vos bandes dessinées.', champs: ['annee'] });
  assert.equal(findFor(item('n', { annee: 1972 }), others.slice(0, 2)), null, 'deux autres années ne suffisent pas');
  assert.equal(findFor(item('n', { annee: 1972 }), [...others, item('d', { annee: 1972 }, { type: 'livre' })])?.texte.startsWith('Paru en 1972 :'), true, 'un livre n\'est pas du même rayon');
});

test('Auteur déjà présent, hors de la même série', () => {
  const others = [item('Le Rivage', { auteurs: ['Ana Ruiz'] }), tome(1, { meta: { serie: 'Les Cités', tome: '1', titre: 'Cités 1', auteurs: ['Bo Lind'] } })];
  assert.deepEqual(findFor(item('n', { auteurs: ['ana ruiz'] }), others), { texte: 'ana ruiz est déjà sur vos étagères, avec « Le Rivage ».', champs: ['auteurs'] });
  assert.equal(findFor(item('n', { serie: 'Les Cités', tome: '7', auteurs: ['Bo Lind'] }), others), null, 'même série : rien à dire');
});

test('Même année qu\'un seul autre volume ; plusieurs, silence', () => {
  assert.deepEqual(findFor(item('n', { annee: 1985 }), [item('Ailleurs', { annee: 1985 })]), { texte: 'Paru en 1985, la même année que « Ailleurs ».', champs: ['annee'] });
  assert.equal(findFor(item('n', { annee: 1985 }), [item('a', { annee: 1985 }), item('b', { annee: 1985 })]), null);
});

test('Aucune trouvaille : silence ; champ absent ou déduit, la règle tombe', () => {
  assert.equal(findFor(item('n'), [item('a', { annee: 2000 })]), null);
  assert.equal(findFor(item('n', { annee: 1985 }, deduced('annee')), [item('a', { annee: 1985 })]), null, 'année déduite');
  assert.equal(findFor(item('n', { annee: 1985 }), [item('a', { annee: 1985 }, deduced('annee'))]), null, 'année déduite chez l\'autre');
  assert.equal(findFor(tome(3, deduced('tome')), [tome(2), tome(4)]), null, 'tome déduit');
});

test('Étagère : possédés et emprunts encore chez soi ; ni souhait, ni attendu, ni emprunt rendu', () => {
  assert.equal(isOnShelf(item('a')), true);
  assert.equal(isOnShelf(item('a', {}, { possession: 'emprunte', emprunt: { lieu: 'Médiathèque', rendu: null } })), true);
  assert.equal(isOnShelf(item('a', {}, { possession: 'emprunte', emprunt: { lieu: 'Médiathèque', rendu: '2026-12-01' } })), false);
  assert.equal(isOnShelf(item('a', {}, { possession: 'wishlist' })), false);
  assert.equal(isOnShelf(item('a', {}, { possession: 'attendu' })), false);
  assert.equal(shelving([item('w', {}, { possession: 'wishlist' })], [], 'type'), null, 'pas de scène pour la wishlist');
});

test('Voisins dans le rangement choisi, et phrase de la place', () => {
  const shelf = [tome(1), tome(2), tome(4), tome(5)];
  const place = neighboursOf(tome(3), [...shelf, tome(3)], 'type');
  assert.deepEqual([place.before.map(({ id }) => id), place.after.map(({ id }) => id)], [['t1', 't2'], ['t4', 't5']]);
  assert.equal(placeText(place), 'Rangé entre « Cités 2 » et « Cités 4 ».');
  assert.equal(placeText(neighboursOf(tome(6), [...shelf, tome(6)], 'type')), 'Rangé à côté de « Cités 5 ».');
  assert.equal(placeText(neighboursOf(tome(1), [tome(1)], 'type')), 'Premier volume de l\'étagère « Bandes dessinées ».');
  // Par univers : les voisins sont ceux de l'univers, pas de la catégorie.
  const space = (id) => item(id, {}, { univers: { valeur: 'Espace' } });
  const byUniverse = neighboursOf(space('m'), [space('a'), item('b'), space('z'), space('m')], 'univers');
  assert.equal(placeText(byUniverse), 'Rangé entre « a » et « z ».');
});

test('Un lot de vingt volumes : une seule scène, une trouvaille au plus', () => {
  const lot = Array.from({ length: 20 }, (_, i) => tome(i + 1));
  const result = shelving(lot, lot, 'type');
  assert.equal(result.item.id, 't1', 'la scène montre le premier volume posé');
  assert.equal(result.find.texte, 'Les tomes 1 à 20 de « Les Cités » se suivent désormais.');
});

test('Rien n\'est enregistré : les volumes sortent identiques', () => {
  const lot = [tome(2), tome(3)];
  const shelf = [tome(1), tome(4), ...lot];
  const before = JSON.stringify(shelf);
  shelving(lot, shelf, 'type');
  assert.equal(JSON.stringify(shelf), before);
});

test('5 000 volumes : place et trouvaille calculées vite', () => {
  const many = Array.from({ length: 5000 }, (_, i) => item(`v${i}`, { titre: `Titre ${i}`, annee: 1950 + (i % 70), auteurs: [`Auteur ${i % 400}`], serie: i % 3 ? `Série ${i % 200}` : '', tome: String(i % 25 + 1) }));
  const added = item('nouveau', { titre: 'Nouveau', annee: 1960, auteurs: ['Auteur 7'] });
  const started = performance.now();
  shelving([added], [...many, added], 'type');
  assert.ok(performance.now() - started < 300, `${Math.round(performance.now() - started)} ms`);
});
