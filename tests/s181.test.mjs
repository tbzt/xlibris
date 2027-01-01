// S181 : remise en ordre des notices, système de jeu, fausses alertes, page d'une autre édition.
import assert from 'node:assert/strict';
import test from 'node:test';
import { outdatedGenre, genreIndex, inFamily } from '../js/deduce.js';
import { incomplete } from '../js/diagnosis.js';
import { fieldState, solidGenre } from '../js/evidence.js';
import { cleanNotice, writtenBetter } from '../js/filing.js';
import { applyEdit } from '../js/item-edit.js';
import { localProposals } from '../js/proposals.js';
import { compareToSources } from '../js/recheck.js';
import { albumFor } from '../js/sources/bedetheque.js';
import { rangeAndTitle } from '../js/sources/productpage.js';
import { deduceSystem, systemName } from '../js/systems.js';
import { articleFirst, cleanCollection, cleanEdition, knownPublisher, publisherSpellings, rangeOfPath } from '../js/tidy.js';

const DAY = '2027-01-01';
const item = (id, type, meta, rest = {}) => ({ id, type, supports: ['papier'], possession: 'possede', meta: { titre: id, ...meta }, ids: {}, sources: [], ...rest });
const rpg = (id, meta, rest) => item(id, 'jdr', { gamme: 'Lanternes', ...meta }, rest);

test('un rayon de boutique n\'est pas une gamme', () => {
  assert.deepEqual(rangeOfPath(['Accueil', 'Lune', 'Lanternes', 'Lanternes Seconde Édition', 'Campagnes']), { gamme: 'Lanternes', edition: '2e édition' });
  assert.deepEqual(rangeOfPath(['Accueil', 'Lune', 'Lanternes 2e édition']), { gamme: 'Lanternes 2e édition' }); // comme avant
  assert.deepEqual(rangeOfPath(['Accueil', 'Lune', 'Accessoires']), { gamme: null });
  assert.equal(rangeAndTitle('Le Phare', 'Initiation au Jeu de Rôle').gamme, null);
});

test('édition, collection, article', () => {
  assert.equal(cleanEdition('Lanternes - 1ère Edition', 'Lanternes'), '1re édition');
  assert.equal(cleanEdition('2e'), '2e édition');
  assert.equal(cleanEdition('deuxième édition'), '2e édition');
  assert.equal(cleanEdition('6e Édition (2080+)'), '6e édition (2080+)');
  for (const kept of ['Anarchy', '1920\'s / 1930\'s', '20e anniversaire', 'AP#1-6 : Le Phare', 'Collector', '2024']) assert.equal(cleanEdition(kept, 'Lanternes'), kept);
  assert.equal(cleanEdition('Lanternes', 'Lanternes'), null);
  assert.equal(cleanCollection('Collection Phare, ISSN 0768-0481'), 'Phare');
  assert.equal(cleanCollection('[Phare]'), 'Phare');
  assert.equal(cleanCollection('Les lanternes.', { serie: 'Les Lanternes' }), null);
  assert.equal(articleFirst('Cargo (Le) – Suite'), 'Le Cargo – Suite');
  assert.equal(articleFirst('Étoile (L\')'), 'L\'Étoile');
  assert.equal(articleFirst('Lune (nouvelle)'), 'Lune (nouvelle)');
});

test('titre et sous-titre : le nom de la gamme laisse sa place, sauf au livre de base', () => {
  const clean = (meta) => { const { titre, sousTitre } = cleanNotice({ gamme: 'Lanternes', titre: 'Lanternes', ...meta }); return [titre, sousTitre ?? null]; };
  assert.deepEqual(clean({ sousTitre: 'la Nuit des phares' }), ['La Nuit des phares', null]);
  for (const kept of ['Livre de base', 'Écran du meneur', 'Livret d’initiation : Le Port', '3e édition']) assert.deepEqual(clean({ sousTitre: kept }), ['Lanternes', kept]);
  assert.deepEqual(clean({ titre: 'Le Port', sousTitre: 'Le port' }), ['Le Port', null]);
  assert.deepEqual(clean({ titre: 'Le Port', serie: 'Les Phares', tome: '2', sousTitre: 'Les Phares - 2' }), ['Le Port', null]);
});

test('ce que vous avez saisi reste, et un champ vidé l\'est vraiment', () => {
  const mine = rpg('a', { titre: 'Lanternes', sousTitre: 'La Nuit des phares' }, { sources: [{ nom: 'manuel', date: DAY, champs: ['titre'] }] });
  assert.equal(writtenBetter(mine), null);
  const { meta, champs } = writtenBetter(rpg('b', { titre: 'Lanternes', sousTitre: 'La Nuit des phares' }));
  assert.deepEqual([meta.titre, 'sousTitre' in meta, champs], ['La Nuit des phares', false, ['titre', 'sousTitre']]);
});

test('un éditeur, une écriture', () => {
  const items = ['Lune Editions', 'Lune Editions', 'Lune Éditions', 'LUNE', 'Port'].map((editeur, n) => item(`v${n}`, 'livre', { editeur }));
  assert.deepEqual([...publisherSpellings(items)], [['Lune Editions', 'Lune Éditions'], ['LUNE', 'Lune Éditions']]);
  assert.equal(knownPublisher('Éditions Lune', items), 'Lune Éditions');
  assert.equal(knownPublisher('Ailleurs', items), 'Ailleurs');
  assert.equal(inFamily(item('n', 'livre', { editeur: 'LUNE' }), items, DAY).meta.editeur, 'Lune Éditions');
});

test('système de jeu : celui de la gamme, par édition, sinon celui que l\'on connaît', () => {
  const items = [rpg('a', { systeme: 'Savage World', edition: '1re édition' }), rpg('b', { systeme: 'Autre', edition: '2e édition' })];
  assert.equal(deduceSystem(rpg('c', { edition: '1re édition' }), items).systeme, 'Savage Worlds');
  assert.equal(deduceSystem(rpg('d', { edition: '3e édition' }), items), null); // les éditions ne s'accordent pas
  assert.equal(deduceSystem(rpg('e', { gamme: 'Monsterhearts' }), []).systeme, systemName('Apocalypse'));
  const added = inFamily(rpg('f', { edition: '2e édition' }), items, DAY);
  assert.deepEqual([added.meta.systeme, fieldState(added, 'systeme')], ['Autre', 'deduit']);
  const proposal = localProposals([...items, rpg('g', { edition: '2e édition' })], {}, DAY).find(({ cle }) => cle.startsWith('systeme:'));
  assert.match(proposal.text, /^système : Autre, comme le reste de la gamme « Lanternes »/);
  const emptied = rpg('h', { edition: '2e édition' }, { sources: [{ nom: 'manuel', date: DAY, champs: ['systeme'] }] });
  assert.ok(!localProposals([...items, emptied], {}, DAY).some(({ cle }) => cle.startsWith('systeme:')));
});

test('une valeur relue est déduite, mais aucune autre déduction ne la remplace', () => {
  const reviewed = (id, genre, gamme) => rpg(id, { genre, gamme, auteurs: ['Ada Lune'] }, { sources: [{ nom: 'relecture', date: DAY, champs: ['genre'], deduit: true }] });
  const items = [reviewed('a', 'Horreur', 'Lanternes'), reviewed('b', 'Western', 'Port'), reviewed('c', 'Western', 'Port')];
  assert.deepEqual([fieldState(items[0], 'genre'), solidGenre(items[0])], ['deduit', 'Horreur']);
  assert.equal(outdatedGenre(items[0], genreIndex(items)), null);
});

test('« autre ouvrage » : ni un titre d\'une lettre, ni une espace, ni un pluriel', () => {
  const ask = (ours, theirs) => compareToSources(item('x', 'livre', { titre: ours }), { bnf: [{ fields: { type: 'livre', meta: { titre: theirs }, ids: {} } }] }, DAY).status;
  assert.equal(ask('M', 'M'), 'found');
  assert.equal(ask('BrumeClaire', 'Brume Claire'), 'found');
  assert.equal(ask('Lanternes', 'Lanterne'), 'found');
  assert.equal(ask('Brume', 'Phare'), 'mismatch');
});

test('Bédéthèque : la page d\'un autre ISBN n\'est pas celle du volume', () => {
  const albums = [{ id: '1', meta: { titre: 'Le Port', serie: 'Phares', tome: '1', auteurs: ['Ada Lune'], editeur: 'Urban', couvertureUrl: 'c' }, ids: { isbn: '9782070413119', pageUrl: 'p' } }];
  const ours = item('x', 'comics', { titre: 'Le Port', auteurs: ['Ada Lune'] }, { ids: { isbn: '9782205043778' } });
  const found = albumFor(ours, albums);
  assert.deepEqual([found.proche, found.album.ids.pageUrl, found.album.meta.editeur, found.album.meta.couvertureUrl], [false, null, undefined, undefined]);
  assert.equal(albumFor({ ...ours, ids: {} }, albums).album.ids.pageUrl, 'p');
});

test('page du PDF signalée, ISBN à dix chiffres converti', () => {
  const pdf = rpg('p', {}, { ids: { pageUrl: 'https://shop.black-book-editions.fr/produit/123PDF/0/lanternes/port' } });
  assert.match(incomplete(pdf), /celle du PDF/);
  const edited = applyEdit(item('x', 'livre', {}), { isbn: '2-07-036002-4' }, DAY);
  assert.equal(edited.ids.isbn, '9782070360024');
});
