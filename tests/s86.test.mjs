// S86 : des dates justes, un geste rapide (revue d'expérience n° 4, G1, G2, G3, G10).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { applyBulk } from '../js/bulk.js';
import { eventYears } from '../js/chronicle.js';
import { localDay } from '../js/day.js';
import { applyEdit } from '../js/item-edit.js';
import { overlayItems, readingRecord, sameReading } from '../js/libraries.js';
import { placeOrder, receiveOrder } from '../js/orders.js';
import { markBought } from '../js/reading.js';
import { validateItem } from '../js/schema.js';
import { searchItems } from '../js/search.js';

const D = '2026-12-23';
const book = (id, more = {}) => ({ id, type: 'livre', possession: 'wishlist', supports: ['papier'], meta: { titre: `Livre ${id}`, auteurs: ['A'] }, ids: {}, sources: [{ nom: 'manuel', date: D, champs: ['titre'] }], ...more });
const bulk = (items, value) => applyBulk(items, 'possession', value, D).changed.map(({ after }) => after);

test('Plusieurs souhaits passés « Possédé » : aucune date d\'achat ; un seul : aujourd\'hui', () => {
  const several = bulk([book('a'), book('b'), book('c', { manuel: { dateAchat: '2019-05-01' } })], 'possede');
  assert.deepEqual(several.map(({ manuel }) => manuel?.dateAchat), [undefined, undefined, '2019-05-01']);
  assert.ok(several.every((item) => item.possession === 'possede' && !validateItem(item).length));
  assert.equal(bulk([book('a')], 'possede')[0].manuel.dateAchat, D);
});

test('Une date d\'achat déjà saisie n\'est jamais remplacée', () => {
  assert.deepEqual(markBought(book('a', { manuel: { dateAchat: '2019-05-01' } }), D, 12).manuel, { dateAchat: '2019-05-01', prixPaye: 12 });
});

test('Commande : datée seulement si on la connaît', () => {
  assert.deepEqual(bulk([book('a'), book('b')], 'attendu').map(({ commande }) => commande.commandeLe), [undefined, undefined]);
  assert.equal(bulk([book('a')], 'attendu')[0].commande.commandeLe, D);
  assert.equal(placeOrder(book('a'), { commandeLe: '' }, D).commande.commandeLe, undefined, 'date effacée dans le formulaire');
  assert.equal(placeOrder(book('a'), { montant: '20' }, D).commande.commandeLe, D);
  const edited = applyEdit(book('a'), { possession: 'attendu' }, D);
  assert.equal(edited.commande.commandeLe, undefined);
  assert.deepEqual(validateItem(edited), []);
});

test('Arrivé sans date de commande : le jour d\'arrivée est gardé, l\'achat reste sans date', () => {
  const arrived = receiveOrder(bulk([book('a'), book('b')], 'attendu')[0], D);
  assert.equal(arrived.commande.recu, D);
  assert.equal(arrived.manuel?.dateAchat, undefined);
  assert.deepEqual(validateItem(arrived), []);
});

test('Aujourd\'hui est celui de l\'appareil : 0 h 45 à Paris, été comme hiver', () => {
  const module = new URL('../js/day.js', import.meta.url).href;
  const days = (zone) => execFileSync(process.execPath, ['--input-type=module', '-e',
    `import { localDay } from '${module}'; console.log(['2026-06-12T22:45:00Z', '2026-12-31T23:45:00Z', '2026-05-01'].map((day) => localDay(day)).join(' '))`],
  { env: { ...process.env, TZ: zone }, encoding: 'utf8' }).trim();
  assert.equal(days('Europe/Paris'), '2026-06-13 2027-01-01 2026-05-01');
  assert.equal(days('America/New_York'), '2026-06-12 2026-12-31 2026-05-01', 'un jour seul ne bouge pas');
  assert.match(localDay(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(localDay(''), '');
});

test('Aucun module ne lit plus le jour en temps universel', () => {
  const files = readdirSync(new URL('../js', import.meta.url), { recursive: true }).filter((file) => file.endsWith('.js'));
  const wrong = files.filter((file) => /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)|\bnow\(\)\.slice\(0, 10\)/.test(readFileSync(new URL(`../js/${file}`, import.meta.url), 'utf8')));
  assert.deepEqual(wrong, []);
});

test('L\'écho d\'une lecture ne recrée aucun volume, même avec ses champs dans un autre ordre', () => {
  const raw = [book('a', { possession: 'possede' }), book('b', { possession: 'possede' })];
  const cache = new WeakMap();
  const show = (readings, current) => overlayItems(raw, ({ id }) => readings[id], current, cache);
  const first = show({}, []);
  const record = readingRecord('l', { ...first[0], lecture: { statut: 'lu', debut: null, fin: D } }, '2026-12-23T10:00:00.000Z');
  const read = show({ a: record }, first);
  assert.notEqual(read, first);
  assert.equal(read[0].lecture.statut, 'lu');
  assert.equal(read[1], first[1], 'le volume non touché est gardé');
  const echo = Object.fromEntries(Object.entries({ ...record, maj: '2026-12-23T10:00:00.007Z', lecture: { fin: D, debut: null, statut: 'lu' } }).reverse());
  assert.equal(show({ a: echo }, read), read, 'même tableau : la Collection ne se redessine pas');
  assert.notEqual(show({ a: { ...record, lecture: { ...record.lecture, fin: null } } }, read), read);
  assert.notEqual(show({}, read), read, 'lecture effacée');
  assert.notEqual(overlayItems([], () => null, [], cache), overlayItems([], () => null, [], cache));
  assert.equal(sameReading(undefined, record), false);
});

test('La recherche suit un volume remplacé', () => {
  const item = book('a');
  assert.equal(searchItems([item], { query: 'livre' }).length, 1);
  assert.equal(searchItems([{ ...item, meta: { ...item.meta, titre: 'Marées' } }], { query: 'marees' }).length, 1);
});

test('Bilan : une année d\'écoutes ou de passages seulement peut être choisie', () => {
  const years = eventYears([{ ecoute: { derniere: '2024-03-01', passees: ['2023-01-05'] } }, { suivi: { notes: [{ date: '2022-02-02', page: 3 }] } }, { parties: [{ date: '2015-06-01' }] }, {}]);
  assert.deepEqual(years.sort(), [2015, 2022, 2023, 2024]);
});
