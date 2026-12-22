import test from 'node:test';
import assert from 'node:assert/strict';
import { backupProblems, createBackup, parseBackup, planRestore } from '../js/backup.js';
import { MAX_BYTES, packOperations, sizeOf } from '../js/batches.js';
import { deduceGenre, genreIndex } from '../js/deduce.js';
import { findDuplicates } from '../js/duplicates.js';

const book = (id, rest = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: `Titre ${id}` }, ids: {}, ...rest });
const photo = 'data:image/jpeg;base64,/9j/4AAQ';

test('Lots : 450 écritures et 4 Mio au plus, ordre gardé, un document lourd reste seul', () => {
  const op = (size) => Object.assign(() => {}, { size });
  const photos = Array.from({ length: 450 }, () => op(200_000));
  const lots = packOperations(photos);
  assert.ok(lots.length > 20 && lots.every((lot) => lot.reduce((sum, { size }) => sum + size, 0) <= MAX_BYTES));
  assert.deepEqual(lots.flat(), photos);
  assert.deepEqual(packOperations(Array.from({ length: 451 }, () => () => {})).map((lot) => lot.length), [450, 1]);
  assert.deepEqual(packOperations([op(1), op(MAX_BYTES + 1), op(1)]).map((lot) => lot.length), [1, 1, 1]);
  assert.deepEqual(packOperations([]), []);
  assert.equal(sizeOf(undefined), 0);
});

test('Sauvegarde : gammes et file du Scanner font l\'aller-retour ; ce qui est abîmé est écarté', () => {
  const gammes = { vampire: { nom: 'Vampire', volumes: [{ cle: 'a', titre: 'A', vus: { bnf: { date: '2026-12-22' } } }], lectures: {} } };
  const file = [{ code: '9782012101333', statut: 'attente', ajoute: '2026-12-22' }];
  const read = parseBackup(createBackup([book('a')], {}, {}, { id: 'l', nom: 'Maison' }, { gammes, file }));
  assert.deepEqual([read.gammes, read.file, read.bibliotheque], [gammes, file, { id: 'l', nom: 'Maison' }]);
  const bad = parseBackup(createBackup([book('a')], {}, {}, null, { gammes: { x: { nom: 'X' }, 'a/b': gammes.vampire }, file: [{ code: 'a/b', statut: '', ajoute: '' }, null] }));
  assert.deepEqual([bad.gammes, bad.file], [{}, []]);
  const old = parseBackup(JSON.stringify({ format: 'bibliotheque', version: 1, items: [book('a')] }));
  assert.deepEqual([old.gammes, old.file, old.settings], [{}, [], null]);
});

test('Un volume illisible est nommé et n\'empêche plus de restaurer les autres ; l\'export le signale', () => {
  const broken = book('b', { meta: { titre: 'Abîmé', annee: '1996' }, manuel: { photoCouverture: '2026-12-22' } });
  const read = parseBackup(createBackup([book('a'), broken], {}, { a: photo }));
  assert.deepEqual(read.items.map(({ id }) => id), ['a']);
  assert.deepEqual(read.refuses, [{ id: 'b', nom: '« Abîmé »', raisons: ['annee : nombre attendu'] }]);
  const problems = backupProblems([book('a'), broken], {});
  assert.deepEqual([problems.invalides.length, problems.photosAbsentes], [1, 1]);
});

test('Remplacer : ce qui manque au fichier est retiré, sauf la version en place d\'un volume illisible', () => {
  const current = [book('a'), book('b'), book('c')];
  const backup = { items: [book('a'), book('d')], refuses: [{ id: 'b' }, { id: null }] };
  assert.deepEqual(planRestore(current, backup, 'replace'), { ajoutes: 1, misAJour: 1, retires: ['c'] });
  assert.deepEqual(planRestore(current, backup, 'merge').retires, []);
});

test('Doublons et genres : mêmes réponses qu\'avant, en temps raisonnable', () => {
  const code = '9782012101333';
  const items = [book('a', { ids: { isbn: code } }), book('b', { ids: { isbn: '201210133X' } }), book('c', { ids: { ean: code } })];
  assert.deepEqual(findDuplicates(items).map(({ raison, items: same }) => [raison, same.map(({ id }) => id)]), [['code', ['a', 'b', 'c']]]);
  const many = Array.from({ length: 4000 }, (_, i) => book(`v${i}`, { ids: { ean: String(1000000000000 + i) }, meta: { titre: `T${i}`, auteurs: [`Auteur ${i % 300}`], ...(i % 2 ? { genre: 'Roman' } : {}) } }));
  const start = performance.now();
  findDuplicates(many);
  const index = genreIndex(many);
  many.forEach((item) => deduceGenre(item, many, index));
  assert.ok(performance.now() - start < 2000, 'comparer chaque volume à tous les autres prenait plusieurs secondes');
  const [lone] = many;
  assert.deepEqual(deduceGenre(lone, many, index), deduceGenre(lone, many));
});
