import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canEdit, cleanLibraryName, defaultLibraryName, newLibrary, overlayItem, pickActiveLibrary, readingKey,
  readingRecord, readingsAsItems, sortLibraries, splitItem,
} from '../js/libraries.js';
import { yearStats } from '../js/reading.js';
import { validateItem } from '../js/schema.js';

const book = {
  id: 'b1', type: 'livre', possession: 'possede', supports: ['papier'], ids: {}, sources: [],
  meta: { titre: 'Pyramides', auteurs: ['Terry Pratchett'], pages: 380, tome: '7' },
  lecture: { statut: 'lu', debut: '2026-01-02', fin: '2026-01-20' },
};
const rpg = { ...book, id: 'r1', type: 'jdr', meta: { titre: 'Mörk Borg' }, lecture: { statut: null }, jdr: { etats: ['joue', 'mene'] } };
const record = { id: 'c1', type: 'cd', possession: 'possede', supports: ['cd'], ids: {}, sources: [], meta: { titre: 'Octahedron' } };

test('volume séparé en partie commune et partie personnelle, puis recomposé', () => {
  const { shared, personal } = splitItem(book);
  assert.deepEqual(shared.lecture, { statut: null }, 'pas de statut personnel dans la bibliothèque');
  assert.deepEqual(personal, { lecture: { statut: 'lu', debut: '2026-01-02', fin: '2026-01-20' }, etats: [] });
  assert.deepEqual(validateItem(shared), []);
  assert.deepEqual(overlayItem(shared, personal), book);

  const rpgSplit = splitItem(rpg);
  assert.equal(rpgSplit.shared.jdr, undefined);
  assert.deepEqual(rpgSplit.personal.etats, ['joue', 'mene']);
  assert.deepEqual(overlayItem(rpgSplit.shared, rpgSplit.personal), { ...rpg, lecture: { statut: null, debut: null, fin: null } });

  assert.deepEqual(splitItem(record), { shared: record, personal: null }, 'musique : rien de personnel');
  assert.deepEqual(overlayItem(record, undefined), record);
  assert.equal(splitItem({ ...book, lecture: { statut: null } }).personal, null);
});

test('volume sans lecture personnelle : statut vide pour moi, états JdR vides', () => {
  const { shared } = splitItem(rpg);
  assert.deepEqual(overlayItem(shared, undefined).lecture, { statut: null });
  assert.deepEqual(overlayItem(shared, undefined).jdr, { etats: [] });
  assert.equal(overlayItem(splitItem(book).shared, undefined).jdr, undefined);
});

test('lecture personnelle : clé, résumé du volume, bilan sur toutes les bibliothèques', () => {
  assert.equal(readingKey('lib', 'b1'), 'lib__b1');
  const saved = readingRecord('lib', book, 'now');
  assert.deepEqual(saved.volume, { type: 'livre', titre: 'Pyramides', tome: '7', auteur: 'Terry Pratchett', pages: 380 });
  assert.equal(readingRecord('lib', record, 'now'), null);
  const other = readingRecord('autre', { ...book, id: 'x', meta: { titre: 'Eric' }, lecture: { statut: 'lu', fin: '2026-03-01' } }, 'now');
  const readings = readingsAsItems([{ ...saved, key: 'lib__b1' }, other]);
  assert.deepEqual(readings[0].meta, { titre: 'Pyramides', tome: '7', auteurs: ['Terry Pratchett'], pages: 380 });
  const stats = yearStats([], 2026, readings);
  assert.equal(stats.lus, 2);
  assert.equal(stats.pages, 380);
  assert.deepEqual(stats.titresLus.map(({ meta }) => meta.titre), ['Eric', 'Pyramides']);
});

test('bibliothèques : création, droits, ordre, choix de celle à afficher', () => {
  assert.deepEqual(newLibrary('u1', '  Bibliothèque   de  Léa ', 'd'), {
    nom: 'Bibliothèque de Léa', proprietaire: 'u1', membres: { u1: 'proprietaire' }, membresIds: ['u1'], creeLe: 'd',
  });
  assert.throws(() => cleanLibraryName('  '), /nom/);
  assert.throws(() => cleanLibraryName('x'.repeat(61)), /trop long/);
  assert.equal(defaultLibraryName('Camille Martin'), 'Bibliothèque de Camille');
  assert.equal(defaultLibraryName(null), 'Ma bibliothèque');
  const libraries = [
    { id: 'z', nom: 'Zoé', proprietaire: 'u2', membres: { u2: 'proprietaire', u1: 'lecteur' } },
    { id: 'k', nom: 'Enfant', proprietaire: 'u1', membres: { u1: 'proprietaire' } },
    { id: 'u1', nom: 'Principale', proprietaire: 'u1', membres: { u1: 'proprietaire' } },
  ];
  assert.deepEqual(sortLibraries(libraries, 'u1').map(({ id }) => id), ['u1', 'k', 'z']);
  assert.equal(canEdit(libraries[0], 'u1'), false);
  assert.equal(canEdit(libraries[1], 'u1'), true);
  assert.equal(pickActiveLibrary(libraries, 'k', 'u1'), 'k');
  assert.equal(pickActiveLibrary(libraries, 'disparue', 'u1'), 'u1');
  assert.equal(pickActiveLibrary([libraries[0]], '', 'u1'), 'z');
  assert.equal(pickActiveLibrary([], '', 'u1'), null);
});

test('partage : courriels, invitations, membres', async () => {
  const { invitationId, membersOf, normalizeEmail } = await import('../js/libraries.js');
  assert.equal(normalizeEmail('  Camille.Martin@Gmail.com '), 'camille.martin@gmail.com');
  assert.throws(() => normalizeEmail('camille'), /illisible/);
  assert.equal(invitationId('lib1', 'A@B.fr'), 'lib1__a@b.fr');
  const library = {
    membres: { u1: 'proprietaire', u3: 'lecteur', u2: 'editeur' },
    profils: { u1: { nom: 'Dominique', email: 'd@x.fr' }, u2: { nom: 'Camille', email: 'c@x.fr' } },
  };
  assert.deepEqual(membersOf(library).map(({ uid, role, nom }) => [uid, role, nom]),
    [['u1', 'proprietaire', 'Dominique'], ['u2', 'editeur', 'Camille'], ['u3', 'lecteur', '']]);
});

test('Vérifier sur toutes les bibliothèques', async () => {
  const { verdictAcross } = await import('../js/libraries.js');
  const mine = { library: { id: 'a', nom: 'Moi' }, items: [{ id: '1', possession: 'wishlist', code: 'X' }] };
  const theirs = { library: { id: 'b', nom: 'Camille' }, items: [{ id: '2', possession: 'possede', code: 'X' }, { id: '3', possession: 'wishlist', code: 'Y' }] };
  const by = (code) => (items) => items.filter((item) => item.code === code);
  assert.equal(verdictAcross([mine, theirs], by('X')).text, 'Déjà dans « Camille »');
  assert.equal(verdictAcross([mine, theirs], by('X')).found.length, 2);
  assert.equal(verdictAcross([mine, theirs], by('Y')).text, 'Dans la wishlist de « Camille »');
  assert.equal(verdictAcross([{ ...mine, items: [{ id: '4', possession: 'possede', code: 'Y' }] }, theirs], by('Y')).text, 'Déjà possédé');
  assert.equal(verdictAcross([mine, theirs], by('Z')).text, 'Absent de vos bibliothèques');
  assert.equal(verdictAcross([mine], by('Z')).text, 'Absent de la bibliothèque');
  assert.equal(verdictAcross([mine], by('X')).kind, 'wishlist');
});
