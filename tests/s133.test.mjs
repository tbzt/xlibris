// La question d'une carte de l'Entretien (S133).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { questionOf } from '../js/question.js';
import { essai } from './outils/collection.mjs';

const comte = essai().items.find(({ meta }) => meta.titre === 'Comte Zéro');
const card = (more = {}, item = comte) => ({ item, lignes: [], problemes: [], champs: [], doublon: null, ...more });
const unsure = (field, kept, other) => ({ ...comte, meta: { ...comte.meta, [field]: kept }, preuves: { [field]: [{ source: 'bnf', valeur: kept }, { source: 'sudoc', valeur: other }] } });
const conflict = (field) => ({ cle: `desaccord:${field}`, sorte: 'desaccord', texte: '', conflict: { field } });
const plain = (text) => text.replaceAll('\u00a0', ' ');

test('Un désaccord court tient dans la question, avec la valeur en place d\'abord', () => {
  assert.equal(plain(questionOf(card({ lignes: [conflict('annee')] }, unsure('annee', 1988, 1992)))), 'Quelle année, 1988 ou 1992 ?');
});
test('Deux longs titres se lisent dans la carte, pas dans la question ; plusieurs désaccords n\'en font qu\'une', () => {
  assert.equal(plain(questionOf(card({ lignes: [conflict('titre')] }, unsure('titre', 'Comte Zéro, roman', 'Count Zero Interrupt')))), 'Quel titre ?');
  assert.equal(plain(questionOf(card({ lignes: [conflict('annee'), conflict('titre')] }))), 'Qui dit vrai ?');
});
test('Un seul champ vide pose sa question, selon ce que c\'est ; plusieurs, une seule', () => {
  assert.deepEqual([['annee'], ['auteurs'], ['annee', 'genre']].map((champs) => plain(questionOf(card({ champs })))), ['Quelle année ?', 'Qui l\'a écrit ?', 'Que manque-t-il ?']);
  assert.equal(plain(questionOf(card({ champs: ['auteurs'] }, { ...comte, type: 'album' }))), 'De qui est ce disque ?');
});
test('Une proposition seule est nommée ; avec autre chose à remplir, la question reste ouverte', () => {
  const lignes = [{ cle: 'trouve:couvertureUrl', sorte: 'trouve', field: 'couvertureUrl' }];
  assert.equal(plain(questionOf(card({ lignes }))), 'Est-ce la bonne couverture ?');
  assert.equal(plain(questionOf(card({ lignes, champs: ['genre'] }))), 'Est-ce juste ?');
});
test('Doublon et versions passent avant le reste', () => {
  assert.equal(plain(questionOf(card({ doublon: { items: [comte, comte] } }))), 'Un doublon ?');
  assert.equal(plain(questionOf(card({ versions: true, champs: ['annee'] }))), 'Deux versions : laquelle garder ?');
});
