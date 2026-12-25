// S113 : l'Entretien se souvient — une recherche par volume, « Plus tard », « Laisser tel quel », « Mis de côté ».
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCompletion, findingOf, markSearched, toSearch, withFinding, withoutFinding } from '../js/completion.js';
import { diagnose, markNormal, unmarkNormal } from '../js/diagnosis.js';
import { applyEdit } from '../js/item-edit.js';
import { validateItem } from '../js/schema.js';
import { cleanUpkeep, findingKey, isLeft, isPostponed, justSearched, leaveAsIs, mergeUpkeep, postpone, refuseGenre, resume, setAside, upkeepPatch } from '../js/upkeep.js';

const D = '2026-12-25';
const book = (id, meta = {}, extra = {}) => ({
  id, type: 'livre', possession: 'possede', supports: ['papier'], ids: { isbn: '9782253033134' }, meta: { titre: 'Le Phare', ...meta }, sources: [], lecture: { statut: null }, ...extra,
});
const ids = (items) => items.map(({ id }) => id);

test('Une seule recherche par volume, pour tout ce qui lui manque', () => {
  const full = { auteurs: ['A'], editeur: 'E', annee: 2000, couvertureUrl: 'https://e.org/c.jpg' };
  assert.deepEqual(ids(toSearch([book('vide'), book('genre', full), book('complet', { ...full, genre: 'Roman' }), book('sans code', {}, { ids: {} })], D)), ['vide', 'genre']);
  assert.deepEqual(ids(toSearch([book('bd', { ...full, genre: 'x' }, { type: 'bd' })], D)), ['bd'], 'série absente');
});

test('Cherché, même complété en partie : pas avant six mois ; une panne : sept jours', () => {
  const partial = withoutFinding(applyCompletion(markSearched(book('a'), 'tout', D), { fields: { editeur: 'E' }, sources: [{ nom: 'bnf', date: D, champs: ['editeur'] }] }));
  assert.equal(partial.meta.editeur, 'E');
  assert.deepEqual(toSearch([partial], '2027-03-01'), []);
  assert.deepEqual(ids(toSearch([partial], '2027-07-01')), ['a']);
  assert.deepEqual([justSearched(partial, '2027-01-23'), justSearched(partial, '2027-01-24'), justSearched(book('x'), D)], [true, false, false], 'ne revient pas aussitôt en carte');
  const down = markSearched(book('b'), 'panne', D);
  assert.deepEqual(toSearch([down], '2026-12-30'), []);
  assert.deepEqual(ids(toSearch([down], '2027-01-02')), ['b']);
  assert.deepEqual(toSearch([markNormal(book('c'), 'incomplet', D)], D), [], 'laissé incomplet exprès');
});

test('La réponse attend sur la fiche ; rempli ou refusé entre-temps, le champ n\'est plus proposé', () => {
  const item = withFinding(book('a'), { fields: { editeur: 'E', annee: 1999 }, sources: [{ nom: 'bnf', date: D, champs: ['editeur', 'annee'] }] }, D);
  assert.deepEqual(validateItem(item), []);
  assert.deepEqual(toSearch([item], D), [], 'une réponse attend déjà');
  assert.deepEqual(diagnose([item]), [], 'ni « introuvable »');
  assert.deepEqual(findingOf(item).fields, { editeur: 'E', annee: 1999 });
  assert.deepEqual(findingOf({ ...item, meta: { ...item.meta, editeur: 'Autre' } }).fields, { annee: 1999 });
  const memory = leaveAsIs(null, findingKey('a', 'annee', 1999), { id: 'a', texte: 'année : 1999' }, D);
  const refused = (field, value) => isLeft(memory, findingKey('a', field, value));
  assert.deepEqual(findingOf(item, refused).fields, { editeur: 'E' });
  assert.equal(refused('annee', 2001), false, 'une autre valeur sera proposée');
});

test('Un code corrigé appelle une nouvelle recherche ; un autre champ, non', () => {
  const item = withFinding(markSearched(book('a'), 'tout', D), { fields: { annee: 1999 }, sources: [] }, D);
  const fixed = applyEdit(item, { isbn: '9782070360024' }, D);
  assert.deepEqual([fixed.recherches, fixed.trouve], [undefined, undefined]);
  assert.deepEqual(applyEdit(item, { editeur: 'E' }, D).recherches, { tout: D });
});

test('« Plus tard » : trente jours, et les délais passés s\'oublient', () => {
  const memory = postpone(refuseGenre(null, 'z', 'Roman'), ['a', 'b'], D);
  assert.equal(memory.plusTard.a, '2027-01-24');
  assert.equal(isPostponed(memory, 'a', '2027-01-23'), true);
  assert.equal(isPostponed(memory, 'a', '2027-01-24'), false);
  assert.deepEqual(postpone(memory, ['c'], '2027-02-01').plusTard, { c: '2027-03-03' });
  assert.deepEqual(refuseGenre(memory, 'a', 'Essai').plusTard, memory.plusTard, 'refuser un genre ne perd pas le reste');
});

test('« Mis de côté » : tout s\'y retrouve et tout se reprend', () => {
  const items = [markNormal(book('a'), 'code', D), book('b', {}, { manuel: { doublonVu: true } })];
  let memory = postpone(refuseGenre(null, 'a', 'Roman'), ['b', 'ailleurs'], D);
  memory = leaveAsIs(memory, 'valeur:a', { id: 'a', texte: 'sans estimation' }, D);
  memory = leaveAsIs(memory, 'serie:bd~x', { texte: 'tomes' }, D);
  const list = setAside(memory, items, D);
  assert.deepEqual(list.map(({ sorte }) => sorte), ['plusTard', 'laisse', 'laisse', 'refus', 'normal', 'voulu']);
  for (const entry of list.slice(0, 4)) memory = resume(memory, entry);
  assert.deepEqual(memory, { refus: {}, plusTard: { ailleurs: '2027-01-24' } }, 'le volume d\'une autre bibliothèque garde son choix');
  assert.equal(unmarkNormal(items[0], 'code').verifie, undefined);
});

test('Lue, réunie, écrite par différence', () => {
  assert.deepEqual(cleanUpkeep({ laisses: { x: 3, y: { id: 'a', le: 'hier', texte: '' } }, plusTard: { a: 'demain' } }), { refus: {} });
  const here = postpone(null, ['a'], D);
  const other = leaveAsIs(postpone(null, ['a', 'b'], '2026-12-01'), 'k', { id: 'a', texte: 't' }, D);
  assert.deepEqual(mergeUpkeep(here, other), { refus: {}, laisses: { k: { id: 'a', le: D, texte: 't' } }, plusTard: { a: '2027-01-24', b: '2026-12-31' } });
  assert.deepEqual(upkeepPatch(here, postpone(here, ['b'], D), 'X'), { plusTard: { b: '2027-01-24' } });
  assert.deepEqual(upkeepPatch(here, { refus: {} }, 'X'), { plusTard: { a: 'X' } });
  assert.equal(upkeepPatch(undefined, { refus: {} }, 'X'), null);
});
