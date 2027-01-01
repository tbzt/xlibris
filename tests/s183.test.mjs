// Liste des rôles élargie (S183) : rôles d'un livre de jeu de rôle, autres écritures d'un même rôle, message qui nomme le mot refusé.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyEdit } from '../js/item-edit.js';
import { ROLES, ROLE_WORDS, othersText, parseOthers } from '../js/roles.js';
import { validateItem } from '../js/schema.js';

const GIVEN = 'Ekaterina Burmak (illustration de couverture) ; Hazem Ameen (illustrations intérieures) ; Ekaterina Burmak (illustrations intérieures) ; Hazem Ameen (illustrateur) ; Josh Vogt (éditeur)';
const item = { id: 'x', type: 'jdr', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: 'Un jeu', auteurs: ['Ana Vell'] }, sources: [] };

test('Un générique recopié : rôles ramenés à la liste, doublons retirés, aller et retour', () => {
  const next = applyEdit(item, { autres: GIVEN }, '2027-01-01');
  assert.deepEqual(validateItem(next), []);
  const text = othersText(next);
  assert.equal(text, 'Hazem Ameen (illustrateur) ; Ekaterina Burmak (illustrateur) ; Ekaterina Burmak (illustrateur de couverture) ; Josh Vogt (responsable éditorial)');
  assert.equal(othersText(applyEdit(item, { autres: text }, '2027-01-01')), text);
  assert.deepEqual(next.meta.auteurs, ['Ana Vell']);
});

test('Chaque rôle de la liste se relit tel qu\'il s\'écrit, même au pluriel ; aucune autre écriture ne le détourne', () => {
  for (const [role, { mot }] of Object.entries(ROLES)) for (const word of [mot, mot.toUpperCase(), `${mot}s`, role]) assert.equal(parseOthers(`A (${word})`)[0].role, role, word);
  assert.equal(new Set(ROLE_WORDS).size, ROLE_WORDS.length);
});

test('Hors de la liste : le message nomme le mot et donne les rôles', () => {
  assert.throws(() => parseOthers('Ana Vell (magicienne)'), /« magicienne » \(Ana Vell\).*maquettiste/);
});
