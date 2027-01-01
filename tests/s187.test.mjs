// S187 : titres sans ponctuation, résumés à part des notes, lots d'une fiche, fiche saisie à la main.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packOperations } from '../js/batches.js';
import { applyEdit } from '../js/item-edit.js';
import { photoSources } from '../js/page-text.js';
import { changesBetween } from '../js/revision.js';
import { validateItem } from '../js/schema.js';
import { searchItems } from '../js/search.js';
import { ownNotes, resumeOf, withResumeApart } from '../js/summary.js';
import { verdictByTitle } from '../js/verify.js';

const volume = (id, titre, meta = {}, values = {}) => ({ id, type: 'comics', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre, ...meta }, sources: [], ...values });
const ask = (items, text) => verdictByTitle([{ library: { id: 'a', nom: 'A' }, items }], text);

test('Vérifier trouve un titre tapé sans sa ponctuation', () => {
  const items = [volume('s', 'Spider-Man', { tome: '1' }), volume('x', 'X-Men', { tome: '2' }), volume('m', 'L\'Étranger'), volume('o', 'L\'Île au trésor')];
  for (const [text, id] of [['spiderman 1', 's'], ['Spider-Man 1', 's'], ['spider man 1', 's'], ['xmen 2', 'x'], ['letranger', 'm'], ['lile au tresor', 'o']]) {
    assert.deepEqual(ask(items, text).found.map(({ item }) => item.id), [id], text);
  }
  assert.equal(ask(items, 'spiderman 9').kind, 'absent', 'le tome compte toujours');
});

test('… sans reconnaître un morceau de mot, ni un article élidé', () => {
  const items = [volume('a', 'L\'Une et l\'Autre'), volume('b', 'Spider-Manifeste')];
  assert.equal(ask(items, 'lune').kind, 'absent');
  assert.equal(ask(items, 'spiderman').kind, 'absent');
});

const old = volume('j', 'Brume', {}, { type: 'jdr', manuel: { notes: 'Un train traverse la brume. Entraînement.', etat: 'bon' }, sources: [{ nom: 'philibert', date: '2026-12-20', champs: ['titre', 'notes'] }] });

test('Un texte venu d\'une source est un résumé ; une note à soi reste une note', () => {
  assert.deepEqual([resumeOf(old), ownNotes(old)], [old.manuel.notes, '']);
  const mine = { ...old, sources: [] };
  assert.deepEqual([resumeOf(mine), ownNotes(mine)], ['', old.manuel.notes]);
  const retouched = { ...old, sources: [...old.sources, { nom: 'manuel', date: '2026-12-21', champs: ['notes'] }] };
  assert.equal(ownNotes(retouched), old.manuel.notes, 'retouché, il est à vous');
  const apart = withResumeApart(old);
  assert.deepEqual([apart.resume, apart.manuel, apart.sources[0].champs], [old.manuel.notes, { etat: 'bon' }, ['titre', 'resume']]);
  assert.equal(withResumeApart(apart), apart);
  assert.deepEqual(validateItem(apart), validateItem(old));
});

test('Modifier : écrire une note ne touche pas au résumé, qui change de place sans se perdre', () => {
  const next = applyEdit(old, { notes: 'Dédicacé', resume: resumeOf(old) }, '2027-01-01');
  assert.deepEqual([next.resume, next.manuel.notes], [old.manuel.notes, 'Dédicacé']);
  assert.ok(!next.sources.some(({ nom }) => nom === 'manuel'), 'le résumé inchangé reste à sa source');
  assert.deepEqual(Object.keys(changesBetween(old, next)).sort(), ['manuel.notes', 'resume', 'sources']);
  assert.ok(applyEdit(old, { notes: '', resume: 'Autre' }, '2027-01-01').sources.find(({ nom }) => nom === 'manuel').champs.includes('resume'));
  assert.equal(applyEdit(old, { titre: 'Brumes' }, '2027-01-01').manuel.notes, old.manuel.notes, 'un autre geste ne le déplace pas');
});

test('La Collection cherche dans les notes et les résumés séparément, par mots entiers dans les résumés', () => {
  const noted = volume('n', 'Autre', {}, { manuel: { notes: 'lu dans le train' } });
  const other = volume('e', 'Encore', {}, { resume: 'Entraînement intensif.' });
  const found = (options) => searchItems([old, noted, other], { query: 'train' }, options).map(({ id }) => id);
  assert.deepEqual(found(), []);
  assert.deepEqual(found({ notes: true }), ['n']);
  assert.deepEqual(found({ notes: true, resumes: true }), ['j', 'n']);
});

test('Une fiche modifiée a son propre lot, les autres opérations restent groupées et en ordre', () => {
  const op = (name, alone = false) => Object.assign(() => name, alone ? { recreate: () => {} } : {});
  const lots = packOperations([op('a'), op('b'), op('c', true), op('d'), op('e'), op('f', true)], { alone: ({ recreate }) => Boolean(recreate) });
  assert.deepEqual(lots.map((lot) => lot.map((operation) => operation())), [['a', 'b'], ['c'], ['d', 'e'], ['f']]);
});

test('Ce qui est saisi à la main le dit', () => {
  assert.deepEqual(photoSources({}, { titre: 'Zine', auteurs: 'Léa', editeur: '', annee: '1998', serie: '', tome: '2' }, '2027-01-01'), [{ nom: 'manuel', date: '2027-01-01', champs: ['auteurs', 'annee', 'tome'] }]);
});
