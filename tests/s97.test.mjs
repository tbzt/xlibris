// S97 : nos îles communes — son archipel à côté de celui d'un ami du cercle.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commonIsles, commonSentence, fromTheirShelves } from '../js/common-isles.js';
import { friendVolume } from '../js/circle.js';

const mine = (titre, meta = {}, ids = {}) => ({ id: titre, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre, auteurs: [], ...meta }, ids, sources: [] });
const theirs = (titre, more = {}) => ({ id: `ami-${titre}`, type: 'livre', titre, ...more });

const shelf = [
  mine('Malpertuis', { genre: 'Fantastique', auteurs: ['Jean Ray'] }, { isbn: '9782070000001' }),
  mine('La Cité de l\'indicible peur', { genre: 'Fantastique', auteurs: ['Jean Ray'] }),
  mine('Maigret', { genre: 'Policier', auteurs: ['Georges Simenon'] }),
  mine('Dune', { genre: 'Science-fiction', auteurs: ['Frank Herbert'] }),
];
const friend = [
  theirs('Malpertuis', { genre: 'Fantastique', auteurs: ['Jean Ray'], code: '978-2-07-000000-1' }),
  theirs('Le Grand Nocturne', { genre: 'Fantastique', auteurs: ['Jean Ray'] }),
  theirs('Le Horla', { genre: 'fantastique', auteurs: ['Guy de Maupassant'] }),
  theirs('Pietr le Letton', { genre: 'Policier', auteurs: ['Georges Simenon'] }),
  theirs('Les Fleurs du mal', { genre: 'Poésie', auteurs: ['Baudelaire'] }),
  theirs('Envie', { genre: 'Fantastique', auteurs: ['Jean Ray'], voulu: true }),
];

test('Îles des deux côtés, genre à genre (sans casse) : communes d\'abord, puis les miennes, puis les siennes', () => {
  assert.deepEqual(commonIsles(shelf, friend.filter(({ voulu }) => !voulu)).map(({ nom, moi, ami }) => `${nom} ${moi}/${ami}`),
    ['Fantastique 2/3', 'Policier 1/1', 'Science-fiction 1/0', 'Poésie 0/1']);
});

test('Chez l\'ami : ni ce que l\'on a (code ou titre), ni sa wishlist ; les auteurs connus d\'abord, avec leur raison', () => {
  const found = fromTheirShelves(shelf, friend);
  assert.deepEqual(found.map(({ volume, raison }) => `${volume.titre} — ${raison}`), [
    'Le Grand Nocturne — De Jean Ray, dont vous avez 2 volumes',
    'Pietr le Letton — De Georges Simenon, dont vous avez un volume',
    'Le Horla — fantastique, une de vos îles',
  ]);
});

test('Hors de ses îles, rien n\'est proposé', () => {
  assert.ok(!fromTheirShelves(shelf, friend).some(({ volume }) => volume.titre === 'Les Fleurs du mal'));
});

test('La phrase de tête', () => {
  const isles = commonIsles(shelf, friend);
  assert.equal(commonSentence(isles, 'Camille'), '2 îles en commun avec Camille, 1 à vous seulement, 1 à Camille seulement.');
  assert.equal(commonSentence([], 'Camille'), 'Aucun genre renseigné, ni chez vous ni chez Camille : pas d\'île à comparer.');
});

test('Rien de nouveau n\'est partagé : la copie du cercle garde ses champs, sans styles ni lectures', () => {
  const volume = friendVolume({ ...shelf[0], meta: { ...shelf[0].meta, styles: ['Dark Ambient'] }, lecture: { statut: 'lu', fin: '2025-01-01' } }, { salles: ['livres'], envies: false });
  assert.ok(volume && !('styles' in volume) && !('lecture' in volume));
});
