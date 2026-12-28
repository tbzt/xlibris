// Réservation de la recherche de fond entre appareils (S130).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEASE_MS, claim, isHeld } from '../js/lease.js';
import { household, settle, volume } from './outils/appareils.mjs';

test('Réservation : tenue par un autre, expirée, ou figée malgré une horloge en avance', () => {
  const held = { par: 'telephone-a', jusqua: 1000 + LEASE_MS, tour: 3 };
  assert.equal(isHeld(held, 'ordinateur-b', 1000), true);
  assert.equal(isHeld(held, 'telephone-a', 1000), false, 'la sienne se renouvelle');
  assert.equal(isHeld(held, 'ordinateur-b', 1001 + LEASE_MS), false);
  const ahead = { ...held, jusqua: 1000 + 24 * 3600 * 1000 }; // horloge en avance d'un jour
  assert.equal(isHeld(ahead, 'ordinateur-b', 1000 + LEASE_MS, { par: 'telephone-a', tour: 3, le: 1000 }), false);
  assert.equal(isHeld({ ...ahead, tour: 4 }, 'ordinateur-b', 1000 + LEASE_MS, { par: 'telephone-a', tour: 3, le: 1000 }), true, 'renouvelée : bien vivante');
  assert.deepEqual(claim(undefined, 'x', 5), { par: 'x', jusqua: 5 + LEASE_MS, tour: 1 });
});

test('Deux appareils demandent en même temps : un seul l\'obtient ; rendue, l\'autre la prend ; une autre bibliothèque n\'est pas touchée', async () => {
  const home = await household([volume('v1')]);
  const [phone, desk] = [await home.open('telephone'), await home.open('ordinateur')];
  const got = await Promise.all([phone.store.claimSearch('moi'), desk.store.claimSearch('moi')]);
  assert.deepEqual([...got].sort(), [false, true]);
  const [first, second] = got[0] ? [phone, desk] : [desk, phone];
  assert.equal(await first.store.claimSearch('moi'), true);
  assert.equal(await second.store.claimSearch('autre'), true);
  first.store.releaseSearch('moi');
  await settle();
  assert.equal(await second.store.claimSearch('moi'), true);
  assert.equal(await first.store.claimSearch('moi'), false);
});
