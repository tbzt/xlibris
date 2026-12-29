// Les passages du gardien (js/visits.js, docs/brief-gardien.md § 5) : rares, jamais deux fois de suite le même, effacés par « Annuler ».
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanMemory, comes, gestureFor, occasionOf, remember, signsOf, surprises } from '../js/visits.js';

const book = (id, more = {}) => ({ id: String(id), type: 'livre', possession: 'possede', meta: { titre: `Livre ${id}` }, ...more });
const signs = (items, stored = null, totals = new Map()) => signsOf(items, totals, stored);
const today = '2027-03-10';

test('Un ajout, une lecture terminée, un prêt rendu : une occasion ordinaire ; un souhait, rien', () => {
  const before = [book(1), book(2, { prets: [{ a: 'Léa', depuis: '2027-01-01' }] })];
  const after = (items) => occasionOf(signs(before), signs(items));
  assert.equal(after([...before, book(3)]), 'ordinaire');
  assert.equal(after([book(1, { lecture: { statut: 'lu', fin: today } }), before[1]]), 'ordinaire');
  assert.equal(after([before[0], book(2, { prets: [{ a: 'Léa', depuis: '2027-01-01', rendu: today }] })]), 'ordinaire');
  assert.equal(after([...before, book(3, { possession: 'wishlist' })]), null);
  assert.equal(after([book(1, { meta: { titre: 'Corrigé' } }), before[1]]), null);
});

test('« Annuler » ramène l\'état d\'avant : plus d\'occasion ; un volume retiré n\'en est pas une', () => {
  const before = [book(1), book(2)];
  assert.equal(occasionOf(signs(before), signs([book(1), book(2)])), null);
  assert.equal(occasionOf(signs(before), signs([book(1)])), null);
});

test('Un trait nouveau, ou un livre lu après une longue attente : un moment rare', () => {
  const items = [book(1, { manuel: { dateAchat: '2020-01-01' } })];
  assert.equal(occasionOf(signs(items), signs(items, { traits: { coiffe: { fusee: today } } })), 'rare');
  assert.equal(occasionOf(signs(items), signs([{ ...items[0], lecture: { statut: 'lu', fin: today } }])), 'rare');
});

test('Un geste ordinaire par jour ; un moment rare, toujours', () => {
  const seen = remember(cleanMemory(null), 'ordinaire', 'grimper', today);
  assert.equal(comes('ordinaire', cleanMemory(null), today), true);
  assert.equal(comes('ordinaire', seen, today), false);
  assert.equal(comes('ordinaire', seen, '2027-03-11'), true);
  assert.equal(comes('rare', seen, today), true);
  assert.equal(comes(null, cleanMemory(null), today), false);
});

test('Une surprise : une ouverture sur quinze, trois jours d\'écart, jamais le jour d\'un autre passage', () => {
  const none = cleanMemory(null);
  assert.equal(surprises(none, today, 0.06), true);
  assert.equal(surprises(none, today, 0.07), false);
  const once = remember(none, 'surprise', 'guetter', today);
  assert.deepEqual(['2027-03-10', '2027-03-12', '2027-03-13'].map((day) => surprises(once, day, 0)), [false, false, true]);
  assert.equal(surprises(remember(none, 'ordinaire', 'guetter', today), today, 0), false);
});

test('Jamais deux fois de suite le même geste', () => {
  for (const kind of ['rare', 'ordinaire', 'surprise']) {
    for (const temper of ['aventureux', 'reveur', 'curieux', 'enqueteur']) {
      let last = '';
      for (let turn = 0; turn < 6; turn += 1) {
        const next = gestureFor(kind, temper, last);
        assert.notEqual(next, last);
        last = next;
      }
    }
  }
  assert.deepEqual(['aventureux', 'reveur', 'curieux'].map((temper) => gestureFor('ordinaire', temper, '')), ['grimper', 'flotter', 'pencher']);
});

test('La mémoire de l\'appareil se relit même abîmée', () => {
  const empty = { invite: false, passage: null, ordinaire: null, surprise: null, geste: '' };
  for (const raw of [null, 3, 'x', [], { passage: 'hier', geste: 4 }]) assert.deepEqual(cleanMemory(raw), empty);
  assert.equal(remember(cleanMemory({ invite: true }), 'rare', 'saluer', today).invite, true, 'l\'invitation reste vue');
});
