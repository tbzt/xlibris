import test from 'node:test';
import assert from 'node:assert/strict';
import { markBought, setReadingStatus, statYears, toggleRpgState, yearStats } from '../js/reading.js';
import { applyEdit } from '../js/item-edit.js';
import { filterItems } from '../js/search.js';
import { validateItem } from '../js/schema.js';

const book = { id: 'a', type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: 'Eric', pages: 200 }, ids: {}, sources: [], lecture: { statut: null } };

test('statut de lecture : dates tenues à jour, relecture, effacement', () => {
  const started = setReadingStatus(book, 'en_cours', '2026-03-01');
  assert.deepEqual(started.lecture, { statut: 'en_cours', debut: '2026-03-01', fin: null });
  const done = setReadingStatus(started, 'lu', '2026-03-10');
  assert.deepEqual(done.lecture, { statut: 'lu', debut: '2026-03-01', fin: '2026-03-10' });
  const passees = [done.lecture]; // S60 : la lecture terminée est gardée
  assert.deepEqual(setReadingStatus(done, 'en_cours', '2026-12-01').lecture, { statut: 'en_cours', debut: '2026-12-01', fin: null, passees });
  assert.deepEqual(setReadingStatus(done, 'pile', 'd').lecture, { statut: 'pile', debut: null, fin: null, passees });
  assert.deepEqual(setReadingStatus(done, null, 'd').lecture, { statut: null, debut: null, fin: null, passees });
  const record = { ...book, type: 'cd' };
  assert.equal(setReadingStatus(record, 'lu', 'd'), record, 'pas de lecture pour la musique');
  assert.deepEqual(validateItem(done), []);
});

test('dates de lecture : modifiables, contrôlées', () => {
  const edited = applyEdit(book, { statut: 'lu', debut: '2026-01-02', fin: '2026-01-20' }, 'd');
  assert.deepEqual(edited.lecture, { statut: 'lu', debut: '2026-01-02', fin: '2026-01-20' });
  assert.throws(() => applyEdit(book, { debut: '2026-02-01', fin: '2026-01-01' }, 'd'), /avant/);
});

test('états JdR cumulables, ordre stable, filtre', () => {
  const rpg = { ...book, type: 'jdr' };
  const both = toggleRpgState(toggleRpgState(rpg, 'joue'), 'a_mener');
  assert.deepEqual(both.jdr.etats, ['a_mener', 'joue']);
  assert.deepEqual(toggleRpgState(both, 'joue').jdr.etats, ['a_mener']);
  assert.throws(() => toggleRpgState(rpg, 'vendu'), /inconnu/);
  assert.deepEqual(filterItems([both, book], { jdr: 'joue' }).map(({ id }) => id), ['a']);
  assert.equal(filterItems([book], { jdr: 'joue' }).length, 0);
});

test('wishlist → bibliothèque', () => {
  const wished = { ...book, possession: 'wishlist', manuel: { notes: 'cadeau ?' } };
  assert.deepEqual(markBought(wished, '2026-12-19', 7.6), { ...wished, possession: 'possede', manuel: { notes: 'cadeau ?', dateAchat: '2026-12-19', prixPaye: 7.6 } });
  assert.equal(markBought(wished, '2026-12-19').manuel.prixPaye, undefined);
  assert.throws(() => markBought(wished, 'd', NaN), /illisible/);
});

test('bilan annuel', () => {
  const items = [
    { ...book, id: '1', lecture: { statut: 'lu', debut: '2025-12-20', fin: '2026-01-05' }, dates: { ajout: '2025-11-01T10:00:00.000Z' } },
    { ...book, id: '2', type: 'bd', meta: { titre: 'BD' }, lecture: { statut: 'lu', debut: '2026-03-01', fin: '2026-03-02' }, manuel: { dateAchat: '2026-02-01', prixPaye: 12 } },
    { ...book, id: '3', lecture: { statut: 'abandonne', debut: '2026-04-01', fin: '2026-04-09' }, manuel: { dateAchat: '2026-04-01' } },
    { ...book, id: '4', lecture: { statut: 'pile' }, dates: { ajout: '2026-06-01T08:00:00.000Z' } },
    { ...book, id: '5', possession: 'wishlist', lecture: { statut: 'pile' } },
    { ...book, id: '6', type: 'cd', lecture: undefined, manuel: { dateAchat: '2026-05-05', prixPaye: 20 } },
  ];
  assert.deepEqual(statYears(items, 2026), [2026, 2025]);
  const stats = yearStats(items, 2026);
  assert.equal(stats.lus, 2);
  assert.deepEqual(stats.lusParType, { livre: 1, bd: 1 });
  assert.deepEqual(stats.lusParMois, [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(stats.pages, 200);
  assert.equal(stats.sansPages, 1);
  assert.equal(stats.commences, 2);
  assert.equal(stats.abandonnes, 1);
  assert.equal(stats.ajoutes, 1);
  assert.equal(stats.achats, 3);
  assert.equal(stats.depense, 32);
  assert.equal(stats.achatsSansPrix, 1);
  assert.equal(stats.pile, 1, 'la wishlist ne compte pas dans la pile');
  assert.equal(stats.wishlist, 1);
  assert.deepEqual(stats.titresLus.map(({ id }) => id), ['2', '1']);
  assert.equal(yearStats(items, 2025).commences, 1);
});
