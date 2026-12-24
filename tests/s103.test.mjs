// S103 : des styles qui rassemblent — un disque dans l'île du premier de ses styles qu'un autre disque porte, sinon de son genre.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archipelago, driftFrom, islandsOf, linkReason } from '../js/drift.js';
import { surveyCollection, surveyText } from '../js/map-survey.js';

const disc = (id, styles, genre, more = {}) => ({ id, type: 'album', possession: 'possede', supports: ['vinyle'], sources: [], lecture: { statut: null }, meta: { titre: id, auteurs: [], ...(styles ? { styles } : {}), ...(genre ? { genre } : {}), ...more } });

const shelf = [
  disc('a', ['Shoegaze', 'Dream Pop'], 'Rock'), disc('b', ['Dream Pop'], 'Rock'), disc('c', ['Krautrock', 'Shoegaze'], 'Rock'),
  disc('d', ['Dub Techno'], 'Electronic'), disc('e', ['Ambient'], 'Electronic'), disc('f', ['Post-Punk'], 'Rock'),
  disc('g', ['Free Jazz'], null), disc('h', null, 'Jazz'),
];

test('Premier style partagé, sinon le genre, sinon la catégorie', () => {
  const { islands } = islandsOf(shelf);
  assert.deepEqual(islands.map(({ nom, categorie, parGenre, parStyle, items }) => `${nom}${categorie ? ' (catégorie)' : ''} ${items.map(({ id }) => id).join(',')} g${parGenre} s${parStyle}`), [
    'Electronic d,e g2 s0',
    'Shoegaze a,c g0 s2',
    'Albums (catégorie) g g0 s0',
    'Dream Pop b g0 s1',
    'Jazz h g0 s0',
    'Rock f g1 s0',
  ]);
});

test('Les autres styles relient toujours les îles ; Dériver garde « Même style »', () => {
  const { links } = islandsOf(shelf);
  const said = Object.fromEntries(links.map((link) => [`${link.a}/${link.b}`, linkReason(link)]));
  assert.equal(said['dream pop/shoegaze'], '1 disque porte les deux styles');
  const { voisins } = driftFrom(shelf[0], shelf);
  assert.ok(voisins.some(({ item, raison }) => item.id === 'c' && raison === 'Même style : Shoegaze'), JSON.stringify(voisins.map(({ item, raison }) => [item.id, raison])));
});

test('La carte et le relevé comptent les disques rangés par style ou par genre', () => {
  assert.equal(archipelago(shelf).islands.find(({ nom }) => nom === 'Electronic').parGenre, 2);
  const text = surveyText(surveyCollection(shelf));
  assert.match(text, /disques : 3 par un style partagé \(2 îles\), 3 par leur genre faute de style partagé/);
});
