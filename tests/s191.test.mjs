// S191 : une adresse par volume.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { screenHash, volumeHref, volumeOf } from '../js/volume-link.js';

test('l\'adresse d\'un volume se lit comme elle s\'écrit', () => {
  for (const id of ['009W0MewzeUqyxECslVT', 'a b&c=d?é#']) assert.equal(volumeOf(volumeHref(id)), id);
  for (const hash of ['', '#/', '#/volume', '#/volume?id=', '#/serie?id=x', undefined]) assert.equal(volumeOf(hash), null);
});

test('une fiche ouverte reste l\'écran de la Collection', () => {
  assert.deepEqual(['', '#/', '#/volume?id=x', '#/serie?id=x'].map(screenHash), ['#/', '#/', '#/', '#/serie?id=x']);
});

test('aucun lien vers une fiche ne passe plus par la mémoire d\'un clic', () => {
  for (const file of readdirSync(new URL('../js/ui/', import.meta.url))) assert.doesNotMatch(readFileSync(new URL(`../js/ui/${file}`, import.meta.url), 'utf8'), /queueRecordOpen/, file);
});
