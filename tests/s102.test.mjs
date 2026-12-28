// S102 : les gammes dans l'archipel — un jeu de rôle sans genre dans l'île de sa gamme, partagée par deux volumes au moins.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archipelago, islandsOf } from '../js/drift.js';
import { surveyCollection, surveyText } from '../js/map-survey.js';

const jdr = (id, gamme, meta = {}, more = {}) => ({ id, type: 'jdr', possession: 'possede', supports: ['papier'], sources: [], lecture: { statut: null }, meta: { titre: id, auteurs: [], ...(gamme ? { gamme } : {}), ...meta }, ...more });

const shelf = [
  jdr('c1', 'L\'Appel de Cthulhu', { auteurs: ['Sandy Petersen'] }), jdr('c2', 'L\'Appel de Cthulhu'), jdr('c3', 'Appel de Cthulhu'),
  jdr('n1', 'Nephilim'), jdr('n2', 'Nephilim', { auteurs: ['Sandy Petersen'] }),
  jdr('s1', 'Seul dans sa gamme'), jdr('x1', null),
  jdr('g1', 'Nephilim', { genre: 'Fantastique' }),
  jdr('d1', 'Nephilim', {}, { sources: [], champs: {} }),
];

test('Une île par gamme partagée, au nom le plus fréquent ; seul dans sa gamme ou sans gamme : l\'île de catégorie', () => {
  const { islands, links } = islandsOf(shelf);
  assert.deepEqual(islands.map(({ nom, gamme, categorie, items }) => `${nom}${gamme ? ' (gamme)' : ''}${categorie ? ' (catégorie)' : ''} ${items.map(({ id }) => id).join(',')}`), [
    'Nephilim (gamme) d1,g1,n1,n2', // S118 : g1 a un genre, et reste dans sa gamme
    'L\'Appel de Cthulhu (gamme) c1,c2,c3', // S138 : l'article ne compte plus, « Appel » et « L'Appel » se suivent
    'Jeux de rôle (catégorie) s1,x1',
  ]);
  assert.deepEqual(links.map(({ auteurs }) => auteurs.map(({ nom }) => nom)), [['Sandy Petersen']], 'deux gammes reliées par leur auteur');
});

test('Une gamme déduite ne fait pas d\'île', () => {
  const deduced = [jdr('a', 'Deduite', {}, { sources: [{ nom: 'essai', champs: ['gamme'], deduit: true }] }), jdr('b', 'Deduite', {}, { sources: [{ nom: 'essai', champs: ['gamme'], deduit: true }] })];
  const { islands } = islandsOf(deduced);
  assert.ok(!islands.some(({ gamme }) => gamme));
});

test('La carte et le relevé portent la marque de gamme', () => {
  assert.ok(archipelago(shelf).islands.find(({ nom }) => nom === 'Nephilim').gamme);
  const { carte } = surveyCollection(shelf);
  assert.deepEqual([carte.gammes, carte.volumesEnGamme, carte.jdrSansGamme, carte.categories, carte.genres], [2, 7, 2, 1, 0]);
  assert.match(surveyText(surveyCollection(shelf)), /2 de gamme \(7 volumes\) ; 2 jeux de rôle dans l'île de catégorie/);
  assert.match(surveyText(surveyCollection(shelf)), /Plus grandes îles : Nephilim \(gamme\) 4/);
});
