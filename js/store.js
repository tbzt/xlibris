// État applicatif : compte, bibliothèques, volumes, lectures personnelles et réglages, synchronisés par Firestore.
// Firestore garde une copie locale : lecture et écriture fonctionnent hors ligne,
// l'envoi se fait au retour du réseau.

import { withPossessionDay } from './arrival.js';
import { localDay } from './day.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  arrayRemove,
  arrayUnion,
  deleteField,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { ADMIN_UID, firebaseConfig } from './firebase-config.js';
import {
  INVITE_ROLES, canEdit, cleanLibraryName, defaultLibraryName, invitationId, mainLibraryId, newLibrary, normalizeEmail,
  overlayItems, pickActiveLibrary, readingKey, readingRecord, readingSnapshot, sortLibraries, splitItem,
} from './libraries.js';
import { accessInbox, newAccessRequest } from './access.js';
import { newReservation, sharedReading, sharedReadingId } from './family.js';
import { ME, cleanReaders, mergeReaders, readerKey, readerName, readerOf, renamedReader, withLibraryReader, withReader, withoutReader } from './readers.js';
import { carryReading, compareVersions, unknownOf } from './keep.js';
import { APP_VERSION } from './version.js';
import { acceptedLink, buildCatalogue, catalogueId, catalogueKey, cleanSharing, linkId, newLink, readLinks, sharesNothing } from './circle.js';
import { cleanProfile } from './profile.js';
import { answers, assertFree, borrowedFromFriends, inbox, myRequest, newRequest, requestId } from './requests.js';
import { giveBack, lend } from './item-edit.js';
import { backupDates } from './backup.js';
import { departedReadings, isDeparture, newDeparture } from './departures.js';
import { isPhrase } from './phrases.js';
import { pinnedTags, savedSearches } from './search.js';
import { foldedShelves } from './folding.js';
import { migrateItem } from './catalog.js';
import { anthologiesOf } from './anthology.js';
import { newShowcaseId } from './showcase.js';
import { packOperations, sizeOf } from './batches.js';
import { upkeepPatch } from './upkeep.js';
import { guardianPatch } from './guardian.js';
import { DEVICE } from './device.js';
import { claim } from './lease.js';
import { changesBetween, headsOf, isGesture, newRevision, reconcile, sameValue, settleConflict, staleRevisions, valueAt, withChanges, withoutAnswered, withoutHollow } from './revision.js';

const SETTINGS_KEY = 'bibliotheque.ui'; // copie locale, pour afficher le bon thème avant la connexion
const SYNCED_KEY = 'bibliotheque.synchro.'; // + id de bibliothèque : date de la copie locale (Vérifier, S20)

const SETTING_VALUES = {
  style: ['classique', 'rayonnage', 'cabinet'], // S68 ; une ambiance par style (js/style.js)
  theme: ['velin', 'acajou', 'nuit'],
  rayonnageAmbiance: ['rayonnage', 'rayonnage-nuit'],
  cabinetAmbiance: ['cabinet', 'cabinet-clair', 'cabinet-nuit'],
  vue: ['etagere', 'mur', 'liste', 'archipel'], // archipel : S93 ; au Cabinet depuis S137, les deux autres styles ont la leur (js/style.js)
  vueRayonnage: ['etagere', 'mur', 'liste', 'archipel'],
  vueClassique: ['catalogue', 'etagere', 'mur', 'liste', 'archipel'],
  rangement: ['type', 'univers', 'genre', 'teinte'],
  // S48 : continues par défaut. Nouvelle clé : « tablettes » (S34) valait « separees » sans qu'on l'ait choisi.
  meuble: ['continues', 'separees'],
  murTaille: ['moyenne', 'petite', 'grande'], // taille des couvertures
  gardien: ['passe', 'reste'], // il passe de temps en temps dans la Collection, ou reste chez lui (js/ui/guardian-visit.js)
  scan: ['ajouter', 'verifier', 'rafale'],
  ajoutType: ['livre', 'bd', 'comics', 'jdr', 'manga', 'livrejeu'],
};

const ERROR_MESSAGES = {
  'permission-denied': 'Accès refusé par les règles Firestore (compte non autorisé, ou règles à publier).',
  'unauthenticated': 'Session expirée : reconnectez-vous.',
  'resource-exhausted': 'Quota Firestore dépassé pour aujourd\'hui.',
  'auth/popup-blocked': 'Le navigateur a bloqué la fenêtre de connexion. Autorisez les fenêtres pour ce site.',
  'auth/unauthorized-domain': 'Ce site n\'est pas autorisé dans Firebase (Authentication → Paramètres → Domaines autorisés).',
  'auth/network-request-failed': 'Connexion impossible : réseau indisponible.',
};
const SILENT_ERRORS = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

const app = initializeApp(firebaseConfig);
const auth = initializeAuth(app, {
  persistence: indexedDBLocalPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});
auth.languageCode = 'fr';
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
});

const state = {
  status: 'loading', // 'loading' | 'signed-out' | 'denied' | 'ready'
  user: null,
  libraries: [], // bibliothèques dont le compte est membre
  libraryId: null, // bibliothèque affichée
  legacyCopy: false, // ancienne copie d'avant les bibliothèques encore présente (S33 : rubrique des Réglages)
  rawItems: [], // volumes tels que stockés dans la bibliothèque
  lectures: new Map(), // lectures personnelles et des personnes sans compte, par clé readerKey
  readers: cleanReaders(null), // personnes sans compte et lecteur de chaque bibliothèque (S61)
  invitationsRecues: [], // invitations adressées à ce compte
  invitationsEnvoyees: [], // invitations envoyées par ce compte (bibliothèques possédées)
  reservations: new Map(), // réservations de cadeaux de la bibliothèque affichée (jamais lues par son propriétaire)
  gammes: new Map(), // listes de gammes lues dans les sources (users/{uid}/gammes, S55), toutes bibliothèques
  series: new Map(), // S106 : nombre de tomes d'une série finie, dit par l'utilisateur (users/{uid}/series), toutes bibliothèques
  demandes: [], // demandes d'emprunt : les miennes, et celles des bibliothèques que je gère (S78)
  demandesOuvertes: new Set(), // bibliothèques où les demandes sont permises (règles v6 publiées)
  liens: null, // liens d'amitié (S82) ; null tant qu'ils ne sont pas lus, ou si les règles v8 manquent
  catalogues: [], // copies limitées que des amis me montrent
  mesCatalogues: null, // les miennes, par bibliothèque ; null tant qu'elles ne sont pas lues
  partages: {}, // ce que chacune de mes bibliothèques montre au cercle (users/{uid}/settings/cercle)
  cercleErreur: '',
  monAcces: undefined, // S128 : ma demande d'accès ; undefined : pas lue, null : aucune, false : règles v9 absentes
  acces: { demandes: null, comptes: null, erreur: '' }, // S128 : demandes et comptes autorisés, lus par l'administrateur seul
  profil: null, // users/{uid}/settings/profil : nom choisi et ex-libris (S78)
  archipel: undefined, // S111 : users/{uid}/settings/archipel, { [bibliothèque]: places des îles } ; undefined tant qu'il n'est pas lu
  entretien: undefined, // S110 : users/{uid}/settings/entretien, { refus: { idVolume: [genre] } } ; undefined tant qu'il n'est pas lu
  expeditions: undefined, // S108 : users/{uid}/settings/expeditions, { [bibliothèque]: { liste, ecartees } } ; undefined tant qu'il n'est pas lu
  gardien: undefined, // users/{uid}/settings/gardien, js/guardian.js ; undefined tant qu'il n'est pas lu, null s'il n'existe pas
  trophees: undefined, // S107 : users/{uid}/settings/trophees, paliers obtenus ; undefined tant qu'il n'est pas lu, null s'il n'existe pas
  departs: new Map(), // S143 : volumes partis (users/{uid}/departs), toutes bibliothèques
  phrases: new Map(), // S142 : phrases du Récit (users/{uid}/phrases), toutes bibliothèques
  florileges: new Map(), // florilèges de ce compte (users/{uid}/florileges, S66), toutes bibliothèques
  vitrines: new Map(), // vitrines publiées par ce compte, par bibliothèque (users/{uid}/vitrines, S64)
  rafale: [], // codes scannés en rafale ou hors ligne (users/{uid}/rafale), toutes bibliothèques
  items: [], // volumes affichés : rawItems + lectures personnelles
  settings: cleanSettings(readLocalSettings()),
  pendingWrites: false,
  fromCache: true,
  syncedAt: null, // dernière réception du serveur pour la bibliothèque affichée (ISO), gardée sur l'appareil
  error: null,
};
const listeners = new Set();
let settingsRead = false; // réglages du compte lus au moins une fois
let stopSync = () => {};

function readLocalSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {};
  } catch {
    return {};
  }
}

/** Réglages connus, complétés par leurs valeurs par défaut ; ceux d'une version plus récente sont gardés tels quels (S77). */
function cleanSettings(raw) {
  const known = {
    ...Object.fromEntries(
      Object.entries(SETTING_VALUES).map(([name, allowed]) => [
        name,
        allowed.includes(raw?.[name]) ? raw[name] : allowed[0],
      ]),
    ),
    bibliotheque: typeof raw?.bibliotheque === 'string' ? raw.bibliotheque : '',
    partageLectures: raw?.partageLectures === true, // lectures visibles des membres (Bilan familial), sur accord
    raccourcis: pinnedTags(raw?.raccourcis), // S26 : étiquettes épinglées en raccourcis de la Collection
    sauvegardes: backupDates(raw?.sauvegardes), // S74 : dernière sauvegarde, tous appareils, et rappel remis à plus tard
    collation: raw?.collation && typeof raw.collation === 'object' && !Array.isArray(raw.collation) ? raw.collation : {}, // S140 : { idBibliothèque: { plusTard, versions } }, l'invitation remise
    recherches: savedSearches(raw?.recherches), // S72 : recherches gardées en raccourcis
    etageresRepliees: foldedShelves(raw?.etageresRepliees), // S37 : étagères repliées (clés de folding.js)
    version: /^\d+\.\d+\.\d+$/.test(raw?.version ?? '') ? raw.version : '', // S77 : la plus récente ouverte avec ce compte
  };
  return { ...unknownOf(raw, Object.keys(known)), ...known };
}

const describe = (error) => ERROR_MESSAGES[error.code] ?? `Erreur : ${error.message}`;

function update(changes) {
  Object.assign(state, changes);
  for (const listener of listeners) listener();
}

/** Appelé à chaque changement d'état ; retourne la fonction de désabonnement. */
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getStatus = () => state.status;
export const getUser = () => state.user;
/** Tableau remplacé (jamais modifié) à chaque changement : comparable par référence. */
export const getItems = () => state.items;
export const getItem = (id) => state.items.find((item) => item.id === id);
export const getSettings = () => state.settings;
export const getSync = () => ({ pendingWrites: state.pendingWrites, pendingCount: state.pendingCount ?? 0, fromCache: state.fromCache, syncedAt: state.syncedAt, error: state.error });
export const getLibraries = () => state.libraries;
export const getLibrary = () => state.libraries.find(({ id }) => id === state.libraryId) ?? null;
export const canEditLibrary = () => canEdit(getLibrary(), state.user?.uid);
/** Lectures personnelles de toutes les bibliothèques : [{ key, bibliotheque, item, lecture, etats, volume }]. */
export const getReadings = () => [...state.lectures].map(([key, record]) => ({ ...record, key }));
export const getReceivedInvitations = () => state.invitationsRecues;
export const getSentInvitations = () => state.invitationsEnvoyees;
export const getReservation = (itemId) => state.reservations.get(itemId) ?? null;
export const getBurst = () => state.rafale;
/** Liste de référence d'une gamme (js/ranges.js), ou undefined si elle n'a jamais été lue. */
export const getRange = (id) => state.gammes.get(id);

function libraryPath(...segments) {
  if (!state.user) throw new Error('Connectez-vous pour modifier la bibliothèque.');
  if (!state.libraryId) throw new Error('Aucune bibliothèque ouverte.');
  return ['libraries', state.libraryId, ...segments];
}
const itemRef = (id) => doc(db, ...libraryPath('items', id));
const photoRef = (id) => doc(db, ...libraryPath('photos', id));
const readingRef = (key) => doc(db, 'users', state.user.uid, 'lectures', key);
const sharedReadingRef = (libId, itemId, reader = ME) => doc(db, 'libraries', libId, 'lectures', sharedReadingId(state.user.uid, itemId, reader));
/** Personnes dont une lecture peut exister pour un volume : le compte, puis ses proches sans compte. */
const everyReader = () => [ME, ...state.readers.personnes.map(({ id }) => id)];
const nameFor = (reader) => readerName(state.readers, reader) || getProfile().nom;
const reservationRef = (itemId) => doc(db, ...libraryPath('reservations', itemId));

/** Les écritures ne sont pas attendues : hors ligne, leur confirmation n'arrive qu'au retour du réseau. */
function track(promise) {
  promise.catch((error) => update({ error: describe(error) }));
  return promise;
}

/** Opération d'écriture avec la taille de son document (packOperations). */
const weighed = (operation, data) => Object.assign(operation, { size: sizeOf(data) });

/**
 * Envoie les opérations par lots, dans l'ordre ; la promesse se résout quand tous les lots sont confirmés. S129 : un document effacé
 * ailleurs fait refuser tout le lot ; ses opérations sont alors reprises une par une, et la fiche modifiée ici revient entière
 * (operation.recreate) : une modification n'est jamais perdue parce que le volume a été supprimé sur un autre appareil.
 */
function commitInBatches(operations) {
  return Promise.all(packOperations(operations).map((lot) => {
    const batch = writeBatch(db);
    for (const operation of lot) operation(batch);
    return track(batch.commit().catch((error) => {
      if (error.code !== 'not-found') throw error;
      return Promise.all(lot.map((operation) => sendAlone(operation).catch((refusal) => {
        if (refusal.code !== 'not-found') throw refusal;
        return operation.recreate ? sendAlone(operation.recreate) : undefined;
      })));
    }));
  }));
}
function sendAlone(operation) {
  const batch = writeBatch(db);
  operation(batch);
  return batch.commit();
}

// --- Écrire ce qui change, et rien d'autre (S129, js/revision.js) ---

/**
 * Porté par chaque volume affiché, et recopié par { ...item } : le volume et la lecture stockés dont il vient. C'est par rapport à eux
 * qu'une modification se mesure, même si un autre appareil a changé la fiche entre-temps. Un symbole : ni Firestore, ni une sauvegarde
 * ne le voient. Un volume venu d'ailleurs (sauvegarde) n'en a pas ; il se mesure alors à l'état présent.
 */
const ORIGIN = Symbol('origine');
const markOrigin = (item, volume, lecture) => Object.assign(item, { [ORIGIN]: { volume, lecture } });

const revisions = new Map(); // chemin du document → ses révisions, telles que lues ou tout juste écrites
const gestures = new Map(); // chemin du document → [{ from, to, paths }] : ce que cette visite y a écrit, pour « Annuler »
const deletedHere = new Set(); // chemins effacés ici : à recréer entiers
const FOLLOWING = new Set(['dates', 'maj', 'volume', 'bibliotheque', 'item']); // suivent toute écriture : à eux seuls, pas un changement
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Une lecture réunie de deux appareils peut n'avoir que des parties notées : le statut et les états ont leur valeur vide. */
const asReading = (record) => ({ ...record, lecture: { statut: null, debut: null, fin: null, ...record.lecture }, etats: record.etats ?? [] });

/** Sépare un document lu de ses révisions, gardées à part : le reste de l'application ne les voit pas. */
function unpack(path, data) {
  const { revisions: found, ...rest } = data;
  if (found?.length) revisions.set(path, found);
  else revisions.delete(path);
  return withoutHollow(rest);
}

/**
 * Ce qu'un enregistrement change vraiment. Remettre une fiche telle qu'elle était au départ, c'est « Annuler » : seuls les champs que les
 * gestes d'ici ont touchés depuis reviennent ; ce qu'un autre appareil a écrit entre-temps reste.
 */
function changesFor(path, before, after) {
  const changes = changesBetween(before, after);
  const written = gestures.get(path) ?? [];
  if (Object.keys(changes).some((field) => !FOLLOWING.has(field))) {
    gestures.set(path, [...written, { from: before, to: after, paths: Object.keys(changes) }].slice(-20));
    return changes;
  }
  const first = written.findIndex(({ from }) => from === before || !Object.keys(changesBetween(from, before)).length);
  if (first < 0) return {};
  const since = written.slice(first);
  gestures.set(path, written.slice(0, first));
  const paths = new Set([...since.flatMap((gesture) => gesture.paths), 'dates']);
  const { to } = since.at(-1);
  return Object.fromEntries([...paths].filter((field) => !sameValue(valueAt(to, field), valueAt(before, field)))
    .map((field) => [field, { ...(valueAt(to, field) === undefined ? {} : { avant: valueAt(to, field) }), ...(valueAt(before, field) === undefined ? {} : { apres: valueAt(before, field) }) }]));
}

/** Champs à écrire pour ces changements, avec leur révision. Met à jour les révisions connues : deux gestes de suite se suivent. */
function patchOf(path, changes, revision) {
  const patch = Object.fromEntries(Object.entries(changes).map(([field, { apres }]) => [field, apres === undefined ? deleteField() : apres]));
  const known = revisions.get(path) ?? [];
  const made = revision ?? (isGesture(changes) ? newRevision(changes, known, { id: newId(), le: now(), par: DEVICE }) : null);
  const stale = made ? staleRevisions(known) : [];
  if (made) {
    patch.revisions = arrayUnion(made);
    revisions.set(path, [...known.filter((entry) => !stale.includes(entry) && entry.id !== made.id), made]);
  }
  return { patch, stale };
}

/** Écrit ces changements dans un document qui existe ; whole : la fiche entière, si elle a été effacée ailleurs. */
function changeOperation(ref, changes, { revision, whole = null } = {}) {
  if (!Object.keys(changes).length && !revision) return null;
  const { patch, stale } = patchOf(ref.path, changes, revision);
  const operation = weighed((batch) => {
    batch.update(ref, patch);
    if (stale.length) batch.update(ref, { revisions: arrayRemove(...stale) });
  }, Object.fromEntries(Object.entries(changes).map(([field, { apres }]) => [field, apres ?? null])));
  if (whole) operation.recreate = (batch) => batch.set(ref, whole);
  return operation;
}

/** Une lecture existe ou non selon l'appareil : { merge } convient aux deux, champ par champ. */
function mergeOperation(ref, changes, revision) {
  if (!Object.keys(changes).length && !revision) return null;
  const { patch, stale } = patchOf(ref.path, changes, revision);
  const data = {};
  for (const [field, value] of Object.entries(patch)) {
    const [section, part] = field.split('.');
    if (part) data[section] = { ...data[section], [part]: value };
    else data[section] = value;
  }
  return (batch) => {
    batch.set(ref, data, { mergeFields: Object.keys(patch) });
    if (stale.length) batch.update(ref, { revisions: arrayRemove(...stale) });
  };
}

/** Réunit les branches de ce document, si deux appareils l'ont modifié sans se voir. */
function reunion(ref, data, options) {
  const found = reconcile(data, revisions.get(ref.path), options);
  return found && changeOperation(ref, found.changes, { revision: found.revision });
}

const toRecord = ({ id, ...record }) => record;
const now = () => new Date().toISOString();

const overlays = new WeakMap(); // volume stocké → volume affiché (overlayItems)

function overlaid(rawItems = state.rawItems, lectures = state.lectures, libraryId = state.libraryId, reader = readerOf(state.readers, libraryId)) {
  return overlayItems(rawItems, (item) => lectures.get(readerKey(libraryId, item.id, reader)), state.items, overlays, markOrigin);
}

/** Lecture personnelle à écrire, avec ce qu'une version plus récente y a mis (S77) ; null s'il n'y a rien à garder. */
const readingToWrite = (item, reader) => carryReading(
  readingRecord(state.libraryId, item, now(), reader),
  state.lectures.get(readerKey(state.libraryId, item.id, reader)),
  () => ({ bibliotheque: state.libraryId, item: item.id, lecture: { statut: null, debut: null, fin: null }, etats: [], volume: readingSnapshot(item), maj: now(), ...(reader ? { lecteur: reader } : {}) }),
);

/**
 * Écriture (ou effacement) de la lecture personnelle d'un volume, à ajouter à un lot ; avec le partage des
 * lectures (Réglages), sa copie dans la bibliothèque, lisible par les membres (Bilan familial).
 */
function readingOperations(item, reader = readerOf(state.readers, state.libraryId)) {
  const key = readerKey(state.libraryId, item.id, reader);
  const ref = readingRef(key);
  const known = state.lectures.get(key);
  const record = readingToWrite(item, reader);
  const origin = item[ORIGIN]?.lecture;
  const before = known && item[ORIGIN] && (origin?.lecteur ?? ME) === reader ? origin : known; // la lecture dont on est parti ; effacée, elle se récrit entière
  const operations = [];
  let kept = record;
  if (record) {
    const changes = Object.fromEntries(Object.entries(changesFor(ref.path, before ?? {}, record)).filter(([field]) => !FOLLOWING.has(field)));
    if (Object.keys(changes).length) {
      // Effacée ailleurs, la lecture renaît complète : de quoi elle parle part avec chaque changement.
      const whole = { ...changes, ...Object.fromEntries(['bibliotheque', 'item', 'volume', 'maj', ...(record.lecteur ? ['lecteur'] : [])].map((field) => [field, { apres: record[field] }])) };
      operations.push(mergeOperation(ref, whole));
      kept = asReading(withChanges(known ?? {}, whole));
    } else kept = known ?? record;
  } else if (known) {
    gestures.set(ref.path, [...(gestures.get(ref.path) ?? []), { from: before, to: {}, paths: Object.keys(changesBetween(before, {})) }]);
    revisions.delete(ref.path);
    operations.push((batch) => batch.delete(ref));
    kept = null;
  } else kept = null;
  if (operations.length) {
    const lectures = new Map(state.lectures);
    if (kept) lectures.set(key, kept);
    else lectures.delete(key);
    state.lectures = lectures; // deux gestes de suite partent de l'état présent
  }
  if (state.settings.partageLectures && operations.length) {
    const shared = sharedReading(state.user.uid, nameFor(reader), kept);
    const copy = sharedReadingRef(state.libraryId, item.id, reader);
    if (shared) operations.push((batch) => batch.set(copy, shared));
    else if (known) operations.push((batch) => batch.delete(copy));
  }
  return operations;
}

/** Volume commun + lecture personnelle : deux documents, un seul lot. S129 : seuls les champs changés partent, sauf pour un nouveau volume. */
function itemOperations(item, given = item.dates, reader = undefined) {
  const { shared } = splitItem(item);
  const dates = withPossessionDay(state.rawItems.find(({ id }) => id === item.id), item, given, localDay()); // S141
  const record = { ...toRecord(shared), ...(dates ? { dates } : {}) };
  const ref = itemRef(item.id);
  const known = state.rawItems.find(({ id }) => id === item.id);
  if (!known || deletedHere.has(ref.path)) {
    deletedHere.delete(ref.path);
    gestures.delete(ref.path);
    revisions.delete(ref.path);
    return [weighed((batch) => batch.set(ref, record), record), ...readingOperations(item, reader)];
  }
  const origin = toRecord(item[ORIGIN]?.volume ?? known);
  const changes = changesFor(ref.path, origin, withoutAnswered(origin, record));
  const changed = Object.keys(changes).some((field) => !FOLLOWING.has(field)) ? changeOperation(ref, changes, { whole: record }) : null;
  return [changed, ...readingOperations(item, reader)].filter(Boolean);
}

// --- Synchronisation ---

let stopItems = () => {};
let stopReservations = () => {};
let openedLibraryId = null; // bibliothèque dont les volumes sont écoutés

/**
 * Réservations de cadeaux de la bibliothèque affichée, pour un membre qui n'en est pas le propriétaire
 * (les règles les refusent au propriétaire : il ne doit pas voir ce qu'on lui offre).
 */
function openReservations(libraryId) {
  stopReservations();
  stopReservations = () => {};
  const library = state.libraries.find(({ id }) => id === libraryId);
  update({ reservations: new Map() });
  if (!library || library.proprietaire === state.user?.uid) return;
  stopReservations = onSnapshot(collection(db, 'libraries', libraryId, 'reservations'), (snapshot) => {
    if (state.libraryId !== libraryId) return;
    update({ reservations: new Map(snapshot.docs.map((document) => [document.id, document.data()])) });
  }, () => update({ reservations: new Map() })); // règles pas encore publiées : pas de réservations
}

/**
 * Demandes d'emprunt (S78) des bibliothèques partagées : toutes si je les gère, sinon les miennes. Règles v6 pas encore publiées :
 * l'écoute est refusée, et l'application ne propose rien.
 */
const requestWatches = new Map(); // bibliothèque → { all, stop, list }
function closeRequests() {
  for (const { stop } of requestWatches.values()) stop();
  requestWatches.clear();
}
function openRequests() {
  const uid = state.user?.uid;
  // Bibliothèque partagée avec des membres, ou montrée à des amis (S82).
  const shared = new Map(state.libraries.filter(({ id, pending, membresIds }) => !pending && ((membresIds?.length ?? 0) > 1 || state.mesCatalogues?.has(id))).map((library) => [library.id, canEdit(library, uid)]));
  for (const { bibliotheque } of state.catalogues) if (!shared.has(bibliotheque)) shared.set(bibliotheque, false);
  const publish = () => update({
    demandes: [...requestWatches].flatMap(([bibliotheque, { list }]) => (list ?? []).map((request) => ({ ...request, bibliotheque }))),
    demandesOuvertes: new Set([...requestWatches].filter(([, { list }]) => list).map(([id]) => id)),
  });
  let changed = false;
  for (const [id, watch] of requestWatches) {
    if (shared.get(id) === watch.all) continue;
    watch.stop();
    requestWatches.delete(id);
    changed = true;
  }
  for (const [id, all] of shared) {
    if (requestWatches.has(id)) continue;
    const watch = { all, list: null, stop: () => {} };
    requestWatches.set(id, watch);
    const source = collection(db, 'libraries', id, 'demandes');
    watch.stop = onSnapshot(all ? source : query(source, where('de', '==', uid)), (snapshot) => {
      if (requestWatches.get(id) !== watch) return;
      watch.list = snapshot.docs.map((document) => ({ ...document.data(), id: document.id }));
      publish();
    }, () => {});
  }
  if (changed) publish();
}

/**
 * Cercle d'amis (S82) : liens reçus et envoyés, catalogues qu'on me montre, les miens et leurs réglages. Règles v8 pas encore
 * publiées : tout est refusé, liens reste null et l'application ne propose rien.
 */
function openCircle({ uid, email }) {
  const parts = { envoyes: null, recus: null };
  const links = (part) => (snapshot) => {
    parts[part] = snapshot.docs.map((document) => ({ ...document.data(), id: document.id }));
    if (!parts.envoyes || !parts.recus) return;
    update({ liens: [...new Map([...parts.envoyes, ...parts.recus].map((link) => [link.id, link])).values()] });
    planCatalogue();
  };
  const quiet = () => {};
  const stops = [
    onSnapshot(query(collection(db, 'liens'), where('de', '==', uid)), links('envoyes'), quiet),
    onSnapshot(query(collection(db, 'liens'), where('vers', '==', normalizeEmail(email ?? ''))), links('recus'), quiet),
    onSnapshot(query(collection(db, 'catalogues'), where('lecteurs', 'array-contains', uid)), (snapshot) => {
      update({ catalogues: snapshot.docs.map((document) => document.data()).filter(({ de, volumes }) => de !== uid && Array.isArray(volumes)) });
      openRequests();
    }, quiet),
    onSnapshot(query(collection(db, 'catalogues'), where('de', '==', uid)), (snapshot) => {
      update({ mesCatalogues: new Map(snapshot.docs.map((document) => [document.data().bibliotheque, document.data()])) });
      openRequests();
      planCatalogue();
    }, quiet),
    onSnapshot(doc(db, 'users', uid, 'settings', 'cercle'), (snapshot) => {
      update({ partages: snapshot.data()?.partages ?? {} });
      planCatalogue();
    }, quiet),
  ];
  listeners.add(planCatalogue); // volumes, profil ou bibliothèque changés
  return () => {
    clearTimeout(cataloguePlan);
    listeners.delete(planCatalogue);
    for (const stop of stops) stop();
  };
}

const CATALOGUE_DELAY_MS = 4000; // plusieurs gestes de suite ne font qu'une écriture
let cataloguePlan = 0;
let catalogueInputs = [];
/** Met à jour la copie montrée au cercle, si elle a changé. Rien n'est écrit tant que tout n'est pas lu du serveur. */
function planCatalogue() {
  const inputs = [state.items, state.liens, state.partages, state.mesCatalogues, state.profil, state.libraries, state.libraryId, state.fromCache];
  if (inputs.every((value, index) => value === catalogueInputs[index])) return;
  catalogueInputs = inputs;
  clearTimeout(cataloguePlan);
  cataloguePlan = setTimeout(syncCatalogues, CATALOGUE_DELAY_MS);
}
function syncCatalogues() {
  const { uid } = state.user ?? {};
  if (!uid || state.status !== 'ready' || state.fromCache || !state.liens || !state.mesCatalogues || !navigator.onLine) return;
  const friends = getCircle().amis.map((friend) => friend.uid).sort();
  const library = getLibrary();
  // Les copies des autres bibliothèques : seuls leurs lecteurs peuvent être à jour sans en lire les volumes.
  for (const [id, copy] of state.mesCatalogues) {
    if (id !== library?.id && JSON.stringify([...copy.lecteurs].sort()) !== JSON.stringify(friends)) track(updateDoc(doc(db, 'catalogues', catalogueId(uid, id)), { lecteurs: friends }));
  }
  if (library?.proprietaire !== uid) return;
  const known = state.mesCatalogues.get(library.id);
  const ref = doc(db, 'catalogues', catalogueId(uid, library.id));
  const sharing = cleanSharing(state.partages[library.id]);
  if (sharesNothing(sharing) || !friends.length) {
    if (known) track(deleteDoc(ref));
    return;
  }
  try {
    const copy = JSON.parse(JSON.stringify(buildCatalogue({ uid, ...getProfile() }, library, state.items, sharing, friends, localDay())));
    if (!known || catalogueKey(known) !== catalogueKey(copy)) track(setDoc(ref, copy));
    if (state.cercleErreur) update({ cercleErreur: '' });
  } catch (error) {
    if (state.cercleErreur !== error.message) update({ cercleErreur: error.message });
  }
}
/** S129 : fiches modifiées sur deux appareils qui ne se voyaient pas. Seulement ce que le serveur a confirmé ; le refaire ne change rien. */
function reunite(snapshot, options = {}) {
  if (!options.personnel && !canEditLibrary()) return;
  const operations = snapshot.docs.filter((document) => headsOf(revisions.get(document.ref.path)).length > 1)
    .map((document) => { const { revisions: ignored, ...data } = document.data(); return reunion(document.ref, data, options); }).filter(Boolean);
  if (operations.length) commitInBatches(operations);
}
let creatingMainLibrary = false;
let mainLibraryChecked = false; // bibliothèque principale et migration vérifiées pour ce compte

function openLibrary(libraryId, attempt = 0) {
  if (libraryId === openedLibraryId && attempt === 0) return;
  stopItems();
  stopItems = () => {};
  openedLibraryId = libraryId;
  if (!libraryId) {
    update({ libraryId: null, rawItems: [], items: [] });
    return;
  }
  update({ libraryId, rawItems: [], items: [], syncedAt: localStorage.getItem(SYNCED_KEY + libraryId) });
  openReservations(libraryId);
  stopItems = onSnapshot(collection(db, 'libraries', libraryId, 'items'), { includeMetadataChanges: true }, (snapshot) => {
    if (state.libraryId !== libraryId) return;
    const changed = state.status !== 'ready' || snapshot.docChanges().length > 0;
    // S27 : un volume d'avant (cd, vinyle) est lu sous sa forme actuelle (album + support), réécrit à sa prochaine modification.
    // S123 : un volume inchangé reste le même objet ; une saisie en cours dans l'Entretien n'est pas perdue quand un autre volume change.
    const touched = new Set(snapshot.docChanges().map(({ doc: document }) => document.id));
    const known = new Map(state.rawItems.map((item) => [item.id, item]));
    const rawItems = changed ? snapshot.docs.map((document) => (!touched.has(document.id) && known.get(document.id)) || migrateItem({ ...unpack(document.ref.path, document.data()), id: document.id })) : state.rawItems;
    let { syncedAt } = state;
    if (!snapshot.metadata.fromCache) {
      syncedAt = now();
      localStorage.setItem(SYNCED_KEY + libraryId, syncedAt);
    }
    update({
      syncedAt,
      status: 'ready',
      rawItems,
      items: changed ? overlaid(rawItems) : state.items,
      pendingWrites: snapshot.metadata.hasPendingWrites,
      pendingCount: snapshot.metadata.hasPendingWrites ? snapshot.docs.filter((document) => document.metadata.hasPendingWrites).length : 0, // S85
      fromCache: snapshot.metadata.fromCache,
    });
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) reunite(snapshot);
  }, (error) => {
    if (state.libraryId !== libraryId) return;
    // Refus juste après la création ou un changement de droits : nouvel essai, puis abandon.
    if (error.code === 'permission-denied' && attempt < 3) {
      setTimeout(() => {
        if (openedLibraryId === libraryId) openLibrary(libraryId, attempt + 1);
      }, 1500 * (attempt + 1));
      return;
    }
    update({ status: 'ready', error: describe(error) });
  });
}

/** Bibliothèque à afficher d'après les réglages ; rouvre l'écoute des volumes si elle change. */
let readersLoaded = false; // S61 : pas d'écran avant de savoir qui lit où, une lecture irait à la mauvaise personne
function applyActiveLibrary() {
  if (!state.user || !readersLoaded) return;
  const confirmed = state.libraries.filter(({ pending }) => !pending);
  const wanted = pickActiveLibrary(state.libraries, state.settings.bibliotheque, state.user.uid);
  // Une bibliothèque tout juste créée s'ouvre quand le serveur l'a enregistrée (instantané suivant).
  if (confirmed.some(({ id }) => id === wanted)) openLibrary(wanted);
}

/**
 * Première ouverture avec les bibliothèques : crée la bibliothèque principale (identifiant = compte)
 * et y copie les volumes et photos de l'ancien emplacement users/{uid}. L'ancienne copie est conservée.
 */
async function ensureMainLibrary(user) {
  if (creatingMainLibrary) return;
  creatingMainLibrary = true;
  const { uid } = user;
  try {
    const libraryRef = doc(db, 'libraries', mainLibraryId(uid));
    const migrationRef = doc(db, 'users', uid, 'settings', 'migration');
    const [library, migration] = await Promise.all([getDocFromServer(libraryRef), getDocFromServer(migrationRef)]);
    if (!library.exists()) await setDoc(libraryRef, newLibrary(uid, defaultLibraryName(user.displayName), now()));
    if (migration.data()?.bibliotheques) {
      mainLibraryChecked = true;
      update({ legacyCopy: migration.data().ancienneCopie === true });
      return;
    }
    const [oldItems, oldPhotos] = await Promise.all([
      getDocs(collection(db, 'users', uid, 'items')),
      getDocs(collection(db, 'users', uid, 'photos')),
    ]);
    const libraryId = mainLibraryId(uid);
    const operations = [];
    for (const document of oldItems.docs) {
      const item = { ...document.data(), id: document.id };
      const { shared } = splitItem(item);
      operations.push((batch) => batch.set(doc(db, 'libraries', libraryId, 'items', item.id), toRecord(shared)));
      const record = readingRecord(libraryId, item, now());
      if (record) operations.push((batch) => batch.set(doc(db, 'users', uid, 'lectures', readingKey(libraryId, item.id)), record));
    }
    for (const document of oldPhotos.docs) {
      operations.push((batch) => batch.set(doc(db, 'libraries', libraryId, 'photos', document.id), document.data()));
    }
    await commitInBatches(operations);
    await setDoc(migrationRef, {
      bibliotheques: now(), volumes: oldItems.size, photos: oldPhotos.size, ancienneCopie: oldItems.size > 0 || oldPhotos.size > 0,
    });
    mainLibraryChecked = true;
    update({ legacyCopy: oldItems.size > 0 || oldPhotos.size > 0 });
  } catch (error) {
    console.warn('Bibliothèque principale / migration :', error);
    if (error.code === 'permission-denied') refuse(error, user);
    else update({ status: 'ready', error: describe(error) });
  } finally {
    creatingMainLibrary = false;
  }
}

/**
 * S128 : refusé par les règles, le compte suit sa propre demande d'accès. Acceptée, elle est effacée et tout se rouvre ; si le compte reste
 * refusé malgré cela, il n'y a plus de demande, donc pas de boucle.
 */
let stopMyAccess = null;
function refuse(error, user) {
  update({ status: 'denied', error: describe(error) });
  if (stopMyAccess) return;
  const ref = doc(db, 'demandesAcces', user.uid);
  stopMyAccess = onSnapshot(ref, { includeMetadataChanges: true }, async (snapshot) => {
    if (snapshot.metadata.hasPendingWrites || (snapshot.metadata.fromCache && !snapshot.exists())) return; // seulement ce que le serveur a confirmé
    const request = snapshot.data() ?? null;
    if (request?.etat !== 'acceptee') {
      update({ monAcces: request });
      return;
    }
    if (snapshot.metadata.fromCache) return;
    await deleteDoc(ref).catch(() => {});
    if (state.user?.uid !== user.uid || state.status !== 'denied') return;
    stopSync();
    mainLibraryChecked = false;
    readersLoaded = false;
    update({ status: 'loading', error: null, monAcces: undefined });
    stopSync = startSync(user);
  }, () => update({ monAcces: false }));
}

/** S128 : demandes et comptes autorisés, pour l'administrateur seul. */
function openAccess(uid) {
  if (uid !== ADMIN_UID) return () => {};
  const set = (values) => update({ acces: { ...state.acces, ...values } });
  const stops = [
    onSnapshot(collection(db, 'demandesAcces'), (snapshot) => set({ demandes: snapshot.docs.map((document) => ({ ...document.data(), id: document.id })), erreur: '' }), (error) => set({ erreur: describe(error) })),
    onSnapshot(doc(db, 'config', 'acces'), (snapshot) => set({ comptes: snapshot.data()?.emails ?? [] }), () => set({ comptes: [] })),
  ];
  return () => { for (const stop of stops) stop(); };
}

function startSync(user) {
  const { uid } = user;
  const stopSettings = onSnapshot(doc(db, 'users', uid, 'settings', 'ui'), (snapshot) => {
    if (!snapshot.exists()) return;
    const settings = cleanSettings(snapshot.data());
    settingsRead = true;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    update({ settings });
    applyActiveLibrary();
    // S77 : les appareils en retard sauront qu'une version plus récente existe.
    if (!snapshot.metadata.fromCache && compareVersions(settings.version, APP_VERSION) < 0) saveSettings({ ...settings, version: APP_VERSION });
  }, (error) => update({ error: describe(error) }));

  const stopBurst = onSnapshot(collection(db, 'users', uid, 'rafale'), (snapshot) => {
    update({ rafale: snapshot.docs.map((document) => document.data()) });
  }, (error) => update({ error: describe(error) }));

  const stopRanges = onSnapshot(collection(db, 'users', uid, 'gammes'), (snapshot) => {
    update({ gammes: new Map(snapshot.docs.map((document) => [document.id, document.data()])) });
  }, (error) => update({ error: describe(error) }));

  const stopSeries = onSnapshot(collection(db, 'users', uid, 'series'), (snapshot) => { // S106
    update({ series: new Map(snapshot.docs.map((document) => [document.id, document.data()])) });
  }, (error) => update({ error: describe(error) }));

  const stopDepartures = onSnapshot(collection(db, 'users', uid, 'departs'), (snapshot) => { // S143
    update({ departs: new Map(snapshot.docs.map((document) => [document.id, document.data()]).filter(([, departure]) => isDeparture(departure))) });
  }, (error) => update({ error: describe(error) }));
  const stopPhrases = onSnapshot(collection(db, 'users', uid, 'phrases'), (snapshot) => { // S142
    update({ phrases: new Map(snapshot.docs.map((document) => [document.id, document.data()]).filter(([, phrase]) => isPhrase(phrase))) });
  }, (error) => update({ error: describe(error) }));

  const stopAnthologies = onSnapshot(collection(db, 'users', uid, 'florileges'), (snapshot) => {
    update({ florileges: new Map(snapshot.docs.map((document) => [document.id, document.data()])) });
  }, (error) => update({ error: describe(error) }));

  const stopShowcases = onSnapshot(collection(db, 'users', uid, 'vitrines'), (snapshot) => {
    update({ vitrines: new Map(snapshot.docs.map((document) => [document.id, document.data()])) });
  }, (error) => update({ error: describe(error) }));

  const stopReaders = onSnapshot(doc(db, 'users', uid, 'settings', 'lecteurs'), (snapshot) => {
    const readers = cleanReaders(snapshot.data());
    readersLoaded = true;
    Object.assign(state, { readers });
    update({ items: overlaid() });
    applyActiveLibrary();
  }, (error) => {
    readersLoaded = true;
    update({ error: describe(error) });
    applyActiveLibrary();
  });

  const stopCircle = openCircle(user);
  const stopAccess = openAccess(uid);

  const stopProfile = onSnapshot(doc(db, 'users', uid, 'settings', 'profil'), (snapshot) => update({ profil: snapshot.data() ?? null }), () => {});
  const stopUpkeep = onSnapshot(doc(db, 'users', uid, 'settings', 'entretien'), (snapshot) => update({ entretien: snapshot.data() ?? null }), () => {}); // S110
  // S111 : hors ligne et jamais lu ici, un document « absent » ne prouve rien : on attend, plutôt que d'écraser la carte d'un autre appareil.
  const stopPlaces = onSnapshot(doc(db, 'users', uid, 'settings', 'archipel'), (snapshot) => {
    if (snapshot.exists() || !snapshot.metadata.fromCache) update({ archipel: snapshot.data() ?? null });
  }, () => {});
  const stopExpeditions = onSnapshot(doc(db, 'users', uid, 'settings', 'expeditions'), (snapshot) => update({ expeditions: snapshot.data() ?? null }), () => {}); // S108
  const stopTrophies = onSnapshot(doc(db, 'users', uid, 'settings', 'trophees'), (snapshot) => update({ trophees: snapshot.data() ?? null }), () => {}); // S107

  // Hors ligne et jamais lu ici, un document « absent » ne prouve rien : on attend le serveur, sans quoi ses traits datés deviendraient
  // « déjà là ». Les changements d'origine comptent : au retour du réseau, seule l'absence confirmée change.
  const stopGuardian = onSnapshot(doc(db, 'users', uid, 'settings', 'gardien'), { includeMetadataChanges: true }, (snapshot) => {
    if (!snapshot.exists() && snapshot.metadata.fromCache) return;
    const gardien = snapshot.data() ?? null;
    if (state.gardien === undefined || JSON.stringify(gardien) !== JSON.stringify(state.gardien)) update({ gardien });
  }, () => {});

  const stopReadings = onSnapshot(collection(db, 'users', uid, 'lectures'), { includeMetadataChanges: true }, (snapshot) => {
    if (snapshot.docChanges().length || !state.lectures.size) {
      const lectures = new Map(snapshot.docs.map((document) => [document.id, asReading(unpack(document.ref.path, document.data()))]));
      update({ lectures, items: overlaid(state.rawItems, lectures) });
    }
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) reunite(snapshot, { personnel: true });
  }, (error) => update({ error: describe(error) }));

  // Invitations : reçues (courriel du compte) et envoyées (bibliothèques possédées).
  const asList = (snapshot) => snapshot.docs.map((document) => ({ ...document.data(), id: document.id }));
  const stopReceived = user.email ? onSnapshot(
    query(collection(db, 'invitations'), where('email', '==', normalizeEmail(user.email))),
    (snapshot) => update({ invitationsRecues: asList(snapshot) }),
    (error) => update({ error: describe(error) }),
  ) : () => {};
  const stopSent = onSnapshot(
    query(collection(db, 'invitations'), where('proprietaire', '==', uid)),
    (snapshot) => update({ invitationsEnvoyees: asList(snapshot) }),
    (error) => update({ error: describe(error) }),
  );

  const librariesQuery = query(collection(db, 'libraries'), where('membresIds', 'array-contains', uid));
  const stopLibraries = onSnapshot(librariesQuery, { includeMetadataChanges: true }, (snapshot) => {
    // pending : créée sur cet appareil, pas encore confirmée par le serveur (ses volumes ne sont pas encore lisibles).
    const libraries = sortLibraries(snapshot.docs.map((document) => ({
      ...document.data(), id: document.id, pending: document.metadata.hasPendingWrites,
    })), uid);
    update({ libraries });
    openRequests();
    // Réponse du serveur (pas seulement la copie locale) : première ouverture ou migration inachevée.
    if (!snapshot.metadata.fromCache && !mainLibraryChecked) ensureMainLibrary(user);
    if (libraries.length) applyActiveLibrary();
  }, (error) => (error.code === 'permission-denied' ? refuse(error, user) : update({ status: 'ready', error: describe(error) })));

  return () => {
    stopSettings();
    stopBurst();
    stopRanges();
    stopSeries();
    stopDepartures();
    stopPhrases();
    stopReadings();
    stopReaders();
    stopShowcases();
    stopAnthologies();
    stopReceived();
    stopSent();
    stopLibraries();
    stopItems();
    stopItems = () => {};
    stopReservations();
    stopReservations = () => {};
    stopProfile();
    stopTrophies();
    stopGuardian();
    stopExpeditions();
    stopUpkeep();
    stopPlaces();
    stopCircle();
    stopAccess();
    stopMyAccess?.();
    stopMyAccess = null;
    closeRequests();
    openedLibraryId = null;
  };
}

onAuthStateChanged(auth, (user) => {
  stopSync();
  stopSync = () => {};
  photoCache.clear();
  mainLibraryChecked = false;
  readersLoaded = false;
  settingsRead = false;
  const empty = {
    libraries: [], libraryId: null, rawItems: [], lectures: new Map(), readers: cleanReaders(null), items: [], invitationsRecues: [], invitationsEnvoyees: [],
    reservations: new Map(), rafale: [], gammes: new Map(), series: new Map(), vitrines: new Map(), florileges: new Map(), departs: new Map(), phrases: new Map(), demandes: [], demandesOuvertes: new Set(), monAcces: undefined, acces: { demandes: null, comptes: null, erreur: '' }, profil: null, gardien: undefined, trophees: undefined, expeditions: undefined, entretien: undefined, archipel: undefined, liens: null, catalogues: [], mesCatalogues: null, partages: {}, cercleErreur: '',
    pendingWrites: false, error: null,
  };
  otherLibrariesCache.clear();
  for (const memory of [revisions, gestures, deletedHere]) memory.clear();
  if (!user) {
    update({ status: 'signed-out', user: null, ...empty });
    return;
  }
  const { uid, displayName, email } = user;
  update({ status: 'loading', user: { uid, displayName, email }, ...empty });
  stopSync = startSync({ uid, displayName, email });
});

/** Ouvre la fenêtre de connexion Google. Lève une erreur lisible en cas d'échec. */
export async function signIn() {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (error) {
    if (!SILENT_ERRORS.includes(error.code)) throw new Error(describe(error));
  }
}

export const signOut = () => firebaseSignOut(auth);

// --- Volumes de la bibliothèque affichée ---

/** Crée un item et retourne son identifiant. */
export function addItem(item) {
  const id = doc(collection(db, ...libraryPath('items'))).id;
  const date = now();
  commitInBatches(itemOperations({ ...item, id }, { ajout: date, maj: date }));
  return id;
}

/** Crée plusieurs items (import d'un tableur), par lots ; retourne leurs identifiants. */
export function addItems(items) {
  const date = now();
  const created = items.map((item) => ({ ...item, id: doc(collection(db, ...libraryPath('items'))).id }));
  commitInBatches(created.flatMap((item) => itemOperations(item, { ajout: date, maj: date })));
  return created.map(({ id }) => id);
}

/** Remplace l'item entier (un champ vidé disparaît) et date la modification. */
export function saveItem(item) {
  commitInBatches(itemOperations(item, { ...item.dates, maj: now() }));
}

/**
 * Écrit seulement ce qui change entre deux états d'une fiche, champ par champ (S123, recherche de fond) : le reste, peut-être modifié
 * ailleurs au même moment, n'est pas écrasé, et la date de modification ne bouge pas. pairs : [[avant, après]].
 */
export function patchItems(pairs) {
  const operations = pairs.map(([before, after]) => changeOperation(itemRef(after.id), changesBetween(sharedOf(before), sharedOf(after)))).filter(Boolean);
  if (operations.length) commitInBatches(operations);
}
const sharedOf = (item) => toRecord(splitItem(item).shared);

/** S129 : garde une des deux versions d'un champ modifié sur deux appareils. Retourne la fiche telle qu'elle devient. */
export function keepVersion(item, unit, rank) {
  const next = settleConflict(item, unit, rank);
  saveItem(next);
  return next;
}

/** Lecture personnelle seule (statut, dates, états JdR) : possible aussi dans une bibliothèque en consultation. */
export const saveReading = (item) => saveReadings([item]);

/** Plusieurs lectures d'un coup (S56) : une seule écriture groupée, un seul affichage. */
export function saveReadings(items) {
  const operations = items.flatMap((item) => readingOperations(item)); // met à jour state.lectures
  if (operations.length) commitInBatches(operations);
  update({ items: overlaid() }); // affichage immédiat, même hors ligne
}

// Lectures effacées avec un volume, gardées pour « Annuler » : celles des autres personnes ne sont pas dans la fiche (S61).
const removedReadings = new Map(); // idVolume → [[clé, lecture]]

/** Effacements d'un volume : fiche, photo, lectures de chaque personne et leurs copies partagées. */
function deleteOperations(id) {
  const readers = everyReader().filter((reader) => state.lectures.has(readerKey(state.libraryId, id, reader)));
  const keys = readers.map((reader) => readerKey(state.libraryId, id, reader));
  deletedHere.add(itemRef(id).path);
  for (const path of [itemRef(id).path, ...keys.map((key) => readingRef(key).path)]) for (const memory of [revisions, gestures]) memory.delete(path);
  removedReadings.set(id, keys.map((key) => [key, state.lectures.get(key)]));
  return [
    (batch) => batch.delete(itemRef(id)),
    (batch) => batch.delete(photoRef(id)),
    ...keys.map((key) => (batch) => batch.delete(readingRef(key))),
    ...(state.settings.partageLectures ? readers.map((reader) => (batch) => batch.delete(sharedReadingRef(state.libraryId, id, reader))) : []),
  ];
}

/** Écritures d'une lecture telle quelle, sous la clé d'une personne, copie partagée comprise. */
function recordOperations(record, reader = record.lecteur ?? ME) {
  const { lecteur, ...rest } = record;
  const next = { ...rest, ...(reader ? { lecteur: reader } : {}) };
  const key = readerKey(record.bibliotheque, record.item, reader);
  const member = state.libraries.some(({ id, pending }) => id === record.bibliotheque && !pending);
  const shared = state.settings.partageLectures && member ? sharedReading(state.user.uid, nameFor(reader), next) : null;
  for (const memory of [revisions, gestures]) memory.delete(readingRef(key).path);
  return [
    weighed((batch) => batch.set(readingRef(key), next), next),
    ...(shared ? [(batch) => batch.set(sharedReadingRef(record.bibliotheque, record.item, reader), shared)] : []),
  ];
}

/**
 * Remet un volume supprimé (annulation, S20) : fiche commune, lectures et photo de couverture.
 * Même identifiant : prêts, réservations et liens restent valables.
 */
export function restoreItems(items, photos = []) {
  putItems(items);
  const reader = readerOf(state.readers, state.libraryId);
  commitInBatches(items.flatMap(({ id }) => (removedReadings.get(id) ?? [])
    .filter(([key]) => key !== readerKey(state.libraryId, id, reader)).flatMap(([, record]) => recordOperations(record))));
  items.forEach(({ id }, index) => {
    removedReadings.delete(id);
    if (photos[index]) savePhoto(id, photos[index]);
  });
}
export const restoreItem = (item, photo = null) => restoreItems([item], [photo]);

export function deleteItem(id) {
  track(commitInBatches(deleteOperations(id)));
}

/** Supprime plusieurs volumes (actions groupées, S28) : fiches, photos et lectures, par lots. */
export const deleteItems = (ids) => commitInBatches(ids.flatMap(deleteOperations));

// --- Départs (S143) : le volume quitte la bibliothèque, son souvenir reste dans l'espace personnel ---

const departureRef = (id) => doc(db, 'users', state.user.uid, 'departs', id);

/** Départs d'une bibliothèque, avec leur identifiant. */
export const getDepartures = (libraryId = state.libraryId) => [...state.departs].filter(([, { bibliotheque }]) => bibliotheque === libraryId).map(([id, departure]) => ({ ...departure, id }));
/** Ce dont dépend le Récit, en plus des volumes : comparable par référence. */
export const getLifeKey = () => [state.departs, state.phrases];
/** Lectures des volumes partis, toutes bibliothèques : elles restent dans les comptes (Chiffres, récit d'une année). */
export const getDepartedReadings = () => departedReadings([...state.departs.values()]);

/** Ces volumes sont partis : fiches retirées, un souvenir pour chacun, dans le même lot. details : { comment, a, le }. Retourne les identifiants des souvenirs. */
export function departItems(items, details) {
  const departures = items.map((item) => {
    const lectures = everyReader().map((reader) => state.lectures.get(readerKey(state.libraryId, item.id, reader))).filter(Boolean);
    return [doc(collection(db, 'users', state.user.uid, 'departs')).id, newDeparture(item, details, { bibliotheque: state.libraryId, lectures, today: localDay() })];
  });
  update({ departs: new Map([...state.departs, ...departures]) }); // affichage immédiat
  // Le souvenir d'abord : si l'envoi s'arrête en route, on garde les deux plutôt que rien.
  commitInBatches([
    ...departures.map(([id, departure]) => weighed((batch) => batch.set(departureRef(id), departure), departure)),
    ...items.flatMap(({ id }) => deleteOperations(id)),
  ]);
  return departures.map(([id]) => id);
}

/** « Annuler » : les fiches reviennent, les souvenirs s'effacent. */
export function undoDepartures(ids, items, photos = []) {
  restoreItems(items, photos);
  removeDepartures(ids);
}
export function removeDepartures(ids) {
  update({ departs: new Map([...state.departs].filter(([id]) => !ids.includes(id))) });
  return commitInBatches(ids.map((id) => (batch) => batch.delete(departureRef(id))));
}
/** Remet un souvenir oublié (S160), tel que getDepartures l'a donné. */
export function restoreDeparture({ id, ...departure }) {
  update({ departs: new Map([...state.departs, [id, departure]]) });
  return commitInBatches([weighed((batch) => batch.set(departureRef(id), departure), departure)]);
}

// --- Phrases du Récit (S142) ---

const phraseRef = (id) => doc(db, 'users', state.user.uid, 'phrases', id);

/** Phrases d'une bibliothèque et d'une personne, avec leur identifiant. */
export const getPhrases = (libraryId = state.libraryId, reader = ME) => [...state.phrases]
  .filter(([, { bibliotheque, lecteur = ME }]) => bibliotheque === libraryId && lecteur === reader).map(([id, phrase]) => ({ ...phrase, id }));

/** Enregistre une phrase (js/phrases.js) ; null l'efface. Retourne son identifiant. */
export function savePhrase(id, phrase) {
  const key = id ?? doc(collection(db, 'users', state.user.uid, 'phrases')).id;
  const phrases = new Map(state.phrases);
  const { id: ignored, ...data } = phrase ?? {};
  if (phrase) phrases.set(key, data);
  else phrases.delete(key);
  update({ phrases }); // affichage immédiat
  track(phrase ? setDoc(phraseRef(key), data) : deleteDoc(phraseRef(key)));
  return key;
}

// Photos de couverture : une vignette JPEG (data URL) par item, dans libraries/{libId}/photos/{id}.
// À part des items, pour que la collection reste légère ; lues à la demande, puis gardées en mémoire.
const photoCache = new Map();
const photoKey = (id) => `${state.libraryId}/${id}`;

/** Data URL de la photo de l'item, ou null. Fonctionne hors ligne si la photo a déjà été lue. */
export function getPhoto(id) {
  const key = photoKey(id);
  if (!photoCache.has(key)) {
    photoCache.set(key, getDoc(photoRef(id))
      .then((snapshot) => {
        const data = snapshot.data()?.data ?? null;
        if (!data) photoCache.delete(key); // pas encore arrivée d'un autre appareil : redemandée la prochaine fois
        return data;
      })
      .catch(() => {
        photoCache.delete(key);
        return null;
      }));
  }
  return photoCache.get(key);
}

export function savePhoto(id, dataUrl) {
  photoCache.set(photoKey(id), Promise.resolve(dataUrl));
  track(setDoc(photoRef(id), { data: dataUrl, date: now() }));
}

export function deletePhoto(id) {
  photoCache.delete(photoKey(id));
  track(deleteDoc(photoRef(id)));
}

/** Toutes les photos { id: dataUrl } d'une bibliothèque (celle affichée par défaut), pour la sauvegarde. */
export async function getAllPhotos(libraryId = state.libraryId) {
  const snapshot = await getDocs(collection(db, 'libraries', libraryId, 'photos'));
  return Object.fromEntries(snapshot.docs.map((document) => [document.id, document.data().data]));
}

const plainItem = (document) => { const { revisions: ignored, ...item } = document.data(); return { ...withoutHollow(item), id: document.id }; };
/** Volumes d'une bibliothèque avec mes lectures, pour la sauvegarde (S59) ; une autre que celle affichée est lue au serveur. */
export async function getLibraryItems(libraryId) {
  if (libraryId === state.libraryId) return state.items;
  const snapshot = await getDocsFromServer(collection(db, 'libraries', libraryId, 'items'));
  return overlaid(snapshot.docs.map((document) => migrateItem(plainItem(document))), state.lectures, libraryId);
}

/** Ce qui n'est pas dans les volumes d'une bibliothèque, pour sa sauvegarde : gammes, file, personnes et leurs lectures (S61). */
export function getPersonalData(libraryId = state.libraryId) {
  const lecteur = readerOf(state.readers, libraryId);
  return {
    gammes: Object.fromEntries(state.gammes),
    series: Object.fromEntries(state.series), // S106
    departs: Object.fromEntries([...state.departs].filter(([, { bibliotheque }]) => bibliotheque === libraryId)), // S143
    phrases: Object.fromEntries([...state.phrases].filter(([, { bibliotheque }]) => bibliotheque === libraryId)), // S142
    trophees: state.trophees ?? null, // S107
    gardien: state.gardien ?? null,
    expeditions: state.expeditions?.[libraryId] ?? null, // S108
    entretien: state.entretien ?? null, // S110
    archipel: state.archipel?.[libraryId] ?? null, // S111
    file: state.rafale,
    florileges: Object.fromEntries([...state.florileges].filter(([, { bibliotheque }]) => bibliotheque === libraryId)), // S66
    lecteur,
    personnes: state.readers.personnes,
    autresLectures: [...state.lectures.values()].filter((record) => record.bibliotheque === libraryId && (record.lecteur ?? ME) !== lecteur),
  };
}

// --- Personnes sans compte (S61) ---

function saveReaders(readers) {
  Object.assign(state, { readers });
  update({ items: overlaid() }); // affichage immédiat, même hors ligne
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'lecteurs'), readers));
}

export const getReaders = () => state.readers;
/** Lecteur d'une bibliothèque : { id, nom } ; id et nom vides pour le compte lui-même. */
export function getLibraryReader(libraryId = state.libraryId) {
  const id = readerOf(state.readers, libraryId);
  return { id, nom: readerName(state.readers, id) };
}
/** Volumes affichés, avec les lectures d'une personne donnée. */
export const getItemsReadBy = (reader) => (reader === readerOf(state.readers, state.libraryId) ? state.items : overlaid(state.rawItems, state.lectures, state.libraryId, reader));

export function addReader(name) {
  const id = `p${Math.random().toString(36).slice(2, 10).padEnd(4, '0')}`;
  saveReaders(withReader(state.readers, id, name));
  return id;
}
export function renameReader(id, name) {
  saveReaders(renamedReader(state.readers, id, name));
}
export function removeReader(id) {
  if ([...state.lectures.values()].some(({ lecteur }) => lecteur === id)) throw new Error('Des lectures sont à son nom : attribuez-les d\'abord à quelqu\'un d\'autre.');
  saveReaders(withoutReader(state.readers, id));
}
export function setLibraryReader(libraryId, id) {
  saveReaders(withLibraryReader(state.readers, libraryId, id));
}

/**
 * Attribue des lectures (clés de getReadings) à une autre personne. Une lecture qu'elle a déjà pour ce volume n'est pas remplacée.
 * Retourne les clés des lectures déplacées, sous leur nouveau nom : de quoi revenir en arrière.
 */
export function moveReadings(keys, reader) {
  const operations = [];
  const lectures = new Map(state.lectures);
  const moved = [];
  for (const key of keys) {
    const record = lectures.get(key);
    const target = record && readerKey(record.bibliotheque, record.item, reader);
    if (!record || lectures.has(target)) continue;
    const { lecteur = ME, ...rest } = record;
    operations.push(...recordOperations(record, reader), (batch) => batch.delete(readingRef(key)));
    if (state.settings.partageLectures) operations.push((batch) => batch.delete(sharedReadingRef(record.bibliotheque, record.item, lecteur)));
    lectures.delete(key);
    lectures.set(target, { ...rest, ...(reader ? { lecteur: reader } : {}) });
    moved.push(target);
  }
  if (operations.length) commitInBatches(operations);
  update({ lectures, items: overlaid(state.rawItems, lectures) });
  return moved;
}

/** Enregistre des photos { id: dataUrl } (import d'une sauvegarde). */
export function putPhotos(photos) {
  return commitInBatches(Object.entries(photos).map(([id, data]) => weighed((batch) => {
    photoCache.set(photoKey(id), Promise.resolve(data));
    batch.set(photoRef(id), { data, date: now() });
  }, data)));
}

/** Enregistre les items tels quels (import, sauvegarde) ; un id déjà présent est remplacé. */
export function putItems(items, reader = undefined) {
  return commitInBatches(items.flatMap((item) => itemOperations(item, item.dates, reader)));
}

/**
 * Restaure une sauvegarde (S59) : écrit d'abord, retire ensuite, une fois les écritures confirmées par le serveur ; une panne en
 * route ne laisse donc jamais moins de volumes qu'avant. removed : volumes à retirer ; photosRemoved : photos seules à retirer.
 */
export async function restoreBackup({ items, photos = {}, removed = [], photosRemoved = [], gammes = {}, gammesRemoved = [], file = [], fileRemoved = [], lecteur, personnes = [], autresLectures = [], lecturesRemoved = [], florileges = {}, florilegesRemoved = [], series = {}, seriesRemoved = [], departs = {}, departsRemoved = [], phrases = {}, phrasesRemoved = [] }) {
  const personal = (name, id) => doc(db, 'users', state.user.uid, name, id);
  const { libraryId } = state;
  // S61 : les personnes du fichier d'abord ; les statuts des volumes vont à celle dont ils sont, pas à celle affichée.
  const known = mergeReaders(state.readers, cleanReaders({ personnes }));
  if (known.personnes.length > state.readers.personnes.length) saveReaders(known);
  await Promise.all([
    putItems(items, lecteur),
    commitInBatches(autresLectures.flatMap((record) => recordOperations({ ...record, bibliotheque: libraryId }))),
    putPhotos(photos),
    commitInBatches([
      ...Object.entries(gammes).map(([id, range]) => weighed((batch) => batch.set(personal('gammes', id), range), range)),
      ...Object.entries(series).map(([id, total]) => (batch) => batch.set(personal('series', id), total)), // S106
      ...[['departs', departs], ['phrases', phrases]].flatMap(([name, given]) => Object.entries(given) // S142, S143
        .map(([id, value]) => ({ id, next: { ...value, bibliotheque: libraryId } })).map(({ id, next }) => weighed((batch) => batch.set(personal(name, id), next), next))),
      ...Object.entries(florileges).map(([id, anthology]) => ({ id, next: { ...anthology, bibliotheque: libraryId } })).map(({ id, next }) => weighed((batch) => batch.set(personal('florileges', id), next), next)),
      ...file.map((entry) => weighed((batch) => batch.set(personal('rafale', entry.code), entry), entry)),
    ]),
  ]);
  if (state.libraryId !== libraryId) throw new Error('Bibliothèque changée pendant la restauration : les volumes du fichier sont enregistrés, rien n\'a été retiré.');
  await Promise.all([
    removed.length ? deleteItems(removed) : null,
    commitInBatches([
      ...photosRemoved.map((id) => (batch) => {
        photoCache.delete(photoKey(id));
        batch.delete(photoRef(id));
      }),
      ...lecturesRemoved.flatMap((key) => {
        const { item, lecteur: reader } = state.lectures.get(key) ?? {};
        return [(batch) => batch.delete(readingRef(key)), ...(item && state.settings.partageLectures ? [(batch) => batch.delete(sharedReadingRef(libraryId, item, reader))] : [])];
      }),
      ...florilegesRemoved.map((id) => (batch) => batch.delete(personal('florileges', id))),
      ...gammesRemoved.map((id) => (batch) => batch.delete(personal('gammes', id))),
      ...departsRemoved.map((id) => (batch) => batch.delete(personal('departs', id))),
      ...phrasesRemoved.map((id) => (batch) => batch.delete(personal('phrases', id))),
      ...seriesRemoved.map((id) => (batch) => batch.delete(personal('series', id))),
      ...fileRemoved.map((code) => (batch) => batch.delete(personal('rafale', code))),
    ]),
  ]);
}

export function saveSettings(settings) {
  const clean = cleanSettings(settings);
  const changed = Object.keys(clean).filter((name) => !settingsRead || !sameValue(clean[name], state.settings[name])); // S129 : un autre appareil garde ce qu'il vient de régler
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
  update({ settings: clean });
  if (state.user) {
    if (changed.length) track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'ui'), clean, { mergeFields: changed }));
    applyActiveLibrary();
  }
}

// --- Bibliothèques ---

export function selectLibrary(id) {
  saveSettings({ ...state.settings, bibliotheque: id });
}

/** Crée une bibliothèque dont le compte est propriétaire ; retourne son identifiant. */
export function createLibrary(name) {
  const ref = doc(collection(db, 'libraries'));
  track(setDoc(ref, newLibrary(state.user.uid, name, now())));
  return ref.id;
}

export function renameLibrary(id, name) {
  track(setDoc(doc(db, 'libraries', id), { nom: cleanLibraryName(name) }, { merge: true }));
}

/** Nombre de volumes d'une bibliothèque (depuis le serveur, ou la copie locale hors ligne). */
export async function countLibraryItems(id) {
  return (await getDocs(collection(db, 'libraries', id, 'items'))).size;
}

/**
 * Supprime une bibliothèque possédée (sauf la principale) : volumes, photos, lectures personnelles,
 * puis la bibliothèque elle-même. Demande le réseau.
 */
export async function deleteLibrary(id) {
  const library = state.libraries.find((candidate) => candidate.id === id);
  if (!library || library.proprietaire !== state.user?.uid) throw new Error('Seul le propriétaire peut supprimer cette bibliothèque.');
  if (id === mainLibraryId(state.user.uid)) throw new Error('La bibliothèque principale ne se supprime pas.');
  if (state.mesCatalogues?.has(id)) await deleteDoc(doc(db, 'catalogues', catalogueId(state.user.uid, id))); // S82 : avant tout, tant que la bibliothèque prouve à qui il est
  const [items, photos, requests] = await Promise.all([
    getDocs(collection(db, 'libraries', id, 'items')),
    getDocs(collection(db, 'libraries', id, 'photos')),
    getDocs(collection(db, 'libraries', id, 'demandes')).catch(() => ({ docs: [] })), // S78 ; règles v6 pas encore publiées
  ]);
  const readingKeys = [...state.lectures.keys()].filter((key) => key.startsWith(`${id}__`));
  // Ses vitrines ne survivent pas à la bibliothèque (S64), ses florilèges non plus (S66).
  const anthologies = [...state.florileges].filter(([, { bibliotheque }]) => bibliotheque === id).map(([key]) => key);
  for (const key of [id, ...anthologies.map(anthologyShowcaseKey)]) if (state.vitrines.has(key)) await revokeShowcase(key);
  await commitInBatches([
    ...items.docs.map((document) => (batch) => batch.delete(document.ref)),
    ...photos.docs.map((document) => (batch) => batch.delete(document.ref)),
    ...requests.docs.map((document) => (batch) => batch.delete(document.ref)),
    ...readingKeys.map((key) => (batch) => batch.delete(readingRef(key))),
    ...anthologies.map((key) => (batch) => batch.delete(doc(db, 'users', state.user.uid, 'florileges', key))),
  ]);
  await track(deleteDoc(doc(db, 'libraries', id)));
  if (state.settings.bibliotheque === id) selectLibrary(mainLibraryId(state.user.uid));
}

// --- Ancien emplacement (avant les bibliothèques) ---

/** Ancienne copie signalée par la migration (users/{uid}/settings/migration, ancienneCopie). */
export const hasLegacyCopy = () => state.legacyCopy;

/** { volumes, photos } restant dans users/{uid}, lus sur le serveur. */
export async function getLegacyCopy() {
  const { uid } = state.user;
  const [items, photos] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'items')),
    getDocs(collection(db, 'users', uid, 'photos')),
  ]);
  return { volumes: items.size, photos: photos.size, refs: [...items.docs, ...photos.docs].map(({ ref }) => ref) };
}

/** Supprime définitivement l'ancienne copie (après vérification par l'utilisateur). */
export async function deleteLegacyCopy() {
  const { refs } = await getLegacyCopy();
  await commitInBatches(refs.map((ref) => (batch) => batch.delete(ref)));
  await track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'migration'), { ancienneCopie: false, ancienneCopieSupprimee: now() }, { merge: true }));
  update({ legacyCopy: false });
  return refs.length;
}

// --- Comptes autorisés (administrateur du projet) ---

export const isAdmin = () => state.user?.uid === ADMIN_UID;

/** Courriels autorisés à se connecter (config/acces), lisibles par l'administrateur seul (règles v6). */
export async function getAllowedEmails() {
  const snapshot = await getDoc(doc(db, 'config', 'acces'));
  return snapshot.data()?.emails ?? [];
}

export function saveAllowedEmails(emails) {
  return track(setDoc(doc(db, 'config', 'acces'), { emails, maj: now() }));
}

/** S128 : { demandes, comptes, erreur } ; null tant que ce n'est pas lu. */
export const getAccess = () => state.acces;
export const getAccessInbox = () => accessInbox(state.acces.demandes);
export const getMyAccess = () => state.monAcces;

/** Un compte pas encore autorisé demande l'accès. */
export async function askForAccess(words) {
  const { uid, email } = state.user;
  await track(setDoc(doc(db, 'demandesAcces', uid), newAccessRequest(email, words, now())));
}

/** Répond à une demande ; acceptée, le courriel est autorisé dans la même écriture. */
export function answerAccess({ id, email }, accepted) {
  const batch = writeBatch(db);
  if (accepted) batch.set(doc(db, 'config', 'acces'), { emails: arrayUnion(email), maj: now() }, { merge: true });
  batch.update(doc(db, 'demandesAcces', id), { etat: accepted ? 'acceptee' : 'refusee', maj: now() });
  return track(batch.commit());
}
export const dropAccessRequest = ({ id }) => track(deleteDoc(doc(db, 'demandesAcces', id)));

export async function allowEmail(value) {
  const email = normalizeEmail(value);
  if ((state.acces.comptes ?? []).some((other) => normalizeEmail(other) === email)) throw new Error('Ce compte est déjà autorisé.');
  await track(setDoc(doc(db, 'config', 'acces'), { emails: arrayUnion(email), maj: now() }, { merge: true }));
}

/** Retire un compte, et sa demande passée : il pourra redemander. Ses données restent. */
export function forbidEmail(email) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'config', 'acces'), { emails: arrayRemove(email), maj: now() }, { merge: true });
  for (const request of state.acces.demandes ?? []) if (request.email === email) batch.delete(doc(db, 'demandesAcces', request.id));
  return track(batch.commit());
}

// --- Partage (S14) ---

const libraryRef = (id) => doc(db, 'libraries', id);
/** Mon nom et mon ex-libris (S78), complétés par le nom du compte. */
export const getProfile = () => cleanProfile(state.profil, state.user?.displayName ?? '');
const myProfile = () => {
  const { nom, ...exlibris } = getProfile();
  return { nom, email: normalizeEmail(state.user.email ?? ''), exlibris };
};

/** Enregistre mon profil, puis le recopie dans les bibliothèques partagées, où les autres membres le lisent. */
export async function saveProfile(profile) {
  const clean = cleanProfile(profile, state.user.displayName ?? '');
  update({ profil: clean });
  track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'profil'), clean));
  const shared = state.libraries.filter(({ pending, membresIds }) => !pending && (membresIds?.length ?? 0) > 1);
  // Avant les règles v6, un membre non propriétaire ne peut pas changer son profil : il reste enregistré chez lui.
  const results = await Promise.allSettled(shared.map(({ id }) => updateDoc(libraryRef(id), { [`profils.${state.user.uid}`]: myProfile() })));
  return results.every(({ status }) => status === 'fulfilled');
}
/**
 * Ex-libris d'une bibliothèque (S80). Ma bibliothèque principale porte le mien ; une autre que je possède a le sien, rangé dans
 * profils.bibliotheque (ce n'est l'identifiant d'aucun compte) ; celle d'un autre porte le sien ou celui de son propriétaire.
 */
export function getExlibris(library = getLibrary()) {
  const uid = state.user?.uid;
  if (!library) return getProfile();
  if (library.id === mainLibraryId(uid)) return getProfile();
  const own = library.profils?.bibliotheque;
  if (own) return cleanProfile(own, library.nom);
  return library.proprietaire === uid ? cleanProfile(null, library.nom) : cleanProfile(library.profils?.[library.proprietaire], library.nom);
}
/** Ex-libris qui signe une page (S81), ou null tant que personne n'en a composé un : une vignette par défaut ne dirait rien. */
export function getSignature(library = getLibrary()) {
  const composed = library?.id === mainLibraryId(state.user?.uid) ? state.profil
    : library?.profils?.bibliotheque ?? (library?.proprietaire !== state.user?.uid ? library?.profils?.[library.proprietaire]?.exlibris : null);
  return composed ? getExlibris(library) : null;
}
export const ownsLibrary = (library = getLibrary()) => Boolean(library) && library.proprietaire === state.user?.uid;
/** Enregistre l'ex-libris de la bibliothèque affichée. Retourne false si les autres membres ne le voient pas encore. */
export async function saveExlibris(design) {
  const library = getLibrary();
  if (!library || library.id === mainLibraryId(state.user.uid)) return saveProfile(design);
  const { nom, ...exlibris } = cleanProfile(design, library.nom);
  try {
    await track(updateDoc(libraryRef(library.id), { 'profils.bibliotheque': { nom, exlibris } }));
    return true;
  } catch {
    return false;
  }
}
/** Profil de quelqu'un : membre de la bibliothèque, sinon ami du cercle (S82). */
export function memberProfile(libraryId, uid, name = '') {
  const member = state.libraries.find(({ id }) => id === libraryId)?.profils?.[uid];
  const friend = member ? null : state.catalogues.find(({ de }) => de === uid) ?? getCircle().amis.find((one) => one.uid === uid)?.profil;
  return cleanProfile(member ?? friend, name);
}
/** À qui est une bibliothèque, la sienne ou celle d'un ami. */
export const ownerOf = (libraryId) => state.libraries.find(({ id }) => id === libraryId)?.proprietaire ?? state.catalogues.find(({ bibliotheque }) => bibliotheque === libraryId)?.de;

// --- Cercle d'amis (S82) ---

export const circleOpen = () => state.liens !== null;
export const getCircle = () => readLinks(state.liens ?? [], state.user?.uid);
export const getFriendCatalogues = () => state.catalogues;
export const getCircleError = () => state.cercleErreur;
export const getSharing = (libraryId = state.libraryId) => cleanSharing(state.partages[libraryId]);
export function saveSharing(sharing) {
  const partages = { ...state.partages, [state.libraryId]: cleanSharing(sharing) };
  update({ partages });
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'cercle'), { partages }));
}
/** Propose un lien à un courriel. Retourne l'adresse, en minuscules. */
export async function inviteFriend(email) {
  const address = normalizeEmail(email);
  if (address === normalizeEmail(state.user.email ?? '')) throw new Error('C\'est votre propre courriel.');
  const { envoyees, amis } = getCircle();
  if (envoyees.some(({ vers }) => vers === address)) throw new Error('Cette personne est déjà invitée.');
  if (amis.some(({ liens }) => liens.some(({ vers }) => vers === address))) throw new Error('Cette personne est déjà dans votre cercle.');
  await track(setDoc(doc(db, 'liens', linkId(state.user.uid, address)), newLink({ uid: state.user.uid, ...getProfile() }, address, now())));
  return address;
}
export function acceptFriend({ id, ...link }) {
  const { etat, uid, nomVers, exlibrisVers, maj } = acceptedLink(link, { uid: state.user.uid, ...getProfile() }, now());
  return track(updateDoc(doc(db, 'liens', id), { etat, uid, nomVers, exlibrisVers, maj }));
}
export const dropLink = ({ id }) => track(deleteDoc(doc(db, 'liens', id)));
/** Retire un ami : son accès cesse avec cette écriture ; ses demandes déjà faites restent à traiter. */
export async function removeFriend({ uid, liens }) {
  const batch = writeBatch(db);
  for (const { id } of liens) batch.delete(doc(db, 'liens', id));
  for (const [id, { lecteurs }] of state.mesCatalogues ?? []) if (lecteurs.includes(uid)) batch.update(doc(db, 'catalogues', catalogueId(state.user.uid, id)), { lecteurs: arrayRemove(uid) });
  await track(batch.commit());
}

// --- Demandes d'emprunt (S78) ---

const requestRef = (libraryId, id) => doc(db, 'libraries', libraryId, 'demandes', id);
const manages = (libraryId) => canEdit(state.libraries.find(({ id }) => id === libraryId), state.user?.uid);
export const requestsOpen = (libraryId = state.libraryId) => state.demandesOuvertes.has(libraryId);
export const getInbox = () => inbox(state.demandes, state.user?.uid, manages);
export const getAnswers = () => answers(state.demandes, state.user?.uid);
export const getBorrowedFromFriends = () => borrowedFromFriends(state.demandes, state.user?.uid); // S85
/** Change quand une demande change : la fiche se redessine alors. */
export const getRequests = () => state.demandes;
export const requestKey = (itemId) => JSON.stringify([requestsOpen(), getMyRequest(itemId)]);
export const getMyRequest = (itemId, libraryId = state.libraryId) => myRequest(state.demandes, state.user?.uid, libraryId, itemId);

export function askToBorrow(item, wish, libraryId = state.libraryId) {
  const request = newRequest({ uid: state.user.uid, nom: getProfile().nom }, item, wish, now());
  return track(setDoc(requestRef(libraryId, requestId(item.id, state.user.uid)), request));
}
export const cancelRequest = ({ bibliotheque, id }) => track(deleteDoc(requestRef(bibliotheque, id)));
/** Change l'état d'une demande. */
export const setRequestState = ({ bibliotheque, id }, etat) => track(updateDoc(requestRef(bibliotheque, id), { etat, maj: now() }));
export const markAnswerSeen = ({ bibliotheque, id }) => track(updateDoc(requestRef(bibliotheque, id), { vu: true }));

/** Volume d'une bibliothèque gérée, affichée ou non ; change(volume) est enregistré avec la réponse, en un seul lot. */
async function answerWith(request, change, etat) {
  const ref = doc(db, 'libraries', request.bibliotheque, 'items', request.item);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists()) throw new Error('Ce volume n\'est plus dans la bibliothèque.');
  const before = unpack(ref.path, snapshot.data());
  const after = { ...change(before), dates: { ...before.dates, maj: now() } };
  const batch = writeBatch(db);
  changeOperation(ref, changesBetween(before, after))(batch); // S129
  if (etat) batch.update(requestRef(request.bibliotheque, request.id), { etat, maj: now() });
  else batch.delete(requestRef(request.bibliotheque, request.id));
  await track(batch.commit());
  otherLibrariesCache.delete(request.bibliotheque);
  /** Annuler : le volume et la demande reviennent. */
  return () => {
    const back = writeBatch(db);
    changeOperation(ref, changesBetween(after, before))(back);
    const { bibliotheque, id, ...record } = request;
    if (etat) back.set(requestRef(bibliotheque, id), record); // effacée, elle ne peut être reposée que par celui qui demandait
    otherLibrariesCache.delete(bibliotheque);
    return track(back.commit());
  };
}
/** « Prêter » : le prêt relié au compte est créé, et la demande dit oui. */
export const grantRequest = (request) => answerWith(request, (item) => {
  assertFree(item);
  return lend(item, memberProfile(request.bibliotheque, request.de, request.nom).nom || request.nom, localDay(), { uid: request.de });
}, 'prete');
/** « C'est bien rendu » : le prêt est clos, la demande effacée. */
export const confirmReturn = (request) => answerWith(request, (item) => giveBack(item, localDay()), null);
/** Retour noté depuis la fiche : les demandes accordées pour ce volume n'ont plus d'objet. */
export function clearGranted(itemId) {
  const granted = state.demandes.filter(({ bibliotheque, item, etat }) => bibliotheque === state.libraryId && item === itemId && ['prete', 'rend'].includes(etat));
  granted.forEach((request) => cancelRequest(request));
  return granted.length > 0; // effacée, une demande ne peut être reposée que par celui qui l'a faite : ce retour ne s'annule pas
}

/** Invite un courriel dans une bibliothèque possédée (lecteur ou éditeur). Remplace une invitation en attente. */
export async function inviteMember(libraryId, email, role) {
  const library = state.libraries.find(({ id }) => id === libraryId);
  if (library?.proprietaire !== state.user?.uid) throw new Error('Seul le propriétaire peut inviter.');
  if (!INVITE_ROLES.includes(role)) throw new Error('Rôle inconnu.');
  const address = normalizeEmail(email);
  if (address === normalizeEmail(state.user.email ?? '')) throw new Error('C\'est votre propre courriel.');
  if (Object.values(library.profils ?? {}).some((profile) => profile.email === address)) throw new Error('Cette personne est déjà membre.');
  if (!library.profils?.[state.user.uid]) track(updateDoc(libraryRef(libraryId), { [`profils.${state.user.uid}`]: myProfile() }));
  await track(setDoc(doc(db, 'invitations', invitationId(libraryId, address)), {
    email: address, bibliotheque: libraryId, nom: library.nom, role, proprietaire: state.user.uid, de: getProfile().nom, cree: now(),
  }));
  return address;
}

export function cancelInvitation(id) {
  return track(deleteDoc(doc(db, 'invitations', id)));
}

/** Accepte : s'ajoute aux membres avec le rôle prévu, puis retire l'invitation (un seul lot). */
export async function acceptInvitation(invitation) {
  const { uid } = state.user;
  const batch = writeBatch(db);
  batch.update(libraryRef(invitation.bibliotheque), {
    [`membres.${uid}`]: invitation.role,
    membresIds: arrayUnion(uid),
    [`profils.${uid}`]: myProfile(),
  });
  batch.delete(doc(db, 'invitations', invitation.id));
  await track(batch.commit());
  selectLibrary(invitation.bibliotheque);
}

export const declineInvitation = (invitation) => cancelInvitation(invitation.id);

export function setMemberRole(libraryId, uid, role) {
  if (!INVITE_ROLES.includes(role)) throw new Error('Rôle inconnu.');
  return track(updateDoc(libraryRef(libraryId), { [`membres.${uid}`]: role }));
}

/** Retire un membre (propriétaire), ou se retire soi-même (membre). Ses lectures personnelles restent les siennes. */
export async function removeMember(libraryId, uid) {
  await track(updateDoc(libraryRef(libraryId), {
    [`membres.${uid}`]: deleteField(),
    membresIds: arrayRemove(uid),
    [`profils.${uid}`]: deleteField(),
  }));
  if (uid === state.user.uid && state.settings.bibliotheque === libraryId) selectLibrary(mainLibraryId(uid));
}

export const leaveLibrary = (libraryId) => removeMember(libraryId, state.user.uid);

// --- Volumes des autres bibliothèques (mode Vérifier) ---

const OTHER_LIBRARIES_TTL = 10 * 60 * 1000;
const otherLibrariesCache = new Map(); // libId → { date, items }

/**
 * Volumes de toutes les bibliothèques accessibles : [{ library, items }], la bibliothèque affichée en premier.
 * Les autres sont lues une fois puis gardées 10 minutes (quota de lectures Firestore).
 */
export async function getAllLibrariesItems() {
  const active = getLibrary();
  const others = state.libraries.filter(({ id, pending }) => id !== active?.id && !pending);
  const loaded = await Promise.all(others.map(async (library) => {
    const cached = otherLibrariesCache.get(library.id);
    if (cached && Date.now() - cached.date < OTHER_LIBRARIES_TTL) return { library, items: cached.items };
    try {
      const snapshot = await getDocs(collection(db, 'libraries', library.id, 'items'));
      const items = snapshot.docs.map(plainItem);
      otherLibrariesCache.set(library.id, { date: Date.now(), items });
      return { library, items };
    } catch {
      return { library, items: [], unreadable: true };
    }
  }));
  return [...(active ? [{ library: active, items: state.items }] : []), ...loaded];
}

// --- Famille (S15) : réservations de cadeaux, lectures partagées ---

/** Réserve un volume de la wishlist d'un autre membre ; le propriétaire de la bibliothèque n'en saura rien. */
export function reserveGift(itemId) {
  const reservation = newReservation(state.user.uid, getProfile().nom, localDay());
  const reservations = new Map(state.reservations).set(itemId, reservation);
  update({ reservations }); // affichage immédiat, même hors ligne
  return track(setDoc(reservationRef(itemId), reservation));
}

export function cancelGift(itemId) {
  const reservations = new Map(state.reservations);
  reservations.delete(itemId);
  update({ reservations });
  return track(deleteDoc(reservationRef(itemId)));
}

/**
 * Active ou retire le partage des lectures avec les membres de mes bibliothèques (Bilan familial).
 * Activé : copie de mes lectures existantes dans chaque bibliothèque concernée. Retiré : copies effacées.
 */
export async function setReadingSharing(enabled) {
  const { uid } = state.user;
  const displayName = getProfile().nom; // S78 : le nom choisi, sinon celui du compte
  const memberOf = new Set(state.libraries.filter(({ pending }) => !pending).map(({ id }) => id));
  const records = [...state.lectures.values()].filter(({ bibliotheque }) => memberOf.has(bibliotheque));
  saveSettings({ ...state.settings, partageLectures: enabled });
  await commitInBatches(records.map((record) => {
    const ref = doc(db, 'libraries', record.bibliotheque, 'lectures', sharedReadingId(uid, record.item, record.lecteur));
    const shared = enabled ? sharedReading(uid, readerName(state.readers, record.lecteur) || displayName, record) : null;
    return shared ? (batch) => batch.set(ref, shared) : (batch) => batch.delete(ref);
  }));
  return records.length;
}

/**
 * Lectures partagées par les membres de toutes mes bibliothèques, plus les miennes :
 * [{ uid, nom, item, bibliotheque, lecture, volume }]. Lues une fois à l'ouverture du Bilan.
 */
export async function getFamilyReadings() {
  const libraries = state.libraries.filter(({ pending }) => !pending);
  const lists = await Promise.all(libraries.map(async (library) => {
    try {
      const snapshot = await getDocs(collection(db, 'libraries', library.id, 'lectures'));
      return snapshot.docs.map((document) => ({ ...document.data(), bibliotheque: library.id }));
    } catch {
      return []; // règles pas encore publiées
    }
  }));
  const { uid } = state.user;
  const displayName = getProfile().nom; // S78 : le nom choisi, sinon celui du compte
  const others = lists.flat().filter((record) => record.uid !== uid);
  const mine = [...state.lectures.values()].map((record) => ({ uid, nom: readerName(state.readers, record.lecteur) || (displayName ?? 'Moi'), ...record }));
  return [...mine, ...others];
}

// --- File de codes scannés (S19) : rafale et Scanner hors ligne ---

const burstRef = (code) => doc(db, 'users', state.user.uid, 'rafale', code);

/** Enregistre (ou remplace) une entrée ; hors ligne, Firestore la garde et l'envoie au retour du réseau. */
export function putBurstEntry(entry) {
  const rafale = [...state.rafale.filter(({ code }) => code !== entry.code), entry];
  update({ rafale }); // affichage immédiat
  return track(setDoc(burstRef(entry.code), entry));
}

export function deleteBurstEntries(codes) {
  const gone = new Set(codes);
  update({ rafale: state.rafale.filter(({ code }) => !gone.has(code)) });
  return commitInBatches(codes.map((code) => (batch) => batch.delete(burstRef(code))));
}

// --- Listes de gammes (S55) : espace personnel, déjà couvert par les règles ---

/** Enregistre la liste d'une gamme ; null l'efface. */
export function saveRange(id, range) {
  const gammes = new Map(state.gammes);
  if (range) gammes.set(id, range);
  else gammes.delete(id);
  update({ gammes }); // affichage immédiat
  const ref = doc(db, 'users', state.user.uid, 'gammes', id);
  return track(range ? setDoc(ref, range) : deleteDoc(ref));
}

// --- Trophées (S107) : seuls les paliers obtenus s'enregistrent ; espace personnel, déjà couvert par les règles ---

/** Paliers obtenus ({ obtenus, ceremonie }, js/trophies.js), null si jamais enregistrés, undefined tant que pas encore lus. */
export const getTrophies = () => state.trophees;

export function saveTrophies(trophies) {
  update({ trophees: trophies }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'trophees'), trophies));
}

// --- Le gardien : ses traits, son nom ; espace personnel, déjà couvert par les règles ---

/** Document du gardien (js/guardian.js), null si jamais enregistré, undefined tant que pas encore lu. */
export const getGuardian = () => state.gardien;

/** Seules les différences partent, par-dessus le document : deux appareils ne s'effacent ni un trait ni le nom. */
export function saveGuardian(guardian) {
  const patch = guardianPatch(state.gardien, guardian, deleteField());
  if (!patch) return Promise.resolve();
  update({ gardien: guardian }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'gardien'), patch, { merge: true }));
}

// --- Entretien (S110, S113) : ce qu'on y a refusé, laissé tel quel ou remis à plus tard ; espace personnel, déjà couvert par les règles ---

/** { refus, laisses, plusTard } (cleanUpkeep, js/upkeep.js), null si rien d'enregistré, undefined tant que pas lu. */
export const getUpkeep = () => state.entretien;

/** S113 : seules les différences partent, par-dessus le document : deux appareils ne s'effacent pas leurs choix. */
export function saveUpkeep(upkeep) {
  const patch = upkeepPatch(state.entretien, upkeep, deleteField());
  if (!patch) return Promise.resolve();
  update({ entretien: upkeep }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'entretien'), patch, { merge: true }));
}

// --- Recherche de fond réservée à un appareil (S130, js/lease.js) ; espace personnel, déjà couvert par les règles ---

const searchRef = () => doc(db, 'users', state.user.uid, 'settings', 'recherche');
const leaseSeen = new Map(); // bibliothèque → dernière réservation d'un autre appareil vue ici : { par, tour, le }

/** Prend ou renouvelle la réservation de cette bibliothèque. false : un autre appareil cherche. En cas d'empêchement, on cherche quand même. */
export async function claimSearch(libraryId) {
  try {
    return await runTransaction(db, async (transaction) => {
      const held = (await transaction.get(searchRef())).data()?.[libraryId];
      const mine = claim(held, DEVICE, Date.now(), leaseSeen.get(libraryId));
      if (mine) transaction.set(searchRef(), { [libraryId]: mine }, { merge: true });
      else if (leaseSeen.get(libraryId)?.tour !== held.tour) leaseSeen.set(libraryId, { par: held.par, tour: held.tour, le: Date.now() });
      return Boolean(mine);
    });
  } catch (error) {
    console.warn('Réservation de la recherche :', error);
    return true;
  }
}
/** Rend la réservation : l'autre appareil peut chercher aussitôt. */
export function releaseSearch(libraryId) {
  if (!state.user) return;
  runTransaction(db, async (transaction) => {
    const held = (await transaction.get(searchRef())).data()?.[libraryId];
    if (held?.par === DEVICE) transaction.set(searchRef(), { [libraryId]: { ...held, jusqua: 0 } }, { merge: true });
  }).catch(() => {}); // elle expirera d'elle-même
}

// --- Archipel (S111) : la place des îles, par bibliothèque ; espace personnel, déjà couvert par les règles ---

/** { [id de bibliothèque]: { iles, largeur, hauteur } } (js/places.js), null si rien d'enregistré, undefined tant que pas lu. */
export const getIslandPlaces = () => state.archipel;

export function saveIslandPlaces(libraryId, places) {
  update({ archipel: { ...state.archipel, [libraryId]: places } }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'archipel'), { [libraryId]: places }, { merge: true }));
}

// --- Expéditions (S108) : les trois propositions de chaque bibliothèque ; espace personnel, déjà couvert par les règles ---

/** { [id de bibliothèque]: { liste, ecartees } } (js/expeditions.js), null si rien d'enregistré, undefined tant que pas lu. */
export const getExpeditions = () => state.expeditions;

export function saveExpeditions(libraryId, entry) {
  update({ expeditions: { ...state.expeditions, [libraryId]: entry } }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'expeditions'), { [libraryId]: entry }, { merge: true }));
}

// --- Séries finies (S106) : le nombre de tomes, dit par l'utilisateur ; espace personnel, déjà couvert par les règles ---

/** Totaux dits : Map id de série (js/series.js, seriesDocId) → { total, date }. */
export const getSeriesTotals = () => state.series;

/** Enregistre le total d'une série ; null l'efface. */
export function saveSeriesTotal(id, total) {
  const series = new Map(state.series);
  if (total) series.set(id, total);
  else series.delete(id);
  update({ series }); // affichage immédiat
  const ref = doc(db, 'users', state.user.uid, 'series', id);
  return track(total ? setDoc(ref, total) : deleteDoc(ref));
}

// --- Vitrine publique de la wishlist (S64) : copie lisible sans compte, à part de la bibliothèque ---
//
// vitrines/{id} : ce que tout le monde peut lire, donc sans le moindre identifiant ; vitrines/{id}/prive/proprietaire : { uid },
// lu par les règles seulement ; users/{uid}/vitrines/{idBibliothèque} : identifiant et choix, pour retrouver et mettre à jour.

/** Vitrine publiée pour une bibliothèque : { id, titre, prix, liens, exclus, publieLe, empreinte }, ou null. */
export const getShowcase = (libraryId = state.libraryId) => state.vitrines.get(libraryId) ?? null;

const showcaseRef = (id) => doc(db, 'vitrines', id);
const showcaseOwnerRef = (id) => doc(db, 'vitrines', id, 'prive', 'proprietaire');

/** Envoie tout ou rien, et attend la réponse du serveur : on ne dit pas « publié » ou « fermé » sans le savoir. */
async function commitShowcase(fill) {
  if (!navigator.onLine) throw new Error('Cet appareil est hors ligne : réessayez en ligne.');
  const batch = writeBatch(db);
  fill(batch);
  try {
    await batch.commit();
  } catch (error) {
    if (error.code === 'permission-denied') throw new Error('Firebase refuse : les règles à jour (fichier firestore.rules) ne sont sans doute pas publiées dans la console Firebase.');
    throw new Error(describe(error));
  }
}

/** Publie ou met à jour la vitrine d'une bibliothèque ; choices : choix gardés dans l'espace personnel. */
export async function publishShowcase(libraryId, showcase, choices) {
  const known = getShowcase(libraryId);
  const id = known?.id ?? newShowcaseId();
  await commitShowcase((batch) => {
    if (!known) batch.set(showcaseOwnerRef(id), { uid: state.user.uid });
    batch.set(showcaseRef(id), showcase);
    batch.set(doc(db, 'users', state.user.uid, 'vitrines', libraryId), { ...choices, id });
  });
  return id;
}

/** Ferme la vitrine : l'adresse ne s'ouvre plus. */
export async function revokeShowcase(libraryId) {
  const known = getShowcase(libraryId);
  if (!known) return;
  await commitShowcase((batch) => {
    batch.delete(showcaseRef(known.id));
    batch.delete(showcaseOwnerRef(known.id));
    batch.delete(doc(db, 'users', state.user.uid, 'vitrines', libraryId));
  });
}

// --- Florilèges (S66) : espace personnel, déjà couvert par les règles ---

export const getAnthologies = (libraryId = state.libraryId) => anthologiesOf(state.florileges, libraryId);
export function getAnthology(id) {
  const anthology = state.florileges.get(id);
  return anthology ? { ...anthology, id } : null;
}
/** Clé de la vitrine d'un florilège, à côté de celles des wishlists (une par bibliothèque). */
export const anthologyShowcaseKey = (id) => `florilege-${id}`;
export const newAnthologyId = () => doc(collection(db, 'users', state.user.uid, 'florileges')).id;

/** Enregistre un florilège ({ id, … }). */
export function saveAnthology({ id, ...anthology }) {
  const known = state.florileges.get(id);
  update({ florileges: new Map(state.florileges).set(id, anthology) }); // affichage immédiat, même hors ligne
  const ref = doc(db, 'users', state.user.uid, 'florileges', id);
  if (!known) return track(setDoc(ref, anthology));
  // S129 : seulement ce qui a changé ; un champ retiré est effacé.
  const changed = [...new Set([...Object.keys(known), ...Object.keys(anthology)])].filter((field) => !sameValue(known[field], anthology[field]));
  if (!changed.length) return Promise.resolve();
  return track(setDoc(ref, Object.fromEntries(changed.map((field) => [field, anthology[field] ?? deleteField()])), { mergeFields: changed }));
}

/** Supprime un florilège ; ses volumes restent dans la bibliothèque. Sa vitrine doit être fermée d'abord (revokeShowcase). */
export function deleteAnthology(id) {
  const florileges = new Map(state.florileges);
  florileges.delete(id);
  update({ florileges });
  return track(deleteDoc(doc(db, 'users', state.user.uid, 'florileges', id)));
}
