// S109 : le ruban — seulement pour un livre en cours aux pages sûres ; les passages notés en repères.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noteProgress, ribbonOf, ribbonText } from '../js/progress.js';

const book = (more = {}, meta = {}) => ({ id: 'a', type: 'livre', supports: ['papier'], sources: [], lecture: { statut: 'en_cours' }, meta: { titre: 'A', pages: 518, ...meta }, ...more });

test('Un livre papier en cours aux pages connues : un ruban, la page notée, les passages en repères', () => {
  assert.deepEqual(ribbonOf(book()), { max: 518, value: null, marks: [] });
  const item = book({ suivi: { page: 212, le: '2026-12-24', notes: [{ date: '2026-12-20', page: 90, texte: 'x' }, { date: '2026-12-21', texte: 'sans page' }, { date: '2026-12-22', page: 90, texte: 'y' }, { date: '2026-12-23', page: 40, texte: 'z' }] } });
  assert.deepEqual(ribbonOf(item), { max: 518, value: 212, marks: [40, 90] });
});

test('Pas de ruban : pas en cours, numérique, pages inconnues ou déduites, page au-delà du total', () => {
  assert.equal(ribbonOf(book({ lecture: { statut: 'pile' } })), null);
  assert.equal(ribbonOf(book({ supports: ['numerique'] })), null);
  assert.equal(ribbonOf(book({}, { pages: null })), null);
  assert.equal(ribbonOf(book({ sources: [{ nom: 'Déduit', champs: ['pages'], deduit: true }] })), null);
  assert.equal(ribbonOf(book({ suivi: { page: 600, le: '2026-12-24' } })), null);
  assert.equal(ribbonOf(book({ type: 'cd' })), null);
});

test('Le ruban écrit comme le champ « Page » ; son texte, sans pourcentage', () => {
  const next = noteProgress(book(), { place: '213' }, '2026-12-24');
  assert.deepEqual(next.suivi, { page: 213, le: '2026-12-24' });
  assert.equal(ribbonText(213, 518), 'page 213 sur 518');
  assert.equal(ribbonText(null, 518), 'Pas encore de signet');
});
