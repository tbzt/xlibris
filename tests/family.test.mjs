// Fonctions familiales (S15) : réservations, lectures partagées, prêts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  activeLoans, borrowedBy, familyMembers, familyYearStats, familyYears, loanDuration, memberNamed, newReservation,
  reservationState, sharedReading, sharedReadingId,
} from '../js/family.js';
import { lend } from '../js/item-edit.js';
import { validateItem } from '../js/schema.js';

const library = { id: 'L', proprietaire: 'moi', membres: { moi: 'proprietaire', elle: 'lecteur', lui: 'editeur' },
  profils: { moi: { nom: 'Thomas' }, elle: { nom: 'Camille', email: 'camille@example.org' }, lui: { email: 'lui@example.org' } } };

test('Réservation : le propriétaire ne voit rien ; libre, à moi, prise', () => {
  assert.equal(reservationState(library, 'moi', { par: 'elle' }), 'owner');
  assert.equal(reservationState(library, 'elle', null), 'free');
  assert.equal(reservationState(library, 'elle', { par: 'elle' }), 'mine');
  assert.equal(reservationState(library, 'lui', { par: 'elle' }), 'taken');
  assert.deepEqual(newReservation('elle', '  ', '2026-12-20'), { par: 'elle', nom: 'Un·e membre', date: '2026-12-20' });
});

test('Lecture partagée : copie de la lecture personnelle, rien sans statut ni date', () => {
  const record = { bibliotheque: 'L', item: 'i1', lecture: { statut: 'lu', debut: '2026-01-02', fin: '2026-02-03' }, etats: [], volume: { type: 'livre', titre: 'Germinal', pages: 500 }, maj: 'x' };
  assert.deepEqual(sharedReading('moi', 'Thomas', record), { uid: 'moi', nom: 'Thomas', item: 'i1', lecture: record.lecture, volume: record.volume, maj: 'x' });
  assert.equal(sharedReading('moi', 'Thomas', { ...record, lecture: { statut: null, debut: null, fin: null } }), null);
  assert.equal(sharedReadingId('moi', 'i1'), 'moi__i1');
});

test('Bilan familial : terminés de l\'année par membre, sans double compte', () => {
  const lu = (uid, nom, item, fin, pages, bibliotheque = 'L') => ({ uid, nom, item, bibliotheque, lecture: { statut: 'lu', fin }, volume: { titre: item, pages } });
  const records = [
    lu('moi', 'Thomas', 'a', '2026-03-01', 100), lu('moi', 'Thomas', 'a', '2026-03-01', 100), // même lecture, deux fois
    lu('moi', 'Thomas', 'b', '2026-01-01', null), lu('elle', 'Camille', 'c', '2026-05-01', 300),
    lu('elle', 'Camille', 'd', '2025-12-31', 50), lu('elle', 'Camille', 'e', '2026-07-01', 20, 'M'),
    { uid: 'elle', nom: 'Camille', item: 'f', bibliotheque: 'L', lecture: { statut: 'en_cours', fin: null }, volume: {} },
  ];
  const stats = familyYearStats(records, 2026);
  assert.deepEqual(stats.map(({ nom, lus, pages }) => [nom, lus, pages]), [['Camille', 2, 320], ['Thomas', 2, 100]]);
  assert.deepEqual(stats[1].titres.map(({ titre }) => titre), ['b', 'a']);
  assert.deepEqual(familyYears(records, 2027), [2027, 2026, 2025]);
});

test('Prêts : durée lisible, anciens d\'abord, signalés au-delà de 90 jours', () => {
  assert.equal(loanDuration('2026-12-20', '2026-12-20'), 'aujourd\'hui');
  assert.equal(loanDuration('2026-12-10', '2026-12-20'), '10 jours');
  assert.equal(loanDuration('2026-11-20', '2026-12-20'), '4 semaines');
  assert.equal(loanDuration('2026-08-20', '2026-12-20'), '4 mois');
  assert.equal(loanDuration('2025-06-01', '2026-12-20'), '1 an et 6 mois');
  const items = [
    { id: 'r', prets: [{ a: 'X', depuis: '2026-12-01', rendu: null }] },
    { id: 'v', prets: [{ a: 'Y', depuis: '2026-08-01', rendu: null }] },
    { id: 'n', prets: [{ a: 'Z', depuis: '2026-01-01', rendu: '2026-02-01' }] },
  ];
  const loans = activeLoans(items, '2026-12-20');
  assert.deepEqual(loans.map(({ item, ancien }) => [item.id, ancien]), [['v', true], ['r', false]]);
});

test('Prêts entre membres : membres de la famille, nom reconnu, emprunts', () => {
  const other = { id: 'M', proprietaire: 'elle', membres: { elle: 'proprietaire', moi: 'lecteur' }, profils: { elle: { nom: 'Camille' } } };
  const members = familyMembers([library, other], 'moi');
  assert.deepEqual(members.map(({ uid }) => uid), ['elle', 'lui']);
  assert.equal(memberNamed(members, ' camille ')?.uid, 'elle');
  assert.equal(memberNamed(members, 'LUI@example.org')?.uid, 'lui');
  assert.equal(memberNamed(members, 'Paul'), null);
  const lent = lend({ id: 'i', type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: 'T' } }, 'Camille', '2026-12-20', members[0]);
  assert.deepEqual(lent.prets, [{ a: 'Camille', depuis: '2026-12-20', rendu: null, uid: 'elle' }]);
  assert.deepEqual(validateItem(lent), []);
  assert.deepEqual(borrowedBy([{ library, items: [lent] }], 'elle').map(({ item }) => item.id), ['i']);
});
