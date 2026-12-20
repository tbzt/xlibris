// S30 : disques rangés par artiste (sans article en tête), puis par année.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artistSortName, compareItems } from '../js/spine.js';

const disc = (id, artiste, annee) => ({ id, type: 'album', supports: ['cd'], meta: { titre: id, auteurs: artiste ? [artiste] : [], annee } });

test('Disques : artiste A → Z sans article, puis année ; sans artiste à la fin', () => {
  const discs = [
    disc('heroes', 'David Bowie', 1977), disc('abbey', 'The Beatles', 1969), disc('ziggy', 'David Bowie', 1972),
    disc('marcia', 'Les Rita Mitsouko', 1988), disc('inconnu', null, 2000), disc('help', 'The Beatles', 1965), disc('moon', 'Air', 1998),
  ];
  assert.deepEqual(discs.sort(compareItems).map(({ id }) => id), ['moon', 'help', 'abbey', 'ziggy', 'heroes', 'marcia', 'inconnu']);
});

test('Nom de classement : articles retirés seulement devant un mot', () => {
  assert.deepEqual(['The Beatles', 'Les Rita Mitsouko', 'L’Impératrice', "L'Impératrice", 'La Femme', 'Theo', 'Lescop', 'The', 'The The']
    .map(artistSortName), ['Beatles', 'Rita Mitsouko', 'Impératrice', 'Impératrice', 'Femme', 'Theo', 'Lescop', 'The', 'The']);
});

test('Livres inchangés : série, puis tome', () => {
  const book = (id, serie, tome) => ({ id, type: 'bd', meta: { titre: id, serie, tome } });
  assert.deepEqual([book('b', 'Blake', '2'), book('a', 'Blake', '1'), book('c', 'Astérix', '3')].sort(compareItems).map(({ id }) => id), ['c', 'a', 'b']);
});
