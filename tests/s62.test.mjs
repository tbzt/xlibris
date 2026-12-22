import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addVolume, compareRange, correctVolume, guessType, markComplete, mergeReading, rangeExtent, rangeTimeline, rangeVolumes, removeVolume, typeOfItem, wishlistVolume,
} from '../js/ranges.js';
import { validateItem } from '../js/schema.js';

const NOM = 'Lanternes';
const D = '2026-12-22';
const read = (range, source, volumes, date = D) => mergeReading(range, { source, date, volumes, lecture: { lus: volumes.length } }, NOM);
const rpg = (id, meta, rest = {}) => ({ id, type: 'jdr', possession: 'possede', supports: ['papier'], meta: { gamme: NOM, ...meta }, ids: {}, ...rest });
const shown = (range, titre) => rangeVolumes(range).find((volume) => volume.titre === titre);
const base = read(undefined, 'bnf', [{ titre: 'Atlas', annee: 1998, editeur: 'Fictif' }, { titre: 'Brumes', annee: 1999 }]);

test('Une correction survit à la relecture, et rend la main si on la retire', () => {
  const { cle } = base.volumes[0];
  let range = correctVolume(base, cle, { titre: 'Atlas des brumes', annee: '2001', editeur: '', type: 'supplement' });
  assert.deepEqual(range.corrections[cle], { titre: 'Atlas des brumes', annee: 2001, editeur: null, type: 'supplement' });
  range = read(range, 'bnf', [{ titre: 'Atlas', annee: 1998, editeur: 'Fictif' }], '2027-01-01');
  assert.equal(range.volumes.length, 2, 'la relecture reconnaît l\'ouvrage malgré le titre corrigé');
  const volume = shown(range, 'Atlas des brumes');
  assert.deepEqual([volume.annee, volume.editeur, volume.type, volume.typeSaisi], [2001, undefined, 'supplement', true]);
  assert.deepEqual(correctVolume(range, cle, { titre: 'Atlas', annee: 1998, editeur: 'Fictif', type: '' }).corrections, {});
  assert.throws(() => correctVolume(range, cle, { titre: ' ' }), /titre/);
  assert.throws(() => correctVolume(range, cle, { annee: '98' }), /Année/);
  assert.throws(() => correctVolume(range, cle, { isbn: '123' }), /ISBN/);
});

test('Un ouvrage ajouté à la main n\'est ni doublé ni écrasé quand une source le découvre', () => {
  let range = addVolume(base, NOM, { titre: 'Cendres', annee: '2009', editeur: 'Fictif', type: 'scenario', isbn: '' }, D);
  assert.throws(() => addVolume(range, NOM, { titre: 'cendres' }, D), /déjà/);
  assert.throws(() => addVolume(range, NOM, { titre: '' }, D), /titre/);
  for (let pass = 0; pass < 2; pass += 1) range = read(range, 'philibert', [{ titre: 'CENDRES', editeur: 'Fictif', annee: 2010, prix: 30 }]);
  assert.equal(range.volumes.length, 3);
  const volume = shown(range, 'Cendres');
  assert.deepEqual([volume.annee, volume.prix, volume.type], [2009, 30, 'scenario']);
  assert.throws(() => removeVolume(range, volume.cle), /source/, 'connu d\'une source : se met de côté');
  const alone = addVolume(undefined, NOM, { titre: 'Seul' }, D);
  assert.deepEqual(removeVolume(alone, alone.volumes[0].cle).volumes, []);
  assert.equal(compareRange(alone, [], NOM).manquants.length, 1, 'une liste faite à la main suffit');
});

test('Type deviné seulement quand le titre le dit ; dit par l\'utilisateur, il l\'emporte', () => {
  assert.deepEqual(['Écran du meneur', 'Livre de base', 'Le manuel du conteur', 'Trois scénarios', 'Set de cartes', 'Milwaukee by night', 'Livre du clan', 'Les écrans noirs du pouvoir'].map((titre) => guessType({ titre })),
    ['ecran', 'base', 'base', 'scenario', 'accessoire', null, null, 'ecran']);
  assert.equal(guessType({ titre: 'Set', accessoire: true }), 'accessoire');
  assert.equal(typeOfItem(rpg('a', { titre: 'X', typeOuvrage: 'Supplément de contexte' })), 'supplement');
  assert.equal(typeOfItem(rpg('a', { titre: 'Lanternes', sousTitre: 'Livre de base' })), 'base');
});

test('Étendue : inconnue, partielle, complète selon vous, à revoir', () => {
  assert.deepEqual([rangeExtent(undefined), rangeExtent(base)], ['inconnue', 'partielle']);
  const complete = markComplete(base, D);
  assert.equal(rangeExtent(complete), 'complete');
  assert.equal(rangeExtent(read(complete, 'bnf', [{ titre: 'Atlas', annee: 1998, editeur: 'Fictif' }])), 'complete', 'relire la même liste ne change rien');
  assert.equal(rangeExtent(addVolume(complete, NOM, { titre: 'Nouveau' }, D)), 'revoir');
  assert.equal(rangeExtent(markComplete(complete, null)), 'partielle');
});

test('Chronologie : par année, sans date à la fin, chaque volume une fois', () => {
  const items = [rpg('a', { titre: 'Atlas', annee: 1998, editeur: 'Fictif' }), rpg('z', { titre: 'Hors liste', annee: 2015 }), rpg('w', { titre: 'Brumes', annee: 2020 }, { possession: 'wishlist' })];
  const range = addVolume(base, NOM, { titre: 'Sans année' }, D);
  const years = rangeTimeline(compareRange(range, items, NOM));
  assert.deepEqual(years.map(({ annee, entrees }) => [annee, entrees.map(({ etat, item, volume }) => `${item?.meta.titre ?? volume.titre} ${etat}`)]), [
    [1998, ['Atlas possede']], [1999, ['Brumes autre']], [2015, ['Hors liste possede']], [2020, ['Brumes wishlist']], [null, ['Sans année manque']],
  ]);
});

test('En wishlist : la provenance distingue ce que vous avez dit ; un type deviné n\'entre pas dans la fiche', () => {
  const range = correctVolume(addVolume(base, NOM, { titre: 'Écran', editeur: 'Fictif' }, D), base.volumes[0].cle, { type: 'supplement', edition: '2e édition' });
  const mine = wishlistVolume(shown(range, 'Écran'), NOM, null, D);
  assert.deepEqual([mine.sources, mine.meta.typeOuvrage], [[{ nom: 'manuel', date: D, champs: ['titre', 'editeur'] }], undefined]);
  const atlas = wishlistVolume(shown(range, 'Atlas'), NOM, null, D);
  assert.deepEqual([atlas.meta.typeOuvrage, atlas.meta.edition], ['Supplément', '2e édition']);
  assert.deepEqual(atlas.sources.map(({ nom, champs }) => [nom, champs]), [['bnf', ['titre', 'editeur', 'annee']], ['manuel', ['edition', 'typeOuvrage']]]);
  for (const item of [mine, atlas]) assert.deepEqual(validateItem({ ...item, id: 'x' }), []);
});
