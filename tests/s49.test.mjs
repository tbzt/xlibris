import test from 'node:test';
import assert from 'node:assert/strict';
import { readingTops, yearStory } from '../js/insights.js';
import { yearStats } from '../js/reading.js';
import { addDays } from '../js/borrow.js';
import { filterItems } from '../js/search.js';

const read = (id, type, fin, meta = {}, rest = {}) => ({ id, type, possession: 'possede', meta: { titre: id, pages: 100, ...meta }, lecture: { statut: 'lu', fin }, ...rest });
const story = (items, year = 2026) => {
  const stats = yearStats(items, year);
  return yearStory(stats, readingTops(stats.titresLus), 2026);
};

test('Bilan raconté : une année vide le dit, sans inventer', () => {
  assert.deepEqual(story([]), ['Aucune lecture terminée en 2026 pour l\'instant.']);
  const started = { id: 'x', type: 'livre', possession: 'possede', meta: { titre: 'x' }, lecture: { statut: 'abandonne', debut: '2026-01-02', fin: '2026-02-02' } };
  assert.deepEqual(story([started]).slice(1), ['1 lecture commencée et 1 abandonnée.']);
  assert.deepEqual(story([], 2025), ['Aucune lecture terminée en 2025.']);
});

test('Bilan raconté : une seule lecture, ni mois ni auteur « le plus »', () => {
  assert.deepEqual(story([read('a', 'bd', '2026-03-02', { auteurs: ['Autrice fictive'] })]), ['En 2026, vous avez terminé 1 BD.', 'En tout, 100 pages.']);
});

test('Bilan raconté : catégories, pages manquantes, mois, auteur, médiathèque', () => {
  const items = [
    read('a', 'bd', '2026-03-02', { auteurs: ['X'] }), read('b', 'bd', '2026-03-09', { auteurs: ['X'] }),
    read('c', 'jdr', '2026-05-01', { pages: null }), read('d', 'livre', '2026-06-01', { auteurs: ['Y'] }, { possession: 'emprunte' }),
  ];
  assert.deepEqual(story(items), [
    'En 2026, vous avez terminé 4 lectures\u00a0: 2 BD, 1 jeu de rôle et 1 livre.',
    'Au moins 300 pages\u00a0: 1 titre n\'a pas de nombre de pages.',
    'Le mois le plus rempli\u00a0: mars, avec 2 lectures.',
    'L\'auteur le plus lu\u00a0: X, 2 titres.',
    '1 titre venait de la médiathèque.',
  ]);
});

test('Bilan raconté : à égalité, aucun mois ni auteur n\'est désigné', () => {
  const items = [
    read('a', 'bd', '2026-03-02', { auteurs: ['X'] }), read('b', 'bd', '2026-03-09', { auteurs: ['X'] }),
    read('c', 'bd', '2026-05-01', { auteurs: ['Y'] }), read('d', 'bd', '2026-05-02', { auteurs: ['Y'] }),
  ];
  assert.deepEqual(story(items), ['En 2026, vous avez terminé 4 BD.', 'En tout, 400 pages.']);
});

test('Filtre « À rendre » : en retard ou bientôt, pas les emprunts rendus ni lointains', () => {
  const today = new Date().toISOString().slice(0, 10);
  const loan = (id, retour, rendu = null) => ({ id, type: 'livre', possession: 'emprunte', supports: [], meta: { titre: id }, emprunt: { lieu: 'M', depuis: '2026-01-01', retour, rendu } });
  const items = [loan('retard', addDays(today, -4)), loan('demain', addDays(today, 1)), loan('loin', addDays(today, 12)), loan('rendu', addDays(today, -4), today), { id: 'moi', type: 'livre', possession: 'possede', supports: [], meta: { titre: 'moi' } }];
  assert.deepEqual(filterItems(items, { emprunt: 'a_rendre' }).map(({ id }) => id), ['retard', 'demain']);
  assert.deepEqual(filterItems(items, { emprunt: 'rendu' }).map(({ id }) => id), ['rendu']);
  assert.deepEqual(filterItems(items, { emprunt: 'chez_moi' }).map(({ id }) => id), ['retard', 'demain', 'loin']);
});
