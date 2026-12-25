// S76 : Entretien, une chose à la fois.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANOMALIES } from '../js/diagnosis.js';
import { IN_A_ROW, TASK_ORDER, pickTask } from '../js/upkeep.js';

const queue = (name, count) => Array.from({ length: count }, (_, index) => ({ cle: `${name}:${index}` }));

test('La plus utile d\'abord ; rien quand tout est en ordre', () => {
  assert.equal(pickTask({}), null);
  assert.equal(pickTask({ incomplet: queue('incomplet', 2), local: queue('local', 1) }).sorte, 'local');
  assert.deepEqual(pickTask({ code: queue('code', 3) }), { sorte: 'code', tache: { cle: 'code:0' }, reste: 3 });
});

test('Passée : la suivante ; toutes passées : rien', () => {
  const queues = { code: queue('code', 2) };
  assert.equal(pickTask(queues, { skipped: new Set(['code:0']) }).tache.cle, 'code:1');
  assert.equal(pickTask(queues, { skipped: new Set(['code:0', 'code:1']) }), null);
});

test('Cent codes faux ne cachent pas le reste : cinq, puis une autre sorte, puis on y revient', () => {
  const queues = { code: queue('code', 100), recherche: queue('recherche', 1) };
  assert.equal(pickTask(queues, { done: { code: IN_A_ROW - 1 } }).sorte, 'code');
  assert.equal(pickTask(queues, { done: { code: IN_A_ROW } }).sorte, 'recherche');
  assert.equal(pickTask(queues, { done: { code: IN_A_ROW, recherche: IN_A_ROW } }).sorte, 'code');
});

test('Toute anomalie du diagnostic a sa place', () => {
  for (const name of Object.keys(ANOMALIES)) assert.ok(TASK_ORDER.includes(name), name);
});
