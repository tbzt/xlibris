// S78 : demandes d'emprunt entre membres, ex-libris.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { MOTIFS, cleanProfile, initials } from '../js/profile.js';
import { REQUEST_STATES, answers, assertFree, canBeAsked, inbox, myRequest, newRequest, requestId, requestText } from '../js/requests.js';

const item = { id: 'v1', type: 'jdr', possession: 'possede', supports: ['papier'], meta: { titre: 'Lanternes', tome: '2' } };
const ask = (values = {}) => newRequest({ uid: 'cam', nom: 'Camille' }, item, values, '2026-12-23T10:00:00Z');

test('Demande : seulement ce qu\'il faut ; champs vides omis', () => {
  assert.deepEqual(ask(), { de: 'cam', nom: 'Camille', item: 'v1', titre: 'Lanternes, tome 2', etat: 'demande', cree: '2026-12-23T10:00:00Z', maj: '2026-12-23T10:00:00Z' });
  assert.deepEqual([ask({ mot: ' pour  samedi ', pour: '2027-01-03' })].map(({ mot, pour }) => [mot, pour]), [['pour samedi', '2027-01-03']]);
  assert.equal(ask({ mot: 'x'.repeat(900) }).mot.length, 300);
  assert.throws(() => ask({ pour: 'samedi' }), /Date/);
  assert.equal(canBeAsked({ ...item, supports: ['pdf'] }), false);
  assert.equal(canBeAsked({ ...item, possession: 'wishlist' }), false);
});

test('À traiter, réponses, ma demande', () => {
  const requests = [
    { ...ask(), id: 'v1__cam', bibliotheque: 'L' }, { ...ask(), id: 'v2__cam', item: 'v2', etat: 'rend', bibliotheque: 'L' },
    { ...ask(), id: 'v3__cam', item: 'v3', etat: 'prete', bibliotheque: 'M' }, { ...ask(), id: 'v4__cam', item: 'v4', etat: 'non', vu: true, bibliotheque: 'M' },
  ];
  const box = inbox(requests, 'moi', (id) => id === 'L');
  assert.deepEqual([box.nouvelles.length, box.rendues.length, box.plusTard.length], [1, 1, 0]);
  assert.equal(inbox(requests, 'cam', () => true).nouvelles.length, 0, 'pas ses propres demandes');
  assert.deepEqual(answers(requests, 'cam').map(({ item: id }) => id), ['v3']);
  assert.equal(myRequest(requests, 'cam', 'L', 'v1').id, requestId('v1', 'cam'));
  assert.equal(myRequest(requests, 'cam', 'M', 'v1'), null);
  for (const etat of REQUEST_STATES) assert.ok(requestText({ etat }, 'Thomas', '23 décembre'), etat);
  assert.throws(() => assertFree({ prets: [{ a: 'x', depuis: '2026-01-01', rendu: null }] }), /déjà prêté/);
});

test('Ex-libris : valeurs stables sans choix, valeurs inconnues écartées', () => {
  assert.deepEqual(cleanProfile(null, 'Camille'), cleanProfile({}, 'Camille'));
  const { nom, motif, couleur, cadre } = cleanProfile({ nom: ' Cam ', exlibris: { motif: 'hibou', couleur: 3 } }); // enregistré avant S80
  assert.deepEqual([nom, motif, couleur, cadre], ['Cam', 'hibou', 3, 'double']);
  assert.equal(cleanProfile({ motif: '<svg>', couleur: 99 }, 'A').motif, 'livre');
  assert.equal(initials('Camille Dupont-Martin'), 'CM');
  assert.equal(initials('élise'), 'É');
  assert.equal(initials('42'), '');
  for (const [label, path] of Object.values(MOTIFS)) assert.match(`${label}|${path}`, /^[^|]+\|[Mm][\d\s.,\-a-zA-Z]+$/);
});

test('Règles v6 : états et champs de l\'application admis, courriels fermés', async () => {
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  const block = rules.slice(rules.indexOf('match /demandes/{id}'), rules.indexOf('match /lectures/{id}'));
  const allowed = block.match(/hasOnly\(\['de'([^\]]*)\]/)[0];
  for (const field of [...Object.keys(ask({ mot: 'a', pour: '2027-01-01' })), 'vu']) assert.ok(allowed.includes(`'${field}'`), field);
  for (const etat of REQUEST_STATES) assert.ok(block.includes(`'${etat}'`), etat);
  assert.match(rules, /match \/config\/acces \{\s*allow read: if isAdmin\(\);/);
  for (const [open, close] of ['{}', '()', '[]']) assert.equal(rules.split(open).length, rules.split(close).length, `${open}${close}`);
});
