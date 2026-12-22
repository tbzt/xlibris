// Lancer depuis la racine : node --test tests/*.test.mjs
import { rayonOf } from '../js/catalog.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createBackup, parseBackup } from '../js/backup.js';

const item = (changes = {}) => ({
  id: 'a', type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: 'Titre' }, ...changes,
});
const backup = (...items) => createBackup(items, {});

test('aller-retour sans perte', () => {
  assert.deepEqual(parseBackup(backup(item())).items, [item()]);
});

test('le jeu fictif est valide et couvre les quatre rayons (S27)', async () => {
  const { items } = parseBackup(await readFile(new URL('../data/demo.json', import.meta.url), 'utf8'));
  assert.deepEqual([...new Set(items.map(rayonOf))].sort(), ['films', 'livres', 'ludotheque', 'musique']);
  assert.equal(new Set(items.map((i) => i.type)).size, 7);
  assert.ok(items.every((i) => i.id.startsWith('demo-')));
});

test('fichiers étrangers refusés', () => {
  for (const text of ['pas du json', 'null', '[]', '{"items":[]}', '{"format":"bibliotheque","version":2,"items":[]}']) {
    assert.throws(() => parseBackup(text), Error, text);
  }
});

test('items invalides refusés', () => {
  const invalid = [
    null,
    item({ id: 'a/b' }),
    item({ id: '..' }),
    item({ id: '__x__' }),
    item({ type: 'toString' }),
    item({ meta: { titre: ' ' } }),
    item({ meta: { titre: 'T', auteurs: 'Seul' } }),
    item({ lecture: { statut: 'fini' } }),
    item({ pdf: { lien: 'javascript:alert(1)' } }),
  ];
  for (const value of invalid) assert.throws(() => parseBackup(backup(value)), /Import annulé/, JSON.stringify(value));
  const twice = parseBackup(backup(item(), item()));
  assert.deepEqual([twice.items.length, twice.refuses[0].raisons], [1, ['id en double']]);
});
