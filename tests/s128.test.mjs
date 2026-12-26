// S128 : demandes d'accès.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accessInbox, newAccessRequest } from '../js/access.js';

test('Demande d\'accès : un nom obligatoire, un mot facultatif, le courriel tel que Google le donne', () => {
  assert.deepEqual(newAccessRequest('Ana@exemple.test', { nom: '  Ana   Vell ', mot: ' ' }, 'j'), { email: 'Ana@exemple.test', nom: 'Ana Vell', etat: 'demande', cree: 'j' });
  assert.equal(newAccessRequest('a@b.test', { nom: 'A', mot: 'x'.repeat(400) }, 'j').mot.length, 300);
  assert.throws(() => newAccessRequest('a@b.test', { nom: ' ' }, 'j'), /qui vous êtes/);
  assert.throws(() => newAccessRequest(null, { nom: 'A' }, 'j'), /courriel/);
});

test('À traiter : nouvelles et refusées, les plus anciennes d\'abord ; rien tant que rien n\'est lu', () => {
  const list = [{ id: 'c', etat: 'demande', cree: '3' }, { id: 'a', etat: 'demande', cree: '1' }, { id: 'b', etat: 'refusee', cree: '2' }, { id: 'd', etat: 'acceptee', cree: '0' }];
  const { nouvelles, refusees } = accessInbox(list);
  assert.deepEqual([nouvelles.map(({ id }) => id), refusees.map(({ id }) => id)], [['a', 'c'], ['b']]);
  assert.deepEqual(accessInbox(null), { nouvelles: [], refusees: [] });
});
