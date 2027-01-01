// S198 : corriger une valeur sur place ; un calcul plus court au même résultat. Le collage d'une fiche s'essaie dans le navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { correct, correctable } from '../js/notice-fields.js';
import { personKey } from '../js/names.js';
import { normalize } from '../js/search.js';
import { deduceSystem } from '../js/systems.js';

const book = (given = {}) => ({
  id: 'a', type: 'jdr', possession: 'possede', supports: ['papier'], meta: { titre: 'Essai', auteurs: ['Ada Un', 'Bo Deux'], editeur: 'Maison', annee: 2001 }, ids: {}, lecture: { statut: 'lu' },
  sources: [{ nom: 'bnf', date: '2026-01-01', champs: ['titre', 'editeur', 'annee'] }], ...given,
});

test('une seule valeur change, et elle est dite vôtre', () => {
  const item = book();
  const next = correct(item, 'annee', '2003', '2027-01-01');
  assert.equal(next.meta.annee, 2003);
  assert.deepEqual({ ...next.meta, annee: 0 }, { ...item.meta, annee: 0 });
  assert.equal(next.lecture.statut, 'lu');
  assert.ok(next.sources.find(({ nom }) => nom === 'manuel').champs.includes('annee'));
  assert.equal(item.meta.annee, 2001);
});

test('une saisie illisible est refusée', () => {
  assert.throws(() => correct(book(), 'isbn', '9782000000000', '2027-01-01'), /pas valide/);
  assert.throws(() => correct(book(), 'annee', 'hier', '2027-01-01'));
  assert.throws(() => correct(book(), 'titre', '  ', '2027-01-01'));
});

test('rouvrir une ligne et l\'enregistrer telle quelle ne change aucune valeur', () => {
  const item = book({
    meta: { ...book().meta, serie: 'Suite', tome: '2', gamme: 'Jeu', genre: 'Roman', styles: ['A', 'B'], systeme: 'd20', joueursMin: 2, joueursMax: 4, dureeMin: 30, dureeMax: 60, ageMin: 10, pages: 12, langue: 'fr', prixInitial: { montant: 12.5, devise: 'EUR' } },
    univers: { valeur: 'Monde', deduit: false }, etiquettes: ['un', 'deux'], manuel: { etat: 'bon', emplacement: 'Salon', prixPaye: 9.5 },
  });
  for (const [label, { champ, texte }] of correctable(item, [item])) {
    if (texte == null || texte === '') continue;
    const next = correct(item, champ, String(texte), '2027-01-01');
    for (const part of ['meta', 'univers', 'etiquettes', 'manuel']) assert.deepEqual(next[part], item[part], label);
  }
});

test('les mémoires rendent ce que le calcul donnait', () => {
  for (const text of ['Cœur d’Été', 'ÆTHER', 'x'.repeat(200) + 'É']) assert.equal(normalize(text), normalize(text));
  assert.equal(normalize('Cœur d’Été'), 'coeur d ete');
  assert.equal(personKey('Le Guin, Ursula K.'), 'ursula k le guin');
  assert.equal(personKey('Le Guin, Ursula K.'), 'ursula k le guin');
  assert.equal(personKey(null), '');
  const manual = [{ nom: 'manuel', date: '2026-01-01', champs: ['systeme'] }];
  const one = { ...book(), id: 'x', meta: { titre: 'X', gamme: 'Le Jeu', systeme: 'Maison' }, sources: manual };
  const bare = { ...book(), id: 'y', meta: { titre: 'Y', gamme: 'le jeu' } };
  assert.equal(deduceSystem(bare, [one, bare]).systeme, 'Maison');
  assert.equal(deduceSystem(bare, [bare]), null);
});
