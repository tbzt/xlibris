// S98 : le cercle et vos envies — sa wishlist et ses séries d'abord, sur l'appareil.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commonSentence, commonIsles, fromTheirShelves, genreKey, tomesText } from '../js/common-isles.js';

const mine = (titre, meta = {}, ids = {}, possession = 'possede') => ({ id: titre, type: 'bd', possession, supports: ['papier'], meta: { titre, auteurs: [], ...meta }, ids, sources: [] });
const theirs = (titre, more = {}) => ({ id: `ami-${titre}`, type: 'bd', titre, ...more });

const shelf = [
  mine('Blacksad', { serie: 'Blacksad', tome: '1', auteurs: ['Juan Díaz Canales'], genre: 'Policier' }),
  mine('Blacksad', { serie: 'Blacksad', tome: '2', auteurs: ['Juan Díaz Canales'], genre: 'Policier' }),
  mine('Blacksad', { serie: 'Blacksad', tome: '3', auteurs: ['Juan Díaz Canales'], genre: 'Policier' }),
  mine('Livre de base', { gamme: 'L\'Appel de Cthulhu', auteurs: ['Sandy Petersen'] }),
  mine('Maigret', { auteurs: ['Georges Simenon'], genre: 'Policier' }),
];
const wished = [mine('Le Garage hermétique', { auteurs: ['Moebius'] }, { isbn: '9782731600001' }, 'wishlist')];
const friend = [
  theirs('Le Garage hermétique', { code: '978-2-7316-0000-1', auteurs: ['Moebius'] }),
  theirs('Blacksad', { serie: 'Blacksad', tome: '4', auteurs: ['Juan Díaz Canales'], genre: 'Policier' }),
  theirs('Blacksad', { serie: 'Blacksad', tome: '2', auteurs: ['Juan Díaz Canales'], genre: 'Policier' }),
  theirs('Les Contrées du rêve', { gamme: 'L\'Appel de Cthulhu' }),
  theirs('Pietr le Letton', { auteurs: ['Georges Simenon'], genre: 'Policier' }),
  theirs('Le Dahlia noir', { auteurs: ['James Ellroy'], genre: 'policier' }),
  theirs('Envie', { auteurs: ['Moebius'], voulu: true }),
];

test('Sa wishlist d\'abord, puis le tome qui manque, la gamme, l\'auteur, le genre ; jamais un tome qu\'on a', () => {
  assert.deepEqual(fromTheirShelves(shelf, friend, { wished }).map(({ volume, raison, sorte }) => `${sorte} | ${volume.titre}${volume.tome ? ` ${volume.tome}` : ''} — ${raison}`), [
    'envie | Le Garage hermétique — Dans votre wishlist',
    'serie | Blacksad 4 — Tome 4 de Blacksad ; vous avez les tomes 1 à 3',
    'gamme | Les Contrées du rêve — Gamme L\'Appel de Cthulhu, dont vous avez un volume',
    'auteur | Pietr le Letton — De Georges Simenon, dont vous avez un volume',
    'genre | Le Dahlia noir — policier, une de vos îles',
  ]);
});

test('Sans wishlist donnée, le même volume a sa raison ordinaire (ou aucune)', () => {
  assert.ok(!fromTheirShelves(shelf, friend).some(({ sorte }) => sorte === 'envie'));
});

test('La limite ne coupe jamais ce qu\'on cherche', () => {
  const found = fromTheirShelves(shelf, friend, { wished, limit: 1 });
  assert.deepEqual(found.map(({ sorte }) => sorte), ['envie', 'serie']);
});

test('Les tomes dits en mots', () => {
  assert.equal(tomesText(['2']), 'le tome 2');
  assert.equal(tomesText(['3', '1', '2']), 'les tomes 1 à 3');
  assert.equal(tomesText(['1', '2', '5']), 'les tomes 1, 2 et 5');
  assert.equal(tomesText(['1', '3', '5', '7', '9', '11']), '6 tomes');
  assert.equal(tomesText(['HS', '1']), 'les tomes 1 et HS');
});

test('L\'île choisie retrouve ses volumes sans casse ni accents ; la phrase de tête est neutre', () => {
  const isle = commonIsles(shelf, friend).find(({ nom }) => nom === 'Policier');
  assert.equal(friend.filter(({ genre }) => genreKey(genre) === isle.id).length, 4);
  assert.match(commonSentence([{ moi: 1, ami: 0 }, { moi: 1, ami: 1 }], 'Camille'), /1 à vous seulement/);
});
