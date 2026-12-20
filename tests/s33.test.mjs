// S33 : retours de la revue UX n° 2 (docs/revue-ux-2.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { borrow, readOnSite } from '../js/borrow.js';
import { filterItems } from '../js/search.js';
import { describeItem, spineArtist } from '../js/spine.js';
import { KEY_SERVICES } from '../js/keys.js';
import { arrangeItems } from '../js/arrangement.js';

const TODAY = '2026-12-20';
const item = (id, type = 'livre', extra = {}, meta = {}) => ({ id, type, possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, lecture: { statut: null }, ...extra });

test('R1 : « Chez moi » montre les possédés et les emprunts pas encore rendus', () => {
  const items = [
    item('mine'), item('wish', 'livre', { possession: 'wishlist' }),
    borrow(item('home'), {}, TODAY), readOnSite(item('back'), {}, TODAY),
  ];
  assert.deepEqual(filterItems(items, { possession: 'chez_moi' }).map(({ id }) => id), ['mine', 'home']);
  assert.deepEqual(filterItems(items, { possession: 'emprunte' }).map(({ id }) => id), ['home', 'back']);
  assert.deepEqual(filterItems(items, { possession: 'possede' }).map(({ id }) => id), ['mine']);
});

test('R6 : l\'artiste d\'un disque sur le dos et dans son nom accessible', () => {
  const disc = item('Low', 'album', { supports: ['vinyle'] }, { auteurs: ['David Bowie'] });
  assert.equal(spineArtist(disc), 'David Bowie');
  assert.equal(describeItem(disc), 'Low, de David Bowie');
  assert.equal(spineArtist(item('Germinal', 'livre', {}, { auteurs: ['Émile Zola'] })), null);
  assert.equal(spineArtist(item('Inconnu', 'album', { supports: ['cd'] })), null);
});

test('R4 : seules les clés des sources qui existent sont proposées', () => {
  assert.deepEqual(KEY_SERVICES.map(({ id }) => id), ['googlebooks', 'discogs']);
});

test('R12 : chaque tablette du rangement par rayon garde son surtitre, Films compris', () => {
  const groups = arrangeItems([item('f', 'film', { supports: ['dvd'] }), item('r', 'livre', {}, { genre: 'Roman' })], 'type');
  assert.deepEqual(groups.map(({ name, rayon }) => `${rayon} › ${name}`), ['Livres › Romans', 'Films › Films']);
});

test('R6 : plaque au nom de l\'artiste pour ses disques à la suite, même seul dans le groupe', async () => {
  const { shelfRuns } = await import('../js/arrangement.js');
  const disc = (id, artist) => item(id, 'album', { supports: ['cd'] }, { auteurs: [artist] });
  const runs = (items) => shelfRuns(items).map(({ name, items: members }) => [name, members.map(({ id }) => id)]);
  assert.deepEqual(runs([disc('a', 'Air'), disc('b', 'The Beatles'), disc('c', 'Beatles')]), [[null, ['a']], ['The Beatles', ['b', 'c']]]);
  assert.deepEqual(runs([disc('x', 'Air'), disc('y', 'Air')]), [['Air', ['x', 'y']]]);
  assert.deepEqual(runs([disc('solo', 'Air')]), [[null, ['solo']]]);
});
