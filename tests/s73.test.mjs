// S73 : carnet de parties, personnel et facultatif.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthSummary, yearChronicle } from '../js/chronicle.js';
import { sharedReading } from '../js/family.js';
import { overlayItem, readingRecord, splitItem } from '../js/libraries.js';
import { addPlay, knownCompany, playsOf, playsSentence, removePlay, yearPlays } from '../js/play.js';
import { validateItem } from '../js/schema.js';

const rpg = { id: 'r1', type: 'jdr', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: 'Lanternes' }, lecture: { statut: null }, jdr: { etats: ['a_mener'] }, dates: {} };
const noted = addPlay(addPlay(rpg, { date: '2026-05-10', role: 'mene', avec: ' Ana,  Bo ', souvenir: 'Le phare a brûlé.' }), { date: '2026-03-02', role: 'joue' });

test('Partie notée : par date, champs vides omis, état coché une seule fois', () => {
  assert.deepEqual(playsOf(noted), [{ date: '2026-03-02', role: 'joue' }, { date: '2026-05-10', role: 'mene', avec: 'Ana, Bo', souvenir: 'Le phare a brûlé.' }]);
  assert.deepEqual(noted.jdr.etats, ['a_mener', 'mene', 'joue']);
  assert.ok(addPlay(noted, { date: '2026-06-01', role: 'mene' }).jdr.etats.includes('mene'));
  assert.throws(() => addPlay(rpg, { date: '', role: 'mene' }), /date/);
  assert.throws(() => addPlay(rpg, { date: '2026-01-01', role: 'vu' }), /menée/);
});

test('Partie retirée : l\'état reste, la liste vide disparaît', () => {
  const left = removePlay(removePlay(noted, 0), 0);
  assert.equal('parties' in left.jdr, false);
  assert.ok(left.jdr.etats.includes('mene'));
});

test('Personnel : absent de la partie commune et des lectures partagées, retrouvé à la lecture', () => {
  const { shared } = splitItem(noted);
  assert.equal(JSON.stringify(shared).includes('Ana'), false);
  const record = readingRecord('L', { ...noted, lecture: { statut: 'lu', debut: null, fin: '2026-01-01' } }, 'x');
  assert.equal(record.parties.length, 2);
  assert.equal(JSON.stringify(sharedReading('u', 'Moi', record)).includes('Ana'), false);
  assert.deepEqual(overlayItem({ ...shared, id: 'r1' }, record).jdr.parties, noted.jdr.parties);
  assert.equal('parties' in overlayItem({ ...shared, id: 'r1' }, undefined).jdr, false);
});

test('Schéma : parties illisibles refusées', () => {
  const errors = (parties) => validateItem({ ...rpg, jdr: { etats: [], parties } }).filter((text) => /parties/.test(text));
  assert.deepEqual(errors(noted.jdr.parties), []);
  assert.equal(errors([{ date: 'hier', role: 'mene' }]).length, 1);
});

test('Bilan et récit', () => {
  const record = { ...readingRecord('L', noted, 'x'), key: 'L__r1' };
  assert.equal(playsSentence(yearPlays([record], 2026)), '2 parties de jeu de rôle : 1 menée, 1 jouée.');
  assert.equal(playsSentence(yearPlays([record], 2025)), '');
  assert.equal(playsSentence([{ role: 'joue' }]), '1 partie de jeu de rôle, jouée.');
  const months = yearChronicle({ records: [record], items: [] }, 2026);
  assert.deepEqual(months.map(({ mois, parties, salle }) => [mois, parties[0].role, salle]), [[3, 'joue', 'jdr'], [5, 'mene', 'jdr']]);
  assert.equal(monthSummary(months[0]), '1 partie');
  assert.deepEqual(knownCompany([record]), ['Ana, Bo']);
});
