// S99 : dire juste — marées nommées pour ce qu'elles montrent, Dériver sans raisons trop larges, la fiche vers la carte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TIDES, arrivalSource, catalogueBurst, monthText, tideNotes } from '../js/tide.js';
import { driftFrom } from '../js/drift.js';

const book = (id, meta = {}, more = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], sources: [], lecture: { statut: null }, meta: { titre: `Titre ${id}`, auteurs: [], ...meta }, ...more });

test('La marée des parutions s\'appelle « années d\'édition » et dit d\'où vient l\'année', () => {
  assert.equal(TIDES.parutions, 'Années d\'édition');
  assert.match(tideNotes([], 'parutions', 2020)[0], /celle de votre édition/);
});

test('Arrivées : ce qui doit sa date à la saisie est compté, et le mois de la grande saisie est dit', () => {
  const items = [
    ...Array.from({ length: 12 }, (_, i) => book(`c${i}`, {}, { dates: { ajout: '2026-12-05T10:00:00Z' } })),
    book('a1', {}, { manuel: { dateAchat: '2019-03-02' }, dates: { ajout: '2026-12-05' } }),
    book('a2', {}, { manuel: { dateAchat: '2021-06-01' } }),
    book('n1'),
  ];
  assert.equal(arrivalSource(items[0]), 'catalogue');
  assert.equal(arrivalSource(items[12]), 'achat');
  assert.equal(arrivalSource(items[14]), null);
  assert.deepEqual(catalogueBurst(items), { month: '2026-12', count: 12 });
  assert.equal(monthText('2026-12'), 'décembre 2026');
  assert.deepEqual(tideNotes(items, 'arrivees', 2026), [
    '12 d\'entre eux sont datés de leur entrée au catalogue, faute de date d\'arrivée.',
    '12 volumes sont entrés au catalogue en décembre 2026 : c\'est la date de leur saisie, pas forcément celle de leur arrivée.',
  ]);
  assert.deepEqual(tideNotes(items, 'arrivees', 2021), [
    '12 volumes sont entrés au catalogue en décembre 2026 : c\'est la date de leur saisie, pas forcément celle de leur arrivée.',
  ]);
  assert.equal(catalogueBurst(items.slice(5)), null, 'moins de dix volumes saisis le même mois : rien à dire');
});

test('Dériver : un éditeur de plus de trente volumes n\'est pas une raison ; un petit éditeur, si', () => {
  const big = Array.from({ length: 31 }, (_, i) => book(`g${i}`, { editeur: 'Gallimard' }));
  const here = book('x', { editeur: 'Gallimard' });
  assert.deepEqual(driftFrom(here, [here, ...big]).voisins, []);
  const small = [book('s1', { editeur: 'L\'Arbre vengeur' }), book('s2', { editeur: 'L\'Arbre vengeur' })];
  const there = book('y', { editeur: 'L\'Arbre vengeur' });
  assert.deepEqual(driftFrom(there, [there, ...small]).voisins.map(({ raison }) => raison), ['Même éditeur : L\'Arbre vengeur', 'Même éditeur : L\'Arbre vengeur']);
});

test('Dériver : l\'année d\'édition seulement en dernier recours', () => {
  const here = book('x', { auteurs: ['Jean Ray'], editeur: 'Alma', annee: 2001 });
  const items = [here,
    book('b', { auteurs: ['Jean Ray'] }), book('c', { editeur: 'Alma' }), book('d', { annee: 2001 }), book('f', { auteurs: ['Jean Ray'] })];
  assert.deepEqual(driftFrom(here, items).voisins.map(({ item }) => item.id), ['b', 'c', 'f']);
  const alone = [here, book('d', { annee: 2001 })];
  assert.deepEqual(driftFrom(here, alone).voisins.map(({ raison }) => raison), ['Même année d\'édition : 2001']);
});
