import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBulk } from '../js/bulk.js';
import { readOnSite } from '../js/borrow.js';
import { dateReading, doubtfulReadings, setReadingStatus, yearStats } from '../js/reading.js';

const D = '2026-12-22';
const book = (id, lecture = { statut: null }, rest = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: id }, ids: {}, sources: [], lecture, dates: { ajout: '2026-12-22T09:00:00Z' }, ...rest });
const none = { statut: 'lu', debut: null, fin: null };

test('Catalogage : « Lu » sans étape avant n\'a pas de date et ne compte pas dans l\'année', () => {
  const read = setReadingStatus(book('a'), 'lu', D);
  assert.deepEqual(read.lecture, none);
  const stats = yearStats([read], 2026);
  assert.deepEqual([stats.lus, stats.lusSansDate], [0, 1]);
  assert.deepEqual(setReadingStatus(book('a'), 'abandonne', D).lecture, { ...none, statut: 'abandonne' });
});

test('Au fil de l\'eau : à lire, en cours et emprunt à la maison sont datés du jour', () => {
  assert.equal(setReadingStatus(book('a', { statut: 'pile' }), 'lu', D).lecture.fin, D);
  assert.deepEqual(setReadingStatus(book('a', { statut: 'en_cours', debut: '2026-12-01' }), 'lu', D).lecture, { statut: 'lu', debut: '2026-12-01', fin: D });
  assert.equal(setReadingStatus(book('a', { statut: null }, { possession: 'emprunte', emprunt: { lieu: 'M', depuis: D, rendu: null } }), 'lu', D).lecture.fin, D);
  assert.equal(readOnSite(book('a'), {}, D).lecture.fin, D, 'lu sur place');
});

test('En masse : seules les lectures en cours sont datées ; un volume seul suit la règle', () => {
  const { changed } = applyBulk([book('a', { statut: 'pile' }), book('b', { statut: 'en_cours', debut: '2026-12-01' })], 'statut', 'lu', D);
  assert.deepEqual(changed.map(({ after }) => after.lecture.fin), [null, D]);
  assert.equal(applyBulk([book('a', { statut: 'pile' })], 'statut', 'lu', D).changed[0].after.lecture.fin, D);
});

test('Dater ou retirer la date, sans changer le statut', () => {
  assert.deepEqual(dateReading(book('a', none), D).lecture, { ...none, fin: D });
  assert.deepEqual(dateReading(book('a', { statut: 'lu', debut: '2026-12-01', fin: D }), null).lecture, none);
  const started = book('a', { statut: 'en_cours', debut: D });
  assert.equal(dateReading(started, D), started);
});

test('Lectures douteuses : jour de l\'ajout, lendemain ou trois le même jour ; jamais une lecture suivie', () => {
  const on = (fin, debut = null) => ({ statut: 'lu', debut, fin });
  const old = { dates: { ajout: '2026-01-05T09:00:00Z' } };
  const items = [
    book('ajout', on(D)), book('lendemain', on('2026-12-23')), book('suivie', on(D, '2026-12-02')), book('isolee', on('2026-06-01'), old),
    book('m1', on('2026-03-03'), old), book('m2', on('2026-03-03'), old), book('m3', on('2026-03-03'), old),
    book('emprunt', on(D), { possession: 'emprunte' }), book('autre annee', on('2025-12-22')),
  ];
  assert.deepEqual(doubtfulReadings(items, 2026).map(({ id }) => id), ['lendemain', 'ajout', 'm1', 'm2', 'm3']);
});
