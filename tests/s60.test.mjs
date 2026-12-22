import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBulk } from '../js/bulk.js';
import { borrow, giveBackBorrowed } from '../js/borrow.js';
import { familyYearStats, sharedReading } from '../js/family.js';
import { applyEdit } from '../js/item-edit.js';
import { yearStory } from '../js/insights.js';
import { overlayItem, readingRecord, readingsAsItems, splitItem } from '../js/libraries.js';
import {
  dateReading, expandReadings, listeningDays, markBought, markListened, removeListening, removePastReading, repeatReading, setReadingStatus, timesRead, yearStats,
} from '../js/reading.js';
import { validateItem } from '../js/schema.js';

const D = '2026-12-22';
const book = (lecture = { statut: null }, rest = {}) => ({ id: 'a', type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: 'A', pages: 100 }, ids: {}, sources: [], lecture, ...rest });
const read = (fin, debut = null) => ({ statut: 'lu', debut, fin });
const undated = read(null);

test('Relire garde la lecture d\'avant, datée ou non ; un geste corrigé le jour même ne laisse rien', () => {
  const again = setReadingStatus(setReadingStatus(book(read('2024-05-01')), 'en_cours', '2026-12-01'), 'lu', D);
  assert.deepEqual(again.lecture, { ...read(D, '2026-12-01'), passees: [read('2024-05-01')] });
  assert.equal(timesRead(again), 2);
  assert.deepEqual(setReadingStatus(book(undated), 'en_cours', D).lecture.passees, [undated]);
  assert.equal(setReadingStatus(book(read(D)), 'en_cours', D).lecture.passees, undefined, 'terminé puis repris le même jour');
  assert.equal(setReadingStatus(book(read('2024-05-01')), 'abandonne', D).lecture.passees, undefined, 'lu ou abandonné : une correction');
  assert.equal(setReadingStatus(book(undated), null, D).lecture.passees, undefined, 'statut sans date retiré : rien à garder');
  assert.deepEqual(validateItem(again), []);
});

test('Relu aujourd\'hui, sans passer par « En cours » ; la date se retire sans perdre l\'historique', () => {
  const twice = repeatReading(book(read('2024-05-01')), D);
  assert.deepEqual(twice.lecture, { ...read(D), passees: [read('2024-05-01')] });
  assert.deepEqual(dateReading(twice, null).lecture, { ...undated, passees: [read('2024-05-01')] });
  assert.deepEqual(removePastReading(twice, 0).lecture, read(D));
  assert.equal(applyEdit(twice, { titre: 'B' }, D).lecture.passees.length, 1);
  assert.equal(applyBulk([twice], 'statut', 'pile', D).changed[0].after.lecture.passees.length, 1, 'terminé le jour même : seul l\'ancien reste');
  const waiting = book({ statut: 'en_cours', debut: D, fin: null });
  assert.equal(repeatReading(waiting, D), waiting);
});

test('Écoutes : chaque jour est gardé une fois, et se retire', () => {
  let disc = { ...book(undefined), type: 'album' };
  for (const day of ['2026-01-05', '2026-03-01', '2026-03-01', D]) disc = markListened(disc, day);
  assert.deepEqual(disc.ecoute, { derniere: D, passees: ['2026-01-05', '2026-03-01'] });
  assert.deepEqual(listeningDays(disc), [D, '2026-03-01', '2026-01-05']);
  assert.deepEqual(removeListening(disc, D).ecoute, { derniere: '2026-03-01', passees: ['2026-01-05'] });
  assert.equal(removeListening(markListened({ ...book(undefined), type: 'album' }, D), D).ecoute, undefined);
  assert.deepEqual(removeListening({ ...disc, ecoute: { prefere: true, derniere: D } }, D).ecoute, { prefere: true });
  assert.deepEqual(validateItem(disc), []);
});

test('Emprunts passés : gardés à un nouvel emprunt, à l\'achat, en wishlist', () => {
  const back = giveBackBorrowed(borrow(book(), { lieu: 'M' }, '2026-01-10'), '2026-01-20');
  const past = [{ lieu: 'M', depuis: '2026-01-10', rendu: '2026-01-20' }];
  const again = borrow(back, { lieu: 'N' }, D);
  assert.deepEqual([again.emprunts, again.emprunt.lieu], [past, 'N']);
  assert.deepEqual(markBought(again, D).emprunts, [...past, { lieu: 'N', depuis: D, rendu: D }]);
  assert.deepEqual(applyBulk([back], 'possession', 'wishlist', D).changed[0].after.emprunts, past);
  assert.deepEqual(applyEdit(back, { possession: 'possede' }, D).emprunts, past);
  assert.equal(markBought(book(), D).emprunts, undefined);
  assert.deepEqual(validateItem(again), []);
});

test('L\'historique est personnel : aller-retour, et gardé même sans statut', () => {
  const item = repeatReading(book(read('2024-05-01')), D);
  const { shared, personal } = splitItem(item);
  assert.equal(JSON.stringify(shared).includes('passees'), false);
  assert.deepEqual(overlayItem(shared, personal).lecture, item.lecture);
  assert.ok(splitItem(setReadingStatus(book(read('2024-05-01')), null, D)).personal, 'sans statut, l\'historique reste');
  const disc = markListened(markListened({ ...book(undefined), type: 'album' }, '2026-01-05'), D);
  assert.deepEqual(overlayItem(splitItem(disc).shared, splitItem(disc).personal).ecoute, disc.ecoute);
});

test('Partage accepté : lectures terminées et datées seulement ; Bilan familial par lecture', () => {
  const item = book({ ...read(D), passees: [undated, { ...read('2026-02-01'), statut: 'abandonne' }, read('2026-05-01')] });
  const shared = sharedReading('u', 'U', readingRecord('l', item, D));
  assert.deepEqual(shared.lecture.passees, [read('2026-05-01')]);
  assert.equal(familyYearStats([{ ...shared, bibliotheque: 'l' }], 2026)[0].lus, 2);
});

test('Bilan : une relecture compte dans son année, l\'ancienne reste dans la sienne', () => {
  const item = book({ ...read(D), passees: [undated, read('2024-05-01')] });
  const readings = expandReadings(readingsAsItems([{ key: 'l__a', ...readingRecord('l', item, D) }]));
  const [now, then] = [2026, 2024].map((year) => yearStats([], year, readings));
  assert.deepEqual([now.lus, now.relectures, now.pages, now.lusSansDate, then.lus, then.relectures], [1, 1, 100, 0, 1, 1]);
  assert.match(yearStory(now, { auteurs: [] }, 2026).join(' '), /Dont 1 relecture\./);
  assert.deepEqual(expandReadings([book(undated)]), [book(undated)]);
});
