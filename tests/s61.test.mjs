import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackup, parseBackup } from '../js/backup.js';
import { familyYearStats, sharedReading, sharedReadingId } from '../js/family.js';
import { yearStory } from '../js/insights.js';
import { readingRecord } from '../js/libraries.js';
import { yearStats } from '../js/reading.js';
import { cleanReaders, mergeReaders, readerKey, readerName, readerOf, readingsOf, renamedReader, withLibraryReader, withReader, withoutReader } from '../js/readers.js';

const LEO = 'pleo1';
const readers = withLibraryReader(withReader(cleanReaders(null), LEO, ' Léo '), 'bib', LEO);
const book = (id) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: id }, lecture: { statut: 'lu', debut: null, fin: '2026-12-10' } });

test('Le lecteur d\'une bibliothèque : une personne sans compte, sinon le compte', () => {
  assert.deepEqual([readerOf(readers, 'bib'), readerOf(readers, 'autre'), readerName(readers, LEO), readerName(readers, '')], [LEO, '', 'Léo', '']);
  assert.equal(readerKey('bib', 'v1'), 'bib__v1', 'les lectures du compte gardent leur clé');
  assert.equal(readerKey('bib', 'v1', LEO), 'bib__v1__pleo1');
  assert.throws(() => withReader(readers, 'pautre', 'LEO'), /existe déjà/);
  assert.throws(() => withReader(readers, 'pautre', '  '), /prénom/);
  assert.equal(readerName(renamedReader(readers, LEO, 'Léo'), LEO), 'Léo', 'même prénom : permis');
  assert.deepEqual(withoutReader(readers, LEO), { personnes: [], parBibliotheque: {} });
  assert.deepEqual(withLibraryReader(readers, 'bib', '').parBibliotheque, {});
  assert.deepEqual(cleanReaders({ personnes: [{ id: 'a/b', nom: 'X' }, null], parBibliotheque: { bib: 'inconnu' } }), { personnes: [], parBibliotheque: {} });
});

test('Chacun ses lectures : au Bilan, au partage, au Bilan familial', () => {
  const mine = readingRecord('bib', book('v1'), 'd');
  const his = readingRecord('bib', book('v1'), 'd', LEO);
  assert.equal('lecteur' in mine, false);
  assert.deepEqual([readingsOf([mine, his], '').length, readingsOf([mine, his], LEO)], [1, [his]]);
  assert.notEqual(sharedReadingId('moi', 'v1'), sharedReadingId('moi', 'v1', LEO));
  assert.match(sharedReadingId('moi', 'v1', LEO), /^moi__.+/, 'identifiant admis par les règles Firestore');
  const shared = [sharedReading('moi', 'Camille', mine), sharedReading('moi', 'Léo', his)].map((record) => ({ ...record, bibliotheque: 'bib' }));
  assert.equal(shared[1].uid, 'moi', 'écrit par le compte, au nom de la personne');
  assert.deepEqual(familyYearStats(shared, 2026).map(({ nom, lus }) => [nom, lus]), [['Camille', 1], ['Léo', 1]]);
  const stats = yearStats([], 2026, [book('v1')]);
  assert.match(yearStory(stats, { auteurs: [] }, 2026, 'Léo')[0], /^En 2026, Léo a terminé/);
  assert.match(yearStory(stats, { auteurs: [] }, 2026)[0], /vous avez terminé/);
});

test('Sauvegarde : personnes et lectures des autres ; un ancien fichier ne dit pas qui lit', () => {
  const other = readingRecord('bib', book('v1'), 'd');
  const lost = { ...other, item: 'absent' };
  const read = parseBackup(createBackup([book('v1')], {}, {}, null, { personnes: readers.personnes, lecteur: LEO, autresLectures: [other, lost, { item: 'v1', lecture: { statut: 'x' } }] }));
  assert.deepEqual([read.lecteur, read.personnes, read.autresLectures], [LEO, readers.personnes, [other]]);
  assert.equal(parseBackup(createBackup([book('v1')], {}, {}, null, { lecteur: 'pinconnu' })).lecteur, null);
  assert.equal(parseBackup(JSON.stringify({ format: 'bibliotheque', version: 1, items: [] })).lecteur, null);
  assert.deepEqual(mergeReaders(readers, { personnes: [{ id: LEO, nom: 'Autre' }, { id: 'pzoe1', nom: 'Zoé' }] }).personnes.map(({ nom }) => nom), ['Léo', 'Zoé']);
});
