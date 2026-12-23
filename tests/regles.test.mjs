// Règles d'accès Firestore (S79), exécutées par tests/outils/regles.mjs avec les documents que l'application écrit vraiment.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { ADMIN_UID } from '../js/firebase-config.js';
import { newReservation, sharedReading, sharedReadingId } from '../js/family.js';
import { invitationId, newLibrary } from '../js/libraries.js';
import { newRequest, requestId } from '../js/requests.js';
import { rulesDatabase } from './outils/regles.mjs';

const text = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
const day = '2026-12-23';
const admin = { uid: ADMIN_UID, email: 'admin@exemple.test' };
const person = (uid) => ({ uid, email: `${uid}@exemple.test` });
const [owner, editor, reader, other, stranger] = ['owner', 'editor', 'reader', 'other', 'stranger'].map(person);
const unlisted = person('unlisted');
const listed = [owner, editor, reader, other, stranger].map(({ email }) => email);
const profile = ({ uid, email }) => ({ nom: uid, email, exlibris: { motif: 'livre', couleur: 1 } });

const item = { type: 'jdr', possession: 'possede', supports: ['papier'], meta: { titre: 'Lanternes' } };
const library = {
  nom: 'Maison', proprietaire: 'owner', membres: { owner: 'proprietaire', editor: 'editeur', reader: 'lecteur', other: 'lecteur' },
  membresIds: ['owner', 'editor', 'reader', 'other'], profils: { owner: profile(owner), reader: profile(reader) }, creeLe: day,
};
const start = (more = {}) => rulesDatabase(text, { 'config/acces': { emails: listed }, 'libraries/L': library, 'libraries/L/items/v1': item, 'libraries/L/items/v2': item, 'users/owner/lectures/x': { a: 1 }, ...more });
const REQUEST = 'libraries/L/demandes/v1__reader';
const ask = (from = reader, values = {}) => ({ ...newRequest({ uid: from.uid, nom: from.uid }, { ...item, id: 'v1' }, { mot: 'Merci' }, day), ...values });

test('Porte d\'entrée : seuls les comptes de la liste, courriel vérifié ; la liste est fermée', () => {
  const db = start();
  assert.ok(db.get(owner, 'libraries/L'));
  for (const auth of [null, unlisted, { ...owner, verified: false }]) assert.equal(db.get(auth, 'libraries/L'), false);
  assert.ok(db.get(admin, 'config/acces'));
  assert.equal(db.get(owner, 'config/acces'), false, 'un membre ne lit pas les courriels des autres');
  assert.ok(db.write(admin, { key: 'config/acces', data: { emails: listed, maj: day } }));
  assert.equal(db.write(owner, { key: 'config/acces', data: { emails: [], maj: day } }), false);
});

test('Espace personnel : à soi seul, administrateur compris', () => {
  const db = start();
  assert.ok(db.get(owner, 'users/owner/lectures/x'));
  assert.ok(db.write(owner, { key: 'users/owner/settings/profil', data: { nom: 'O' } }));
  for (const auth of [reader, editor, admin]) assert.equal(db.get(auth, 'users/owner/lectures/x'), false);
});

test('Volumes et photos : les membres lisent, propriétaire et éditeur écrivent', () => {
  for (const place of ['items', 'photos']) {
    const db = start();
    const key = `libraries/L/${place}/v1`;
    for (const auth of [owner, editor, reader]) assert.ok(db.list(auth, `libraries/L/${place}`));
    assert.equal(db.get(stranger, 'libraries/L/items/v1'), false);
    for (const auth of [owner, editor]) assert.ok(db.write(auth, { key, data: item }));
    for (const auth of [reader, stranger]) {
      assert.equal(db.write(auth, { key, data: item }), false);
      assert.equal(db.write(auth, { key, delete: true }), false);
    }
  }
});

test('Bibliothèque : créée pour soi, gérée par son propriétaire', () => {
  const db = start();
  assert.ok(db.get(stranger, 'libraries/stranger'), 'savoir que la sienne n\'existe pas encore');
  assert.ok(db.write(stranger, { key: 'libraries/stranger', data: newLibrary('stranger', 'Chez moi', day) }));
  assert.equal(db.write(stranger, { key: 'libraries/z', data: { ...newLibrary('stranger', 'Piège', day), proprietaire: 'owner' } }), false);
  assert.ok(db.write(owner, { key: 'libraries/L', data: { ...library, nom: 'Nouveau nom' } }));
  assert.equal(db.write(editor, { key: 'libraries/L', data: { ...library, nom: 'Renommée' } }), false);
  assert.equal(db.write(reader, { key: 'libraries/L', delete: true }), false);
  assert.equal(db.write(reader, { key: 'libraries/L', data: { ...library, membres: { ...library.membres, reader: 'editeur' } } }), false, 'personne ne se promeut');
  assert.equal(db.write(owner, { key: 'libraries/L', data: { ...library, proprietaire: 'reader' } }), false);
});

const without = (map, uid) => Object.fromEntries(Object.entries(map).filter(([key]) => key !== uid));
test('Invitation : acceptée avec le rôle prévu, par son destinataire ; on peut partir', () => {
  const key = `invitations/${invitationId('L', stranger.email)}`;
  const invitation = { email: stranger.email, bibliotheque: 'L', nom: 'Maison', role: 'lecteur', proprietaire: 'owner', de: 'owner', cree: day };
  const db = start();
  assert.equal(db.write(reader, { key, data: { ...invitation, proprietaire: 'reader' } }), false, 'seul le propriétaire invite');
  assert.ok(db.write(owner, { key, data: invitation }));
  assert.ok(db.get(stranger, key));
  assert.equal(db.get(reader, key), false);
  const joined = (role) => ({ ...library, membres: { ...library.membres, stranger: role }, membresIds: [...library.membresIds, 'stranger'], profils: { ...library.profils, stranger: profile(stranger) } });
  assert.equal(db.write(stranger, { key: 'libraries/L', data: joined('editeur') }), false, 'pas un autre rôle');
  assert.ok(db.write(stranger, { key: 'libraries/L', data: joined('lecteur') }, { key, delete: true }));
  const left = { ...library, membres: without(library.membres, 'other'), membresIds: library.membresIds.filter((uid) => uid !== 'other') };
  assert.equal(start().write(stranger, { key: 'libraries/L', data: { ...joined('lecteur'), profils: { ...library.profils, stranger: { ...profile(stranger), photo: 'x' } } } }), false);
  const again = start();
  assert.ok(again.write(other, { key: 'libraries/L', data: left }));
  assert.equal(start().write(reader, { key: 'libraries/L', data: left }), false, 'on ne retire pas quelqu\'un d\'autre');
});

test('Profil : chacun change le sien, sans rien d\'autre', () => {
  const change = (uid, values, extra = {}) => ({ key: 'libraries/L', data: { ...library, ...extra, profils: { ...library.profils, [uid]: values } } });
  assert.ok(start().write(reader, change('reader', { ...profile(reader), nom: 'Rita' })));
  assert.ok(start().write(other, change('other', profile(other))), 'premier profil');
  // S80 : l'ex-libris d'une bibliothèque se range parmi les profils ; seul son propriétaire l'écrit.
  assert.ok(start().write(owner, change('bibliotheque', { nom: 'Léo', exlibris: { motif: 'chat' } })));
  assert.equal(start().write(reader, change('bibliotheque', { nom: 'Léo', exlibris: {} })), false);
  assert.equal(start().write(reader, change('owner', { ...profile(owner), nom: 'Usurpé' })), false);
  assert.equal(start().write(reader, change('reader', { ...profile(reader), email: owner.email })), false, 'pas le courriel d\'un autre');
  assert.equal(start().write(reader, change('reader', profile(reader), { nom: 'Volée' })), false);
  assert.equal(start().write(reader, change('reader', { ...profile(reader), photo: 'x' })), false);
  assert.equal(start().write(stranger, change('stranger', profile(stranger))), false, 'faille fermée en version 7 : un non-membre');
});

test('Cadeau réservé : caché au propriétaire', () => {
  const key = 'libraries/L/reservations/v2';
  const db = start();
  assert.ok(db.write(reader, { key, data: newReservation('reader', 'Rita', day) }));
  assert.ok(db.get(other, key));
  assert.equal(db.get(owner, key), false);
  assert.equal(db.write(owner, { key, delete: true }), false);
  assert.equal(db.write(other, { key, delete: true }), false);
  assert.ok(db.write(reader, { key, delete: true }));
});

test('Lectures partagées : lues par les membres, écrites par soi', () => {
  const record = sharedReading('reader', 'Rita', { bibliotheque: 'L', item: 'v1', lecture: { statut: 'lu', debut: null, fin: day }, volume: {}, maj: day });
  const key = `libraries/L/lectures/${sharedReadingId('reader', 'v1')}`;
  const db = start();
  assert.ok(db.write(reader, { key, data: record }));
  assert.ok(db.get(owner, key));
  assert.equal(db.get(stranger, key), false);
  assert.equal(db.write(other, { key, data: { ...record, uid: 'other' } }), false);
  assert.equal(db.write(other, { key, delete: true }), false);
});

test('Demande d\'emprunt : posée en son nom, par un membre qui n\'est pas le propriétaire', () => {
  assert.ok(start().write(reader, { key: REQUEST, data: ask() }));
  assert.equal(start().write(stranger, { key: 'libraries/L/demandes/v1__stranger', data: ask(stranger) }), false);
  assert.equal(start().write(reader, { key: 'libraries/L/demandes/v1__other', data: ask(other) }), false, 'pas au nom d\'un autre');
  assert.equal(start().write(owner, { key: 'libraries/L/demandes/v1__owner', data: ask(owner) }), false);
  assert.equal(start().write(reader, { key: REQUEST, data: ask(reader, { etat: 'prete' }) }), false, 'on ne s\'accorde pas un prêt');
  assert.equal(start().write(reader, { key: REQUEST, data: ask(reader, { mot: 'x'.repeat(301) }) }), false);
  assert.equal(start().write(reader, { key: REQUEST, data: { ...ask(), secret: 1 } }), false);
  assert.equal(REQUEST.endsWith(requestId('v1', 'reader')), true);
});

test('Demande lue par celui qui demande et ceux qui gèrent, jamais par les autres membres', () => {
  const db = start({ [REQUEST]: ask() });
  for (const auth of [owner, editor]) assert.ok(db.list(auth, 'libraries/L/demandes'));
  assert.ok(db.list(reader, 'libraries/L/demandes', ({ de }) => de === 'reader'));
  assert.equal(db.list(other, 'libraries/L/demandes'), false);
  assert.equal(db.get(other, REQUEST), false);
  assert.equal(db.get(stranger, REQUEST), false);
});

test('Parcours complet : prêter, rendre, confirmer, avec les annulations de l\'application', () => {
  const db = start({ [REQUEST]: ask() });
  const lent = { ...item, prets: [{ a: 'reader', depuis: day, rendu: null, uid: 'reader' }] };
  const state = (etat, more = {}) => ({ key: REQUEST, data: { ...db.db.get(REQUEST), etat, ...more } });
  assert.ok(db.write(owner, { key: 'libraries/L/items/v1', data: lent }, state('prete')), 'prêter');
  assert.ok(db.write(owner, { key: 'libraries/L/items/v1', data: item }, { key: REQUEST, data: ask() }), 'annuler');
  assert.ok(db.write(owner, state('plus_tard')));
  assert.ok(db.write(owner, state('non')));
  assert.ok(db.write(reader, state('non', { vu: true })), 'réponse lue');
  assert.ok(db.write(reader, { key: REQUEST, data: ask() }), 'redemander');
  assert.ok(db.write(editor, { key: 'libraries/L/items/v1', data: lent }, state('prete')), 'un éditeur prête aussi');
  assert.ok(db.write(reader, state('prete', { vu: true })));
  assert.ok(db.write(reader, state('rend')));
  assert.ok(db.write(reader, state('prete')), 'je l\'ai encore');
  assert.ok(db.write(reader, state('rend')));
  assert.ok(db.write(owner, { key: 'libraries/L/items/v1', data: item }, { key: REQUEST, delete: true }), 'bien rendu');
});

test('Demande : ce que chacun ne peut pas faire', () => {
  const db = start({ [REQUEST]: ask() });
  const change = (values) => ({ key: REQUEST, data: { ...ask(), ...values } });
  assert.equal(db.write(reader, change({ etat: 'prete' })), false);
  assert.equal(db.write(reader, change({ item: 'v2' })), false);
  assert.equal(db.write(owner, change({ mot: 'réécrit' })), false, 'le propriétaire ne réécrit pas la demande');
  assert.equal(db.write(owner, change({ etat: 'autre' })), false);
  assert.equal(db.write(other, change({ etat: 'non' })), false);
  assert.equal(db.write(other, { key: REQUEST, delete: true }), false);
  assert.ok(db.write(reader, { key: REQUEST, delete: true }));
});

test('Vitrine : lue sans compte par son adresse, jamais listée, tenue par son auteur', () => {
  const id = '0123456789abcdef0123456789abcdef';
  const [key, mark] = [`vitrines/${id}`, `vitrines/${id}/prive/proprietaire`];
  const data = { format: 1, titre: 'Envies', publieLe: day, volumes: [] };
  const publish = [{ key: mark, data: { uid: 'owner' } }, { key, data }];
  const db = start();
  assert.equal(start().write(owner, { key, data }), false, 'pas sans propriétaire');
  assert.equal(start().write(owner, { key: 'vitrines/court', data }, { key: 'vitrines/court/prive/proprietaire', data: { uid: 'owner' } }), false);
  assert.ok(db.write(owner, ...publish));
  assert.ok(db.get(null, key));
  assert.equal(db.list(null, 'vitrines'), false);
  assert.equal(db.get(null, mark), false);
  assert.equal(db.get(reader, mark), false);
  assert.ok(db.write(owner, { key, data: { ...data, titre: 'Autre' } }));
  assert.equal(db.write(reader, { key, data }), false);
  assert.equal(db.write(owner, { key, data: { ...data, courriel: 'x' } }), false);
  assert.equal(db.write(reader, { key: mark, delete: true }), false);
  assert.ok(db.write(owner, { key: mark, delete: true }, { key, delete: true }));
});

// Chaque ligne ne viole qu'une condition : la retirer des règles fait échouer l'essai.
test('Écritures presque bonnes, toutes refusées', () => {
  const no = (label, auth, documents, ...operations) => assert.equal(start(documents).write(auth, ...operations), false, label);
  const yes = (label, auth, documents, ...operations) => assert.ok(start(documents).write(auth, ...operations), label);
  const lib = (values) => ({ key: 'libraries/L', data: { ...library, ...values } });

  no('compte hors liste', unlisted, {}, { key: 'users/unlisted/settings/ui', data: {} });
  no('accès : champ en trop', admin, {}, { key: 'config/acces', data: { emails: [], maj: day, x: 1 } });
  no('accès : liste attendue', admin, {}, { key: 'config/acces', data: { emails: 'tous', maj: day } });

  const invite = { email: stranger.email, bibliotheque: 'L', nom: 'Maison', role: 'lecteur', proprietaire: 'owner', de: 'owner', cree: day };
  const place = `invitations/L__${stranger.email}`;
  no('invitation au nom d\'un autre', owner, {}, { key: place, data: { ...invite, proprietaire: 'reader' } });
  no('invitation mal rangée', owner, {}, { key: 'invitations/ailleurs', data: invite });
  no('courriel en capitales', owner, {}, { key: 'invitations/L__A@B.test', data: { ...invite, email: 'A@B.test' } });
  no('invité propriétaire', owner, {}, { key: place, data: { ...invite, role: 'proprietaire' } });
  no('invitation d\'un autre effacée', reader, { [place]: invite }, { key: place, delete: true });

  const id = '0123456789abcdef0123456789abcdef';
  const [show, mark] = [`vitrines/${id}`, `vitrines/${id}/prive/proprietaire`];
  const data = { format: 1, titre: 'Envies', publieLe: day, volumes: [] };
  const shown = { [show]: data, [mark]: { uid: 'owner' } };
  const publish = (values) => [{ key: mark, data: { uid: 'owner' } }, { key: show, data: { ...data, ...values } }];
  yes('vitrine témoin', owner, {}, ...publish({}));
  no('vitrine sans titre', owner, {}, ...publish({ titre: '' }));
  no('titre trop long', owner, {}, ...publish({ titre: 'x'.repeat(81) }));
  no('trop de volumes', owner, {}, ...publish({ volumes: Array(1001).fill({}) }));
  no('vitrine d\'un autre effacée', reader, shown, { key: show, delete: true });
  no('marque au nom d\'un autre', reader, {}, { key: mark, data: { uid: 'owner' } });
  no('marque : champ en trop', owner, {}, { key: mark, data: { uid: 'owner', x: 1 } });
  no('vitrine orpheline accaparée', reader, { [show]: data }, { key: mark, data: { uid: 'reader' } });

  const mine = newLibrary('stranger', 'Chez moi', day);
  const create = (values) => ({ key: 'libraries/neuve', data: { ...mine, ...values } });
  no('création avec un autre membre', stranger, {}, create({ membres: { stranger: 'proprietaire', owner: 'lecteur' } }));
  no('création sans être propriétaire', stranger, {}, create({ membres: { stranger: 'editeur' } }));
  no('création : identifiants faux', stranger, {}, create({ membresIds: ['stranger', 'owner'] }));
  no('création sans nom', stranger, {}, create({ nom: '' }));
  no('nom vidé', owner, {}, lib({ nom: '' }));
  no('membre sans rôle', owner, {}, lib({ membresIds: [...library.membresIds, 'stranger'] }));
  no('rôle inconnu', owner, {}, lib({ membres: { ...library.membres, reader: 'chef' } }));
  no('champ inconnu', owner, {}, lib({ secret: 1 }));
  no('propriétaire rétrogradé', owner, {}, lib({ membres: { ...library.membres, owner: 'editeur' } }));

  const joined = { membres: { ...library.membres, stranger: 'lecteur' }, membresIds: [...library.membresIds, 'stranger'], profils: { ...library.profils, stranger: profile(stranger) } };
  yes('arrivée témoin', stranger, { [place]: invite }, lib(joined));
  no('arrivée : nom changé', stranger, { [place]: invite }, lib({ ...joined, nom: 'Pris' }));
  no('arrivée : un autre promu', stranger, { [place]: invite }, lib({ ...joined, membres: { ...joined.membres, reader: 'editeur' } }));
  no('arrivée : profil d\'un autre', stranger, { [place]: invite }, lib({ ...joined, profils: { ...joined.profils, reader: { ...profile(reader), nom: 'Faux' } } }));
  no('arrivée : profil trafiqué', stranger, { [place]: invite }, lib({ ...joined, profils: { ...joined.profils, stranger: { ...profile(stranger), photo: 'x' } } }));
  for (const nom of [3, 'x'.repeat(101)]) no('nom de profil', reader, {}, lib({ profils: { ...library.profils, reader: { ...profile(reader), nom } } }));

  const left = { membres: without(library.membres, 'reader'), membresIds: ['owner', 'editor', 'other'], profils: without(library.profils, 'reader') };
  yes('départ témoin', reader, {}, lib(left));
  no('départ : nom changé', reader, {}, lib({ ...left, nom: 'Pris' }));
  no('départ avec un autre', reader, {}, lib({ membres: without(left.membres, 'other'), membresIds: ['owner', 'editor'], profils: left.profils }));
  no('départ : profil d\'un autre', reader, {}, lib({ ...left, profils: {} }));
  no('départ : profil laissé', reader, {}, lib({ ...left, profils: { ...left.profils, reader: { ...profile(reader), nom: 'Encore là' } } }));
  no('faux départ, pour écrire un profil', reader, {}, lib({ profils: { ...library.profils, reader: { photo: 'x' } } }));

  const gift = { key: 'libraries/L/reservations/v2', data: newReservation('reader', 'Rita', day) };
  no('cadeau au nom d\'un autre', other, {}, gift);
  no('cadeau : champ en trop', reader, {}, { ...gift, data: { ...gift.data, x: 1 } });
  no('cadeau : nom trop long', reader, {}, { ...gift, data: { ...gift.data, nom: 'x'.repeat(101) } });

  const request = (values, key = REQUEST) => ({ key, data: ask(reader, values) });
  no('demande d\'un autre', reader, {}, request({ de: 'other' }));
  no('demande mal rangée', reader, {}, request({}, 'libraries/L/demandes/ailleurs'));
  no('demande : nom trop long', reader, {}, request({ nom: 'x'.repeat(61) }));
  no('demande : titre trop long', reader, {}, request({ titre: 'x'.repeat(201) }));
  no('lecture au nom d\'un autre', reader, {}, { key: 'libraries/L/lectures/reader__v1', data: { uid: 'other' } });
});

test('L\'outil refuse ce qu\'il ne comprend pas, au lieu de deviner', () => {
  const rules = (when) => `rules_version = '2'; service cloud.firestore { match /databases/{database}/documents { match /a/{id} { allow read: if ${when}; } } }`;
  assert.ok(rulesDatabase(rules('true')).get(null, 'a/1'));
  assert.equal(rulesDatabase(rules('resource.data.x == 1')).get(null, 'a/1'), false, 'une erreur refuse');
  assert.ok(rulesDatabase(rules('resource.data.x == 1 || true')).get(null, 'a/1'), '… sauf si l\'autre branche accorde');
  assert.throws(() => rulesDatabase(rules('id.replace("a", "b") == id')));
  assert.throws(() => rulesDatabase(rules('id.split(id) == id')).get(null, 'a/1'), /non couverte/);
});
