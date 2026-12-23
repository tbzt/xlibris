// S85 : savoir où en sont ses données (revue d'expérience n° 3, F9, F11, F12, F15).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lastBackupDay } from '../js/backup.js';
import { borrowedFromFriends } from '../js/requests.js';
import { syncText } from '../js/sync.js';

const today = '2026-12-23';

test('Synchronisation hors ligne : ce qui reste à envoyer est compté', () => {
  assert.equal(syncText({ pendingWrites: true, pendingCount: 3 }, { online: false, today }), 'Hors ligne : 3 modifications à envoyer, gardées sur cet appareil.');
  assert.equal(syncText({ pendingWrites: true, pendingCount: 1 }, { online: false, today }), 'Hors ligne : 1 modification à envoyer, gardée sur cet appareil.');
  assert.equal(syncText({ pendingWrites: true, pendingCount: 0 }, { online: false, today }), 'Hors ligne : des modifications à envoyer, gardées sur cet appareil.', 'une suppression n\'a plus de volume à compter');
  assert.match(syncText({ syncedAt: '2026-12-20T09:00:00Z' }, { online: false, today }), /^Hors ligne : copie locale, à jour du 20 décembre\.$/);
  assert.match(syncText({ syncedAt: '2026-12-23T09:05:00Z' }, { online: false, today }), /^Hors ligne : copie locale, à jour à \d\d:\d\d\.$/);
  assert.equal(syncText({}, { online: false, today }), 'Hors ligne : copie locale.');
});

test('Synchronisation en ligne : envoi, chargement, silence quand tout est à jour', () => {
  assert.equal(syncText({ pendingWrites: true, pendingCount: 2 }, { today }), 'Envoi de 2 modifications…');
  assert.equal(syncText({ fromCache: true }, { today }), 'Synchronisation…');
  assert.equal(syncText({ fromCache: true }, { ready: false, today }), '');
  assert.equal(syncText({}, { today }), '');
  assert.equal(syncText({ error: 'Accès refusé.', pendingCount: 2 }, { online: false, today }), 'Accès refusé.', 'l\'erreur passe avant tout');
});

test('Sauvegarde : une seule date, la plus récente de tous les appareils', () => {
  assert.equal(lastBackupDay({ faite: '2026-12-01' }, '2026-11-10'), '2026-12-01', 'faite sur un autre appareil');
  assert.equal(lastBackupDay({ faite: '2026-11-01' }, '2026-12-10'), '2026-12-10', 'notée sur cet appareil avant S74');
  assert.equal(lastBackupDay(undefined, null), null);
  assert.equal(lastBackupDay({ faite: 'hier' }, null), null);
});

test('Prêtés par un ami : à rendre tant que je n\'ai pas dit l\'avoir rendu, « Compris » ou non', () => {
  const requests = [
    { de: 'moi', etat: 'prete', vu: true, titre: 'Dune', maj: '2026-12-10T10:00:00Z', bibliotheque: 'zoe' },
    { de: 'moi', etat: 'prete', titre: 'Kumo', maj: '2026-12-01T10:00:00Z', bibliotheque: 'zoe' },
    { de: 'moi', etat: 'rend', titre: 'Rendu', bibliotheque: 'zoe' },
    { de: 'moi', etat: 'demande', titre: 'Demandé', bibliotheque: 'zoe' },
    { de: 'autre', etat: 'prete', titre: 'Pas à moi', bibliotheque: 'zoe' },
  ];
  assert.deepEqual(borrowedFromFriends(requests, 'moi').map(({ titre }) => titre), ['Kumo', 'Dune']);
});

test('Collection et documents : « À rendre » compte les livres d\'amis ; une seule version des règles', () => {
  const collection = readFileSync(new URL('../js/ui/collection.js', import.meta.url), 'utf8');
  assert.match(collection, /values\.emprunt === 'a_rendre' \? getBorrowedFromFriends\(\)\.length/);
  assert.match(collection, /setRequestState\(request, 'rend'\)/);
  const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
  assert.doesNotMatch(store, /firestore\.rules, version 5/);
  const roadmap = readFileSync(new URL('../ROADMAP.md', import.meta.url), 'utf8');
  const checks = readFileSync(new URL('../docs/verifications.md', import.meta.url), 'utf8');
  assert.doesNotMatch(roadmap, /Règles Firestore version 8 à publier/);
  assert.match(roadmap, /Règles Firestore en vigueur : version 8/);
  assert.match(checks.split('## Compte principal')[0], /\*\*version 8\*\*/);
  assert.doesNotMatch(checks.split('## Compte principal')[0], /v5|v4|v6/);
});
