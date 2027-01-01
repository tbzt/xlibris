// S202 : une session que Firebase croit perdue — un seul rechargement avant de redemander Google.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rememberSession, shouldRetrySession } from '../js/store/session.js';

const memory = () => {
  const kept = new Map();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
};

test('Jamais connecté : pas de rechargement ; connecté avant : un seul, puis la connexion est demandée', () => {
  const stores = { local: memory(), session: memory() };
  assert.equal(shouldRetrySession(stores), false);
  rememberSession(true, stores);
  assert.equal(shouldRetrySession(stores), true);
  assert.equal(shouldRetrySession(stores), false);
  rememberSession(true, stores); // revenue : un prochain incident aura droit à son essai
  assert.equal(shouldRetrySession(stores), true);
});

test('Déconnexion voulue, ou stockage refusé : pas de rechargement', () => {
  const stores = { local: memory(), session: memory() };
  rememberSession(true, stores);
  rememberSession(false, stores);
  assert.equal(shouldRetrySession(stores), false);
  const closed = { getItem() { throw new Error('refusé'); }, setItem() { throw new Error('refusé'); }, removeItem() {} };
  assert.equal(shouldRetrySession({ local: closed, session: closed }), false);
  const local = memory();
  local.setItem('bibliotheque.connecte', '1');
  assert.equal(shouldRetrySession({ local, session: { getItem: () => null, setItem() {}, removeItem() {} } }), false); // rien ne retient l'essai : il se répéterait
});
