// S77 : un appareil en retard n'efface plus ce qu'il ne connaît pas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KNOWN_READING, carryReading, compareVersions, unknownOf } from '../js/keep.js';
import { applyEdit } from '../js/item-edit.js';
import { overlayItem, readingRecord, splitItem } from '../js/libraries.js';
import { setReadingStatus } from '../js/reading.js';

const full = {
  id: 'a', type: 'jdr', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: 'X', auteurs: ['Y'], pages: 10, editeur: 'Z', tome: '1' }, univers: { valeur: 'U' },
  lecture: { statut: 'en_cours', debut: '2026-01-01', fin: null, passees: [{ statut: 'lu', debut: null, fin: '2025-01-01' }] },
  jdr: { etats: ['mene'], parties: [{ date: '2026-01-01', role: 'mene' }] }, suivi: { page: 3, le: '2026-01-02', notes: [{ date: '2026-01-02', texte: 't' }] }, avis: { note: 3, texte: 'b' },
};
const disc = { id: 'd', type: 'album', possession: 'possede', supports: ['cd'], ids: {}, meta: { titre: 'D' }, ecoute: { prefere: true, derniere: '2026-01-01', passees: ['2025-01-01'] } };
const empty = () => ({ bibliotheque: 'L', item: 'a', lecture: { statut: null, debut: null, fin: null }, etats: [] });

test('Tout champ écrit par cette version est déclaré connu : sinon il ne pourrait plus être retiré', () => {
  for (const item of [full, disc]) {
    const record = readingRecord('L', item, 'x', 'p1234');
    for (const name of Object.keys(record)) assert.ok(KNOWN_READING[''].includes(name), name);
    for (const part of Object.keys(KNOWN_READING).filter(Boolean)) for (const name of Object.keys(record[part] ?? {})) assert.ok(KNOWN_READING[part].includes(name), `${part}.${name}`);
  }
});

test('Un champ futur survit à un changement de statut, à tous les niveaux', () => {
  const previous = { ...readingRecord('L', full, 'x'), avenir: { a: 1 }, lecture: { ...full.lecture, humeur: 'calme' } };
  const item = overlayItem(splitItem(full).shared, previous);
  const next = carryReading(readingRecord('L', { ...setReadingStatus({ ...item, id: 'a' }, 'lu', '2026-02-01'), id: 'a' }, 'y'), previous, empty);
  assert.deepEqual(next.avenir, { a: 1 });
  assert.equal(next.lecture.humeur, 'calme');
  assert.equal(next.lecture.statut, 'lu');
});

test('Un champ connu retiré exprès ne revient pas', () => {
  const previous = readingRecord('L', full, 'x');
  const { avis, ...rest } = full;
  const next = carryReading(readingRecord('L', rest, 'y'), previous, empty);
  assert.equal('avis' in next, false);
  assert.equal('page' in carryReading(readingRecord('L', { ...full, suivi: { notes: full.suivi.notes } }, 'y'), previous, empty).suivi, false);
});

test('Plus rien de connu : effacée, sauf si elle portait autre chose', () => {
  assert.equal(carryReading(null, readingRecord('L', full, 'x'), empty), null);
  assert.equal(carryReading(null, undefined, empty), null);
  assert.deepEqual(carryReading(null, { avenir: 1, avis: { note: 2 } }, empty), { avenir: 1, ...empty() });
});

test('Fiche commune : un champ inconnu traverse « Modifier » et l\'enregistrement', () => {
  const item = { ...full, avenir: 1, meta: { ...full.meta, avenir: 2 }, manuel: { avenir: 3 } };
  const { shared } = splitItem(applyEdit(item, { titre: 'Nouveau' }, '2026-01-01'));
  assert.deepEqual([shared.avenir, shared.meta.avenir, shared.manuel.avenir, shared.meta.titre], [1, 2, 3, 'Nouveau']);
});

test('Versions', () => {
  assert.ok(compareVersions('1.9.0', '1.10.0') < 0);
  assert.ok(compareVersions('2.0.0', '1.99.9') > 0);
  assert.equal(compareVersions('1.61.0', '1.61.0'), 0);
  assert.ok(compareVersions('', '1.0.0') < 0);
  assert.deepEqual(unknownOf(null, []), {});
});
