// S95 : Hors de vos étagères — d'autres livres d'un auteur, d'après Open Library (échantillons réels du 2026-12-23).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { authorToFollow, beyondUrl, languagesFor, wishFromWork, worksBeyond } from '../js/beyond.js';
import { validateItem } from '../js/schema.js';

const sample = (name) => JSON.parse(readFileSync(new URL(`../docs/samples/${name}`, import.meta.url)));
const book = (titre, auteurs, more = {}) => ({ id: titre, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre, auteurs }, lecture: { statut: null }, sources: [], ...more });

test('Une œuvre une seule fois, jamais un titre déjà sur les étagères, la plus éditée d\'abord', () => {
  const works = worksBeyond(sample('openlibrary-author-works.json'), 'Alain Damasio', [book('La Horde du contrevent', ['Alain Damasio'])]);
  assert.deepEqual(works.map(({ titre }) => titre), ['La zone du dehors', 'Aucun souvenir assez solide', 'Scarlett et Novak', 'Les Furtifs', 'Le dehors de toute chose']);
  assert.ok(!works.some(({ titre }) => /horde/i.test(titre)), 'déjà possédé');
  assert.equal(new Set(works.map(({ titre }) => titre.toLowerCase())).size, works.length, 'pas de doublon');
  assert.equal(works.find(({ titre }) => titre === 'Aucun souvenir assez solide').annee, 2014, 'titre en capitales écarté, année la plus ancienne');
  assert.ok(works.every(({ url }) => url.startsWith('https://openlibrary.org/works/')));
});

test('L\'auteur doit être le premier nom : ni homonyme ni anthologie', () => {
  const works = worksBeyond(sample('openlibrary-author-namesakes.json'), 'Jean Ray', [book('Malpertuis', ['Jean Ray'])]);
  assert.ok(works.every(({ auteurs }) => auteurs[0] === 'Jean Ray'));
  assert.ok(!works.some(({ titre }) => /Eskimo|Antología|Stitchery|Money Manager/i.test(titre)), 'Dorothy Jean Ray, Borges, Jean Ray Laury, un Jean Ray anglais');
});

test('La requête retenue : nom exact, en français quand on n\'a de lui que du français', () => {
  assert.equal(decodeURIComponent(new URL(beyondUrl('Jean Ray')).searchParams.get('q')), 'author:"Jean Ray" language:fre');
  assert.equal(new URL(beyondUrl('Ursula K. Le Guin', new Set(['fre', 'eng']))).searchParams.get('q'), 'author:"Ursula K. Le Guin"');
  assert.deepEqual([...languagesFor('Ursula K Le Guin', [book('The Dispossessed', ['Ursula K. Le Guin'], { meta: { titre: 'The Dispossessed', auteurs: ['Ursula K. Le Guin'], langue: 'en' } })])], ['fre', 'eng']);
  const works = worksBeyond(sample('openlibrary-author-french.json'), 'Jean Ray', [book('Malpertuis', ['Jean Ray'])]);
  assert.ok(works.length === 5 && works.some(({ titre }) => titre === 'Les contes noirs du golf'));
});

test('Seuls les volumes d\'un type décrit, avec un auteur non déduit, ouvrent la recherche', () => {
  assert.equal(authorToFollow(book('X', ['Alain Damasio'])), 'Alain Damasio');
  assert.equal(authorToFollow({ ...book('X', ['Artiste']), type: 'album' }), null);
  assert.equal(authorToFollow(book('X', [])), null);
  assert.equal(authorToFollow(book('X', ['Quelqu\'un'], { sources: [{ nom: 'deduction', date: '2026-12-01', champs: ['auteurs'], deduit: true }] })), null);
});

test('En wishlist : une fiche valide qui dit sa provenance et garde le lien de l\'œuvre', () => {
  const [work] = worksBeyond(sample('openlibrary-author-works.json'), 'Alain Damasio', []);
  const wish = wishFromWork(work, book('La Horde du contrevent', ['Alain Damasio']), '2026-12-23');
  assert.deepEqual(validateItem({ ...wish, id: 'nouveau' }), []);
  assert.equal(wish.possession, 'wishlist');
  assert.deepEqual(wish.sources, [{ nom: 'openlibrary', date: '2026-12-23', champs: Object.keys(wish.meta) }]);
  assert.equal(wish.souhait.lien, work.url);
});
