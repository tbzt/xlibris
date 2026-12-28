// Ce qui relie un volume au reste, et la taille des couvertures (S134).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tiesOf } from '../js/names.js';
import { tileScale } from '../js/spine.js';
import { essai } from './outils/collection.mjs';

const { items } = essai();
const find = (titre) => items.find(({ meta }) => meta.titre === titre);
const told = (titre, options) => tiesOf(items, find(titre), options).map(({ noms, volumes }) => [noms.map(({ entry, role }) => `${entry.nom} ${role}`).join(', '), volumes.map(({ meta }) => meta.titre).sort()]);

test('Neuromancien : l\'auteur, puis le traducteur, chacun avec ce qu\'il amène de plus', () => {
  assert.deepEqual(told('Neuromancien').slice(0, 2), [
    ['William Gibson auteur, La Conurb null', ['Comte Zéro']],
    ['Jean Bonnefoy traducteur', ['Comte Zéro', 'Le Guide du voyageur galactique']],
  ]);
});
test('Les tomes de la même série ont leur bande : ils ne reviennent pas', () => {
  const titles = told('La Tour').flatMap(([, volumes]) => volumes);
  assert.equal(titles.includes('Brüsel'), false);
});
test('Un nom qui n\'est que sur ce volume ne relie rien ; un volume seulement souhaité non plus', () => {
  assert.deepEqual(told('Malpertuis').filter(([nom]) => nom.startsWith('Jean Ray')), []);
  const wished = items.map((item) => (item.meta.titre === 'Comte Zéro' ? { ...item, possession: 'wishlist' } : item));
  assert.equal(tiesOf(wished, find('Neuromancien')).some(({ noms }) => noms[0].entry.nom === 'William Gibson'), false);
});
test('Deux noms aux mêmes volumes partagent une ligne', () => {
  assert.deepEqual(told('L\'Incal noir').map(([nom]) => nom), ['Moebius dessinateur']);
  const twins = ['Un', 'Deux'].map((titre) => ({ ...find('Malpertuis'), id: titre, meta: { titre, auteurs: ['Ann Bel', 'Cid Dor'], contributions: [{ nom: 'Ann Bel', role: 'scenariste' }, { nom: 'Cid Dor', role: 'dessinateur' }] }, univers: undefined }));
  assert.deepEqual(tiesOf(twins, twins[0]).map(({ noms }) => noms.map(({ entry }) => entry.nom)), [['Ann Bel', 'Cid Dor']]);
});
test('Taille : celle du format sans hauteur connue ; un poche plus petit qu\'un grand format ; bornée', () => {
  const book = (hauteur) => ({ ...find('Malpertuis'), meta: { ...find('Malpertuis').meta, hauteur } });
  assert.deepEqual([undefined, 17, 23, 60, 6].map((cm) => tileScale(book(cm))), [1, .895, 1.211, 1.25, .85]);
});
