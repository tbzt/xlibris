// Les passages du gardien (js/visits.js, docs/brief-gardien.md § 5) : rares, jamais deux fois de suite le même, effacés par « Annuler ».
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { TEMPERAMENTS } from '../js/guardian.js';
import { GESTURES } from '../js/ui/guardian-gestures.js';
import { readPose, smooth } from '../js/ui/guardian-motion.js';
import { bend, onGlobe, ovalPath } from '../js/ui/guardian-globe.js';
import { OBJECTS, PROP_NAMES } from '../js/ui/guardian-figure.js';
import { OWN, causeOf, moodOf, cleanMemory, comes, gestureFor, occasionOf, remember, signsOf, surprises } from '../js/visits.js';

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

test('Un prêt qui part est une occasion ; ce qui l\'amène choisit d\'abord le geste, jamais pour une surprise', () => {
  const before = signs([book(1)]);
  const lent = signs([book(1, { prets: [{ a: 'Léa', depuis: today }] })]);
  const back = signs([book(1, { prets: [{ a: 'Léa', depuis: '2027-01-01', rendu: today }] })]);
  assert.deepEqual([occasionOf(before, lent), causeOf(before, lent)], ['ordinaire', 'depart']);
  assert.deepEqual([occasionOf(lent, back), causeOf(lent, back)], ['ordinaire', null]);
  assert.equal(occasionOf(lent, before), null, 'annulé');
  assert.equal(causeOf(before, signs([book(1), book(2)])), 'ajout');
  assert.equal(gestureFor('ordinaire', 'ordonne', '', 'depart'), 'ecarter');
  assert.deepEqual(['', 'attraper', 'redresser'].map((last) => gestureFor('ordinaire', 'ordonne', last, 'ajout')), ['attraper', 'redresser', 'attraper']);
  assert.equal(gestureFor('surprise', 'ordonne', '', 'ajout'), 'redresser');
  assert.equal(gestureFor('rare', 'ordonne', '', 'ajout'), 'saluer');
});

test('Un ancien caractère revient parfois, s\'il a compté', () => {
  const mood = { id: 'reveur', comptes: { reveur: 9, dormeur: 4, farceur: 3, ordonne: 2 } };
  assert.deepEqual([0, 0.09, 0.11, 0.19, 0.2, 0.9].map((random) => moodOf(mood, random)), ['dormeur', 'dormeur', 'farceur', 'farceur', 'reveur', 'reveur']);
  assert.equal(moodOf({ id: 'curieux', comptes: { ordonne: 1 } }, 0), 'curieux');
});

test('Chaque caractère a son geste ; chaque geste dure trois secondes environ, commence et finit caché', () => {
  assert.deepEqual(Object.keys(OWN).sort(), ['curieux', ...Object.keys(TEMPERAMENTS)].sort());
  assert.equal(new Set(Object.values(OWN)).size, Object.keys(OWN).length);
  for (const name of [...Object.values(OWN), 'guetter', 'saluer', 'attraper', 'ecarter']) assert.ok(GESTURES[name], name);
  for (const [name, { duration, poses, props = [], looks = [] }] of Object.entries(GESTURES)) {
    assert.ok(duration >= 2000 && duration <= 3200, name);
    for (const steps of [poses, ...props.map((prop) => prop.poses)]) {
      const offsets = steps.slice(1, -1).map(({ offset }) => offset);
      assert.deepEqual(offsets, offsets.toSorted((a, b) => a - b), name);
      assert.ok(offsets.every((offset) => offset > 0 && offset < 1), name);
    }
    for (const pose of [poses[0], poses.at(-1)]) assert.match(pose.transform, /translateY\(104%\)/, name);
    for (const prop of props) assert.ok(PROP_NAMES.includes(prop.name), prop.name);
    for (const [when, look] of looks) assert.ok(when < 1 && ['is-greeted', 'is-drowsy', 'is-dozing', ''].includes(look), name);
  }
});

test('L\'allure d\'un geste : elle passe par chaque pose, sans la dépasser, et ne freine pas au milieu d\'une montée', () => {
  const y = (frame) => readPose(frame.transform).y;
  const climb = smooth([{ transform: 'translateY(100%)' }, { offset: 0.3, transform: 'translateY(60%)' }, { offset: 0.6, transform: 'translateY(30%)' }, { transform: 'none' }]);
  for (const [time, value] of [[0, 100], [0.3, 60], [0.6, 30], [1, 0]]) assert.equal(y(climb.find(({ offset }) => offset === time)), value);
  const speeds = climb.slice(1).map((frame, index) => (y(climb[index]) - y(frame)) / (frame.offset - climb[index].offset));
  assert.ok(speeds.every((speed) => speed >= 0), 'jamais en arrière');
  const middle = speeds.filter((_, index) => climb[index].offset > 0.2 && climb[index].offset < 0.8);
  assert.ok(Math.min(...middle) > 60, 'il ne s\'arrête pas aux poses');
  assert.ok(speeds[0] < 20 && speeds.at(-1) < 20, 'il part et arrive en douceur');
});

test('Un choc arrive lancé ; un palier reste immobile ; l\'opacité ne sort pas de 0 à 1', () => {
  const fall = smooth([{ transform: 'none' }, { offset: 0.4, transform: 'none' }, { offset: 0.6, transform: 'rotate(90deg)', hit: true }, { transform: 'rotate(90deg)' }]);
  const turn = (time) => readPose(fall.findLast(({ offset }) => offset <= time + 1e-9).transform).turn;
  assert.deepEqual([turn(0.2), turn(0.6), turn(0.9)], [0, 90, 90]);
  assert.ok(turn(0.6) - turn(0.58) > 3 * (turn(0.44) - turn(0.4)));
  for (const { poses, props = [] } of Object.values(GESTURES)) {
    for (const steps of [poses, ...props.map((prop) => prop.poses)]) {
      const frames = smooth(steps);
      assert.ok(frames.every(({ offset, opacity = 1 }, index) => opacity >= 0 && opacity <= 1 && (!index || offset > frames[index - 1].offset)));
    }
  }
});

test('Le gardien endormi se réveille au toucher : un même tour de veille dans la feuille de style et dans sa section', async () => {
  const [css, js] = await Promise.all(['../css/guardian.css', '../js/ui/guardian.js'].map((file) => readFile(new URL(file, import.meta.url), 'utf8')));
  assert.equal(Number(css.match(/--veille: (\d+)s/)[1]) * 1000, Number(js.match(/const ROUND = (\d+)/)[1]));
  const looks = GESTURES.somnoler.looks.map(([, look]) => look);
  assert.deepEqual(looks, ['is-drowsy', 'is-dozing', 'is-greeted']);
});

test('Le médaillon suit la rondeur du corps : chaque objet s\'y enroule, resserré du côté qui fuit', () => {
  const [left, middle, right] = [-25, 0, 25].map((u) => onGlobe(u, 0)[0]);
  assert.ok(middle - left < (right - middle) * 0.9);
  for (const [salle, [, shapes]] of Object.entries(OBJECTS)) for (const [, d] of shapes) assert.doesNotMatch(bend(d, 0.92), /NaN|undefined/, salle);
  for (const d of [ovalPath(0, 0, 25, 27), 'M-25-27H25V27H-25Z']) {
    const numbers = bend(d).match(/-?[\d.]+/g).map(Number);
    for (let index = 0; index < numbers.length; index += 2) assert.ok(Math.hypot(numbers[index] - 120, numbers[index + 1] - 139) < 56);
  }
  assert.throws(() => bend('M0 0A5 5 0 0 1 5 5'));
});
