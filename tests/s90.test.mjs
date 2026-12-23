// S90 : Tamponner — fiche de dates du volume (docs/proposition-ressenti.md § 3 B).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPlay, removePlay } from '../js/play.js';
import { markListened, removeListening, removePastReading, repeatReading, setReadingStatus } from '../js/reading.js';
import { slipOf, stampLook, stampsOf } from '../js/stamps.js';

const book = (type = 'livre', more = {}) => ({ id: 'v1', type, possession: 'possede', supports: ['papier'], meta: { titre: 'Titre', auteurs: [] }, ...more });
const words = (item) => stampsOf(item).map(({ word, date }) => `${word} ${date ?? '—'}`);

test('Relecture : un second tampon ; retirer une lecture passée retire son tampon', () => {
  const read = book('livre', { lecture: { statut: 'lu', debut: null, fin: '2025-03-01' } });
  const again = repeatReading(read, '2026-12-23');
  assert.deepEqual(words(again), ['Lu 2025-03-01', 'Lu 2026-12-23']);
  assert.deepEqual(words(removePastReading(again, 0)), ['Lu 2026-12-23']);
});

test('Date inconnue : tampon sans jour, en tête ; aucune date inventée', () => {
  const item = book('livre', { lecture: { statut: 'lu', debut: null, fin: '2026-01-10', passees: [{ statut: 'lu', debut: null, fin: null }] } });
  const [first, second] = stampsOf(item);
  assert.deepEqual([first.word, first.date, second.date], ['Lu', null, '2026-01-10']);
});

test('Mots selon le média ; « Abandonné » tamponné comme les autres ; en cours : rien', () => {
  assert.deepEqual(words(book('film', { lecture: { statut: 'lu', fin: '2026-02-01' } })), ['Vu 2026-02-01']);
  assert.deepEqual(words(book('jeu', { lecture: { statut: 'lu', fin: '2026-02-01' } })), ['Joué 2026-02-01']);
  assert.deepEqual(words(book('livre', { lecture: { statut: 'abandonne', fin: '2026-02-01' } })), ['Abandonné 2026-02-01']);
  assert.deepEqual(stampsOf(setReadingStatus(book(), 'en_cours', '2026-12-23')), []);
  assert.deepEqual(stampsOf(book()), [], 'aucun événement : pas de fiche');
});

test('JdR : une partie, un tampon ; « Mené » sans partie : tampon sans jour ; la partie retirée, l\'état reste', () => {
  const rpg = addPlay(book('jdr'), { date: '2026-05-01', role: 'mene' });
  assert.deepEqual(words(rpg), ['Mené 2026-05-01']);
  assert.deepEqual(words(removePlay(rpg, 0)), ['Mené —']);
  assert.deepEqual(words(book('jdr', { jdr: { etats: ['joue', 'parcouru', 'a_mener'] } })), ['Joué —']);
});

test('Écoutes : une par jour, de la plus ancienne à la plus récente ; un jour retiré disparaît', () => {
  const record = markListened(markListened(markListened(book('album'), '2026-01-01'), '2026-02-01'), '2026-02-01');
  assert.deepEqual(words(record), ['Écouté 2026-01-01', 'Écouté 2026-02-01']);
  assert.deepEqual(words(removeListening(record, '2026-01-01')), ['Écouté 2026-02-01']);
});

test('Dessin stable : il ne dépend que du volume, de la nature et de la date', () => {
  const item = book('livre', { lecture: { statut: 'lu', fin: '2025-03-01' } });
  assert.deepEqual(stampsOf(item), stampsOf(structuredClone(item)));
  assert.deepEqual(stampsOf(repeatReading(item, '2026-12-23'))[0], stampsOf(item)[0], 'un nouveau tampon ne déplace pas l\'ancien');
  for (let day = 1; day <= 28; day += 1) {
    const { tilt, offset, ink } = stampLook('v1', 'lecture-Lu', `2026-01-${String(day).padStart(2, '0')}`);
    assert.ok(Math.abs(tilt) <= 5 && Math.abs(offset) <= 3 && ink >= 0.82 && ink <= 1, `${tilt} ${offset} ${ink}`);
  }
});

test('Aucun total, rien d\'enregistré ; le mot glissé est le dernier passage noté', () => {
  const item = book('livre', { lecture: { statut: 'lu', fin: '2026-03-01' }, suivi: { notes: [{ date: '2026-02-01', page: 12, texte: 'Premier' }, { date: '2026-02-20', page: 80, texte: 'Dernier' }] } });
  const before = JSON.stringify(item);
  const stamps = stampsOf(item);
  assert.equal(JSON.stringify(item), before);
  assert.ok(stamps.every(({ word }) => !/\d/.test(word)), 'aucun nombre dans les mots');
  assert.equal(slipOf(item).texte, 'Dernier');
  assert.equal(slipOf(book()), null);
});
