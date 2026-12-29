// S160 : états — plus de fenêtre grise du navigateur, et ce qui vient de changer se voit à sa place.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { changesOf } from '../js/changes.js';
import { whereabouts } from '../js/notice.js';

const book = (id, extra = {}) => ({ id, type: 'livre', possession: 'possede', meta: { titre: id }, ...extra });

test('Aucune fenêtre du navigateur : ni confirm, ni alert, ni prompt', () => {
  const files = ['js', 'js/ui', 'js/sources'].flatMap((dir) => readdirSync(dir).filter((name) => name.endsWith('.js')).map((name) => `${dir}/${name}`));
  assert.ok(files.length > 100);
  assert.deepEqual(files.filter((file) => /(?<![\w.])(?:window\.)?(?:confirm|alert|prompt)\(/.test(readFileSync(file, 'utf8'))), []);
});

test('Ce qui change : une mention posée, retirée, un volume revenu ; le reste ne bouge pas', () => {
  const same = book('a');
  const before = [same, book('b'), book('c', { lecture: { statut: 'pile' } })];
  const after = [same, book('b', { prets: [{ a: 'Ambre', rendu: null }] }), book('c'), book('d')];
  assert.deepEqual(changesOf(before, after, whereabouts).map(({ id, kind }) => [id, kind]), [['b', 'set'], ['c', 'unset'], ['d', 'back']]);
  assert.equal(changesOf(before, after, (item) => item.lecture?.statut ?? '')[0].was, 'pile');
  assert.deepEqual(changesOf(before, [same, { ...before[1], meta: { titre: 'autre' } }, before[2]], whereabouts), []);
});

test('Trop de changements à la fois (chargement, import) : aucun n\'est suivi', () => {
  assert.deepEqual(changesOf([book('a')], Array.from({ length: 30 }, (_, n) => book(`n${n}`)), whereabouts), []);
});
