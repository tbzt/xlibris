// S26 : étiquettes épinglées, écoute des disques, volumes de valeur à estimer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toEstimate, valueReason } from '../js/estimation.js';
import { overlayItem, splitItem } from '../js/libraries.js';
import { listenedRecently, markListened, toggleFavorite } from '../js/reading.js';
import { validateItem } from '../js/schema.js';
import { filterItems, pinnedTags } from '../js/search.js';

const disc = (id, extra = {}) => ({ id, type: 'vinyle', possession: 'possede', supports: ['vinyle'], meta: { titre: id }, ...extra });
const book = (id, meta = {}, extra = {}) => ({
  id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, lecture: { statut: null }, ...extra,
});

test('Étiquettes épinglées : textes, sans doublon, six au plus', () => {
  assert.deepEqual(pinnedTags([' Pour samedi ', 'pour samedi', '', 3, 'Noël']), ['Pour samedi', 'Noël']);
  assert.deepEqual(pinnedTags('x'), []);
  assert.equal(pinnedTags(['a', 'b', 'c', 'd', 'e', 'f', 'g']).length, 6);
});

test('Écoute : préféré, dernière écoute, partie personnelle, filtre', () => {
  let item = toggleFavorite(disc('d'));
  assert.deepEqual(item.ecoute, { prefere: true });
  item = markListened(item, '2026-12-10');
  assert.deepEqual(item.ecoute, { prefere: true, derniere: '2026-12-10' });
  assert.deepEqual(validateItem(item), []);
  assert.ok(validateItem({ ...item, ecoute: { derniere: 'hier' } }).includes('écoute invalide'));
  assert.equal(toggleFavorite(toggleFavorite(disc('e'))).ecoute, undefined);
  assert.equal(markListened(book('b'), '2026-12-10').ecoute, undefined); // livres : pas d'écoute
  assert.ok(listenedRecently(item, '2026-12-20'));
  assert.ok(!listenedRecently(item, '2027-02-01'));

  // L'écoute est personnelle : hors de la partie commune, revenue par la superposition.
  const { shared, personal } = splitItem(item);
  assert.equal(shared.ecoute, undefined);
  assert.deepEqual(personal.ecoute, { prefere: true, derniere: '2026-12-10' });
  assert.deepEqual(overlayItem(shared, personal).ecoute, { prefere: true, derniere: '2026-12-10' });
  assert.equal(overlayItem(shared, null).ecoute, undefined);
  assert.deepEqual(overlayItem(shared, { ...personal, ecoute: { prefere: false, derniere: '2026-12-01' } }).ecoute, { derniere: '2026-12-01' });

  assert.deepEqual(filterItems([item, disc('autre')], { ecoute: 'prefere' }).map(({ id }) => id), ['d']);
});

test('Volumes de valeur : prix, rareté, ancienneté ; musique et wishlist exclues', () => {
  assert.equal(valueReason(book('cher', {}, { manuel: { prixPaye: 45 } })), 'payé 45 €');
  assert.equal(valueReason(book('origine', { prixInitial: { montant: 30, devise: 'EUR' } })), 'prix d\'origine 30 €');
  assert.equal(valueReason(book('rare', { edition: 'Tirage limité à 500 ex.' })), 'mention « limité »');
  assert.equal(valueReason(book('tag', {}, { etiquettes: ['valeur'] })), 'mention « valeur »');
  assert.equal(valueReason({ ...book('vieux', { annee: 1984 }), type: 'jdr' }), 'paru en 1984');
  assert.equal(valueReason(book('poche', { annee: 1984 })), null); // un livre ancien n'est pas rare pour autant
  assert.equal(valueReason(book('souhait', {}, { possession: 'wishlist', manuel: { prixPaye: 80 } })), null);
  assert.equal(valueReason(disc('disque', { manuel: { prixPaye: 80 } })), null);
  const estimated = book('estime', {}, { manuel: { prixPaye: 50 }, estimation: { comparables: [{ url: 'https://x', prix: 40, date: '2026-12-01' }] } });
  assert.deepEqual(toEstimate([estimated, book('cher', {}, { manuel: { prixPaye: 45 } }), book('rien')]).map(({ item }) => item.id), ['cher']);
});
