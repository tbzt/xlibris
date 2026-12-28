// S100 : le rivage et la carte entière — les volumes sans genre rangés par catégorie, le rivage aux seuls livres.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHORE, archipelago, categoryIsland, islandsOf } from '../js/drift.js';

const vol = (id, type, meta = {}) => ({ id, type, possession: 'possede', supports: ['papier'], sources: [], lecture: { statut: null }, meta: { titre: id, auteurs: [], ...meta } });

test('Sans genre : une BD, un jeu de rôle, un disque sans style vont dans l\'île de leur catégorie ; un livre reste sur le rivage', () => {
  assert.deepEqual(categoryIsland(vol('a', 'bd')), { id: '§bd', nom: 'Bandes dessinées' });
  assert.deepEqual(categoryIsland(vol('b', 'jdr')), { id: '§jdr', nom: 'Jeux de rôle' });
  assert.equal(categoryIsland(vol('c', 'livre')), null);
  const { islands } = islandsOf([
    vol('bd1', 'bd'), vol('bd2', 'bd', { auteurs: ['Moebius'] }), vol('bd3', 'bd', { genre: 'Science-fiction' }),
    vol('j1', 'jdr'), vol('l1', 'livre'), vol('l2', 'livre', { genre: 'Science-fiction', auteurs: ['Moebius'] }),
    vol('d1', 'album'), vol('d2', 'album', { styles: ['Krautrock'] }),
  ]);
  assert.deepEqual(islands.map(({ nom, categorie, items }) => `${nom}${categorie ? ' (catégorie)' : ''} ${items.map(({ id }) => id).join(',')}`), [
    'Albums (catégorie) d1,d2', // S103 : un style que nul autre disque ne porte, sans genre : l'île de catégorie
    'Bandes dessinées (catégorie) bd1,bd2',
    'Science-fiction l2,bd3', // S138 : par catégorie d'abord
    'Jeux de rôle (catégorie) j1',
    `${SHORE} l1`,
  ]);
});

test('Une île de catégorie se relie aux autres par ses auteurs, comme une île de genre', () => {
  const { links } = islandsOf([vol('bd', 'bd', { auteurs: ['Moebius'] }), vol('sf', 'livre', { genre: 'Science-fiction', auteurs: ['Moebius'] })]);
  assert.deepEqual(links.map(({ a, b, auteurs }) => `${a}|${b}|${auteurs.map(({ nom }) => nom)}`), ['science-fiction|§bd|Moebius']);
});

test('La carte porte la marque de catégorie jusqu\'à la vue', () => {
  const map = archipelago([vol('bd1', 'bd'), vol('l1', 'livre', { genre: 'Roman' })]);
  assert.deepEqual(map.islands.map(({ nom, categorie }) => [nom, categorie]), [['Bandes dessinées', true], ['Roman', false]]);
});
