// S117 : trancher un désaccord.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answersOf, choicesOf, draftFrom, parseChoice, proposersOf, settleAll, usedSources } from '../js/choices.js';
import { disagreements, evidence, fieldState } from '../js/evidence.js';

const D = '2026-12-25';
const pick = (meta) => ({ fields: { meta } });
const build = (sources = [{ nom: 'bnf', date: D, champs: ['titre', 'annee', 'editeur', 'couvertureUrl'] }]) => {
  const item = { id: 'a', type: 'roman', ids: {}, meta: { titre: 'Nana', annee: 2000, editeur: 'Gallimard', couvertureUrl: 'https://bnf/1' }, sources };
  return { ...item, ...evidence({
    bnf: pick(item.meta), googlebooks: pick({ titre: 'Nana', annee: 1968, editeur: 'Gallimard' }),
    openlibrary: pick({ titre: 'Nana', annee: 1969, editeur: 'Pocket', couvertureUrl: 'https://ol/1' }),
  }, item, D) };
};

test('La valeur en place d\'abord, avec sa source et celles qui la confirment ; deux années voisines restent deux choix', () => {
  const [editeur, annee, cover] = choicesOf(build());
  assert.deepEqual(editeur.options, [
    { valeur: 'Gallimard', sources: ['bnf'], confirme: ['googlebooks'], enPlace: true }, { valeur: 'Pocket', sources: ['openlibrary'], confirme: [], enPlace: false }]);
  assert.deepEqual(annee.options.map(({ valeur, sources }) => [valeur, sources]), [[2000, ['bnf']], [1968, ['googlebooks']], [1969, ['openlibrary']]]);
  assert.deepEqual([cover.field, cover.options.map(({ valeur }) => valeur)], ['couvertureUrl', ['https://bnf/1', 'https://ol/1']]);
  assert.deepEqual(choicesOf({ ...build(), manuel: { photoCouverture: true } }).map(({ field }) => field), ['editeur', 'annee'], 'votre photo n\'est pas remise en cause');
});

test('Une origine non notée ne passe pas pour une saisie', () => {
  const item = build([{ nom: 'bnf', date: D, champs: ['titre'] }]);
  assert.deepEqual(choicesOf(item)[0].options[0].sources, []);
  assert.deepEqual(usedSources(item), [{ nom: 'bnf', champs: ['titre'] }, { nom: null, champs: ['editeur', 'annee', 'couvertureUrl'] }]);
});

test('Tout prendre à une source, corriger, enregistrer', () => {
  const item = build();
  const choices = choicesOf(item);
  assert.deepEqual(proposersOf(choices), ['openlibrary', 'googlebooks']);
  assert.deepEqual(answersOf(choices, draftFrom(choices, 'googlebooks')), { editeur: 'Gallimard', annee: 1968 }, 'là où elle ne dit rien d\'autre, la valeur en place');
  const answers = answersOf(choices, { ...draftFrom(choices, 'openlibrary'), annee: { autre: ' 1971 ' } });
  assert.deepEqual(answers, { editeur: 'Pocket', annee: 1971, couvertureUrl: 'https://ol/1' });
  const next = settleAll(item, answers, D);
  assert.deepEqual([next.meta.annee, next.meta.editeur, disagreements(next)], [1971, 'Pocket', []]);
  assert.deepEqual([fieldState(next, 'annee'), fieldState(next, 'editeur')], ['corrige', 'choisi']);
});

test('Sans réponse : confirmé dans l\'Entretien et la fiche, laissé ouvert au Scanner ; une couverture gardée ne s\'écrit pas', () => {
  const choices = choicesOf(build());
  assert.deepEqual(answersOf(choices, {}), { editeur: 'Gallimard', annee: 2000 });
  assert.deepEqual(answersOf(choices, {}, { tout: false }), {});
  assert.deepEqual(answersOf(choices, draftFrom(choices), { tout: false }), { editeur: 'Gallimard', annee: 2000 });
});

test('Autre valeur : lue selon le champ, refusée en clair', () => {
  assert.deepEqual(parseChoice('auteurs', 'Zola, Hugo'), ['Zola', 'Hugo']);
  assert.equal(parseChoice('pages', '320'), 320);
  assert.throws(() => parseChoice('annee', 'vers 1900'), /Année.*nombre/);
  assert.throws(() => parseChoice('titre', '  '), /Titre.*écrivez/);
});
