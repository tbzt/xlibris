// S75 : où j'en suis — facultatif, personnel.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { yearChronicle } from '../js/chronicle.js';
import { sharedReading } from '../js/family.js';
import { overlayItem, readingRecord, splitItem } from '../js/libraries.js';
import { canTrack, forgetPlace, noteProgress, progressOf, removeThought, thoughtsOf } from '../js/progress.js';
import { setReadingStatus } from '../js/reading.js';
import { validateItem } from '../js/schema.js';

const book = { id: 'b', type: 'livre', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: 'Germinal', pages: 500 }, lecture: { statut: 'en_cours', debut: '2026-12-01', fin: null }, dates: {} };
const audio = { ...book, supports: ['audio'] };
const day = '2026-12-10';

test('Sans rien noter, rien n\'est ajouté ni dit', () => {
  assert.equal(progressOf(book), null);
  assert.equal('suivi' in readingRecord('L', book, 'x'), false);
  assert.equal('suivi' in setReadingStatus(book, 'lu', day), false);
});

test('Page, pourcentage, passage seul', () => {
  assert.deepEqual(progressOf(noteProgress(book, { place: ' 200 ' }, day)), { texte: 'page 200 sur 500', part: 0.4 });
  assert.deepEqual(progressOf(noteProgress(audio, { place: '41' }, day)), { texte: '41 %', part: 0.41 });
  assert.deepEqual(progressOf(noteProgress(book, { place: '612' }, day)), { texte: 'page 612', part: null }, 'autre édition : pas de total faux');
  const thought = noteProgress(noteProgress(book, { place: '200' }, day), { texte: 'La mine respire.' }, '2026-12-12');
  assert.deepEqual(thought.suivi, { page: 200, le: day, notes: [{ date: '2026-12-12', texte: 'La mine respire.' }] });
  for (const place of ['', '0', '-3', '12,5', 'abc']) assert.throws(() => noteProgress(book, { place }, day));
  assert.throws(() => noteProgress(audio, { place: '101' }, day), /100/);
});

test('Lu : la page s\'efface, les passages restent ; mis de côté : la page attend', () => {
  const reading = noteProgress(book, { place: '200', texte: 'Un mot.' }, day);
  const read = setReadingStatus(reading, 'lu', '2026-12-20');
  assert.deepEqual(read.suivi, { notes: [{ date: day, page: 200, texte: 'Un mot.' }] });
  assert.equal(canTrack(read), false);
  const paused = setReadingStatus(reading, 'pile', '2026-12-20');
  assert.equal(progressOf(paused), null);
  assert.equal(progressOf(setReadingStatus(paused, 'en_cours', '2026-12-24')).texte, 'page 200 sur 500');
  assert.equal('suivi' in forgetPlace(noteProgress(book, { place: '3' }, day)), false);
  assert.equal('suivi' in removeThought(read, 0), false);
});

test('Livres seulement, en cours seulement', () => {
  assert.equal(canTrack({ ...book, type: 'film' }), false);
  assert.equal(canTrack({ ...book, type: 'album', lecture: undefined }), false);
  assert.equal(canTrack({ ...book, type: 'jdr' }), true);
});

test('Personnel : ni partie commune, ni lectures partagées', () => {
  const reading = noteProgress(book, { place: '200', texte: 'Secret.' }, day);
  const { shared } = splitItem(reading);
  assert.equal('suivi' in shared, false);
  const record = readingRecord('L', reading, 'x');
  assert.equal(JSON.stringify(sharedReading('u', 'Moi', record)).includes('Secret'), false);
  assert.equal('suivi' in sharedReading('u', 'Moi', record), false);
  assert.deepEqual(overlayItem({ ...shared, id: 'b' }, record).suivi, reading.suivi);
  assert.deepEqual(thoughtsOf(overlayItem({ ...shared, id: 'b' }, undefined)), []);
});

test('Schéma et récit', () => {
  const reading = noteProgress(book, { place: '200', texte: 'Un mot.' }, day);
  const errors = (suivi) => validateItem({ ...book, suivi }).filter((text) => /suivi/.test(text));
  assert.deepEqual(errors(reading.suivi), []);
  assert.equal(errors({ page: 'x' }).length, 1);
  assert.equal(errors({ notes: [{ date: 'hier', texte: '' }] }).length, 1);
  const [month] = yearChronicle({ records: [{ ...readingRecord('L', reading, 'x'), key: 'L__b' }], items: [] }, 2026);
  assert.deepEqual([month.mois, month.passages[0].texte, month.passages[0].page], [12, 'Un mot.', 200]);
});
