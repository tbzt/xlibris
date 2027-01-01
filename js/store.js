// État applicatif : compte, bibliothèques, volumes, lectures personnelles et réglages, synchronisés par Firestore.
// Firestore garde une copie locale : lecture et écriture fonctionnent hors ligne,
// l'envoi se fait au retour du réseau.
//
// Seule porte d'entrée du magasin. Le socle, l'écriture, le cercle, l'accès, les vitrines et l'espace personnel sont dans js/store/.

import {
  GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocFromServer, getDocs, getDocsFromServer, onSnapshot, query,
  setDoc, updateDoc, where, writeBatch,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { openAccess } from './store/access.js';
import { closeRequests, openCircle, openRequests } from './store/circle.js';
import {
  OTHER_LIBRARIES_TTL, SETTINGS_KEY, auth, cleanSettings, commitInBatches, db, describe, everyReader, getLibrary, getProfile, itemRef,
  libraryPath, now, otherLibrariesCache, photoRef, readingRef, reservationRef, sharedReadingRef, state, toRecord, track, update, weighed,
} from './store/core.js';
import { rememberPeople, saveReaders } from './store/people.js';
import { libraryRef, myProfile } from './store/profile.js';
import { anthologyShowcaseKey, revokeShowcase } from './store/showcases.js';
import {
  deferRemovals, forgetRemovals, isUnderway, loadRemovals, mustWait, settleRemovals, settled,
} from './store/removals.js';
import { rememberSession, shouldRetrySession } from './store/session.js';
import { readableOf } from './store/unreadable.js';
import {
  asReading, changeOperation, deletedHere, gestures, itemOperations, overlaid, plainItem, readingOperations, recordOperations, reunite,
  revisions, unpack,
} from './store/writes.js';
import { migrateItem } from './catalog.js';
import { catalogueId, cleanSharing } from './circle.js';
import { localDay } from './day.js';
import { departedReadings, isDeparture, newDeparture } from './departures.js';
import { newReservation, sharedReading, sharedReadingId } from './family.js';
import { compareVersions } from './keep.js';
import {
  INVITE_ROLES, cleanLibraryName, defaultLibraryName, invitationId, mainLibraryId, newLibrary, normalizeEmail, pickActiveLibrary,
  readingKey, readingRecord, sortLibraries, splitItem,
} from './libraries.js';
import { isPhrase } from './phrases.js';
import { cleanProfile } from './profile.js';
import {
  ME, cleanReaders, mergeReaders, readerKey, readerOf,
} from './readers.js';
import { changesBetween, sameValue, settleConflict } from './revision.js';
import { APP_VERSION } from './version.js';

export { getUnreadable } from './store/unreadable.js';
export { getDisputedRemovals } from './store/removals.js';
export { getExlibris, getSignature, ownsLibrary, restoreIdentity, saveExlibris, saveProfile } from './store/profile.js';
export { getReaders, getLibraryReader, getItemsReadBy, addReader, renameReader, removeReader, setLibraryReader } from './store/people.js';
export {
  subscribe, getStatus, getUser, getItems, getItem, getSettings, getSync, getLibraries, getLibrary, canEditLibrary, getReadings,
  getReceivedInvitations, getSentInvitations, getReservation, getBurst, getRange, getPeriodicals, getProfile,
} from './store/core.js';
export {
  memberProfile, ownerOf, circleOpen, getCircle, getFriendCatalogues, getCircleError, getSharing, saveSharing, inviteFriend, acceptFriend,
  dropLink, removeFriend, requestsOpen, getInbox, getAnswers, getBorrowedFromFriends, getRequests, requestKey, getMyRequest, askToBorrow,
  cancelRequest, setRequestState, markAnswerSeen, grantRequest, confirmReturn, clearGranted,
} from './store/circle.js';
export {
  isAdmin, getAllowedEmails, saveAllowedEmails, getAccess, getAccessInbox, getMyAccess, askForAccess, answerAccess, dropAccessRequest,
  allowEmail, forbidEmail,
} from './store/access.js';
export {
  getShowcase, publishShowcase, revokeShowcase, getAnthologies, getAnthology, anthologyShowcaseKey, newAnthologyId, saveAnthology,
  deleteAnthology,
} from './store/showcases.js';
export {
  getPhrases, savePhrase, putBurstEntry, deleteBurstEntries, saveRange, savePeriodical, getTrophies, saveTrophies, getGuardian, saveGuardian, getUpkeep, saveUpkeep, claimSearch,
  releaseSearch, getIslandPlaces, saveIslandPlaces, getExpeditions, saveExpeditions, getWatch, saveWatch, getSeriesTotals, saveSeriesTotal, saveSeriesPublished,
} from './store/personal.js';

const SYNCED_KEY = 'bibliotheque.synchro.'; // + id de bibliothèque : date de la copie locale (Vérifier, S20)

const SILENT_ERRORS = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

let settingsRead = false; // réglages du compte lus au moins une fois
let stopSync = () => {};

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
    const rawItems = changed ? readableOf(libraryId, snapshot.docs.map((document) => (!touched.has(document.id) && known.get(document.id)) || migrateItem({ ...unpack(document.ref.path, document.data()), id: document.id }))) : state.rawItems; // S193 : une fiche abîmée est mise de côté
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
    if (!snapshot.metadata.fromCache) settleNow(); // S195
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

  const stopPeriodicals = onSnapshot(collection(db, 'users', uid, 'periodiques'), (snapshot) => { // S170
    update({ periodiques: new Map(snapshot.docs.map((document) => [document.id, document.data()])) });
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
    rememberPeople(snapshot.data()?.personnes);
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
  const stopWatch = onSnapshot(doc(db, 'users', uid, 'settings', 'veille'), (snapshot) => {
    if (snapshot.exists() || !snapshot.metadata.fromCache) update({ veille: snapshot.data() ?? null });
  }, () => {}); // S180
  const stopExpeditions = onSnapshot(doc(db, 'users', uid, 'settings', 'expeditions'), (snapshot) => update({ expeditions: snapshot.data() ?? null }), () => {}); // S108
  // Hors ligne et jamais lu ici, un document « absent » ne prouve rien : on attend le serveur, sans quoi ses traits datés deviendraient
  // « déjà là ». Les changements d'origine comptent : au retour du réseau, seule l'absence confirmée change.
  const stopGuardian = onSnapshot(doc(db, 'users', uid, 'settings', 'gardien'), { includeMetadataChanges: true }, (snapshot) => {
    if (!snapshot.exists() && snapshot.metadata.fromCache) return;
    const gardien = snapshot.data() ?? null;
    if (state.gardien === undefined || JSON.stringify(gardien) !== JSON.stringify(state.gardien)) update({ gardien });
  }, () => {});

  // S107 ; S192 : même attente, sans quoi un appareil neuf hors ligne se croirait à sa première fois et effacerait les dates des paliers.
  const stopTrophies = onSnapshot(doc(db, 'users', uid, 'settings', 'trophees'), { includeMetadataChanges: true }, (snapshot) => {
    if (!snapshot.exists() && snapshot.metadata.fromCache) return;
    const trophees = snapshot.data() ?? null;
    if (state.trophees === undefined || JSON.stringify(trophees) !== JSON.stringify(state.trophees)) update({ trophees });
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
    stopPeriodicals();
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
    stopWatch();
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

let authSeen = false; // première réponse de Firebase reçue
onAuthStateChanged(auth, (user) => {
  stopSync();
  stopSync = () => {};
  photoCache.clear();
  mainLibraryChecked = false;
  readersLoaded = false;
  settingsRead = false;
  const empty = {
    libraries: [], libraryId: null, rawItems: [], lectures: new Map(), readers: cleanReaders(null), items: [], invitationsRecues: [], invitationsEnvoyees: [],
    reservations: new Map(), rafale: [], gammes: new Map(), periodiques: new Map(), series: new Map(), vitrines: new Map(), florileges: new Map(), departs: new Map(), phrases: new Map(), demandes: [], demandesOuvertes: new Set(), monAcces: undefined, acces: { demandes: null, comptes: null, erreur: '' }, profil: null, gardien: undefined, trophees: undefined, expeditions: undefined, veille: undefined, entretien: undefined, archipel: undefined, liens: null, catalogues: [], mesCatalogues: null, partages: {}, cercleErreur: '',
    pendingWrites: false, error: null,
  };
  otherLibrariesCache.clear();
  for (const memory of [revisions, gestures, deletedHere]) memory.clear();
  const opening = !authSeen;
  authSeen = true;
  if (!user) {
    if (opening && shouldRetrySession()) {
      location.reload();
      return;
    }
    update({ status: 'signed-out', user: null, ...empty });
    return;
  }
  rememberSession(true);
  const { uid, displayName, email } = user;
  update({ status: 'loading', user: { uid, displayName, email }, ...empty });
  loadRemovals();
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

export const signOut = () => {
  rememberSession(false);
  return firebaseSignOut(auth);
};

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

/** S195 : les suppressions faites hors ligne, dès que le serveur répond. */
const settleNow = () => settleRemovals(({ bibliotheque, item }) => { if (bibliotheque === state.libraryId) forgetHere(item); });
globalThis.addEventListener?.('online', settleNow); // Firestore ne remarque pas toujours une coupure brève
const readersOf = (id) => everyReader().filter((reader) => state.lectures.has(readerKey(state.libraryId, id, reader)));
/** Ce volume n'est plus sur le serveur, ou va l'être : remis, il se récrira entier. */
function forgetHere(id) {
  const keys = readersOf(id).map((reader) => readerKey(state.libraryId, id, reader));
  deletedHere.add(itemRef(id).path);
  for (const path of [itemRef(id).path, ...keys.map((key) => readingRef(key).path)]) for (const memory of [revisions, gestures]) memory.delete(path);
  removedReadings.set(id, keys.map((key) => [key, state.lectures.get(key)]));
}

/** Effacements d'un volume : fiche, photo, lectures de chaque personne et leurs copies partagées. */
function deleteOperations(id) {
  const readers = readersOf(id);
  const keys = readers.map((reader) => readerKey(state.libraryId, id, reader));
  forgetHere(id);
  return [
    (batch) => batch.delete(itemRef(id)),
    (batch) => batch.delete(photoRef(id)),
    ...keys.map((key) => (batch) => batch.delete(readingRef(key))),
    ...(state.settings.partageLectures ? readers.map((reader) => (batch) => batch.delete(sharedReadingRef(state.libraryId, id, reader))) : []),
  ];
}

/**
 * Remet un volume supprimé (annulation, S20) : fiche commune, lectures et photo de couverture.
 * Même identifiant : prêts, réservations et liens restent valables.
 */
export function restoreItems(items, photos = []) {
  const kept = new Set(forgetRemovals(items.map(({ id }) => id))); // S195 : supprimés hors ligne, ils n'étaient que cachés
  const late = items.filter(({ id }) => isUnderway(id));
  if (late.length) settled(late.map(({ id }) => id)).then(() => restoreItems(late, late.map((item) => photos[items.indexOf(item)])));
  const gone = items.filter((item) => !kept.has(item.id) && !late.includes(item));
  if (gone.length) putBack(gone, gone.map((item) => photos[items.indexOf(item)]));
}
function putBack(items, photos) {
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

/** S195 : hors ligne, la suppression attend le réseau, et ne se fait que si personne n'a modifié le volume ailleurs. */
export function deleteItem(id) {
  deleteItems([id]);
}

/** Supprime plusieurs volumes (actions groupées, S28) : fiches, photos et lectures, par lots. */
export function deleteItems(ids) {
  forgetRemovals(ids); // « Supprimer quand même » : la question a sa réponse
  if (mustWait()) deferRemovals(ids.map((id) => ({ id, readers: everyReader() })));
  else track(commitInBatches(ids.flatMap(deleteOperations)));
}
/** Supprimé ici, modifié ailleurs (getDisputedRemovals) : il reste, et son souvenir de départ s'efface. */
export function keepDisputed({ item, depart }) {
  forgetRemovals([item]);
  if (depart) removeDepartures([depart]);
}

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
  const memories = departures.map(([id, departure]) => weighed((batch) => batch.set(departureRef(id), departure), departure));
  if (mustWait()) { // S195
    commitInBatches(memories);
    deferRemovals(items.map(({ id }, index) => ({ id, readers: everyReader(), depart: departures[index][0] })));
  } else commitInBatches([...memories, ...items.flatMap(({ id }) => deleteOperations(id))]);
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

/** Volumes d'une bibliothèque avec mes lectures, pour la sauvegarde (S59) ; une autre que celle affichée est lue au serveur. */
export async function getLibraryItems(libraryId) {
  if (libraryId === state.libraryId) return state.items;
  const snapshot = await getDocsFromServer(collection(db, 'libraries', libraryId, 'items'));
  return overlaid(readableOf(libraryId, snapshot.docs.map((document) => migrateItem(plainItem(document)))), state.lectures, libraryId);
}

/** Ce qui n'est pas dans les volumes d'une bibliothèque (items), pour sa sauvegarde : gammes, file, personnes et leurs lectures (S61). */
export function getPersonalData(libraryId = state.libraryId, items = state.items) {
  const lecteur = readerOf(state.readers, libraryId);
  const library = state.libraries.find(({ id }) => id === libraryId);
  const here = new Set(items.map(({ id }) => id));
  const known = new Set(state.libraries.map(({ id }) => id));
  const own = library?.profils?.bibliotheque;
  return {
    // S192 : votre ex-libris, celui de la bibliothèque, ce qu'elle montre à vos amis.
    profil: state.profil ? getProfile() : null,
    exlibris: own ? cleanProfile(own, library.nom) : null,
    partage: state.partages[libraryId] ? cleanSharing(state.partages[libraryId]) : null,
    // S192 : lectures dont la fiche n'est plus là ; avec la bibliothèque principale, celles faites dans une bibliothèque que vous avez quittée.
    lecturesSansVolume: [...state.lectures.values()].filter((record) => (record.bibliotheque === libraryId ? !here.has(record.item)
      : libraryId === mainLibraryId(state.user?.uid) && !known.has(record.bibliotheque))),
    gammes: Object.fromEntries(state.gammes),
    periodiques: Object.fromEntries(state.periodiques), // S170
    series: Object.fromEntries(state.series), // S106
    departs: Object.fromEntries([...state.departs].filter(([, { bibliotheque }]) => bibliotheque === libraryId)), // S143
    phrases: Object.fromEntries([...state.phrases].filter(([, { bibliotheque }]) => bibliotheque === libraryId)), // S142
    trophees: state.trophees ?? null, // S107
    gardien: state.gardien ?? null,
    expeditions: state.expeditions?.[libraryId] ?? null, // S108
    veille: state.veille?.[libraryId] ?? null, // S180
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
export async function restoreBackup({ items, photos = {}, removed = [], photosRemoved = [], gammes = {}, gammesRemoved = [], file = [], fileRemoved = [], lecteur, personnes = [], autresLectures = [], lecturesSansVolume = [], lecturesRemoved = [], florileges = {}, florilegesRemoved = [], series = {}, seriesRemoved = [], departs = {}, departsRemoved = [], phrases = {}, phrasesRemoved = [], periodiques = {}, periodiquesRemoved = [] }) {
  const personal = (name, id) => doc(db, 'users', state.user.uid, name, id);
  const { libraryId } = state;
  // S61 : les personnes du fichier d'abord ; les statuts des volumes vont à celle dont ils sont, pas à celle affichée.
  const known = mergeReaders(state.readers, cleanReaders({ personnes }));
  if (known.personnes.length > state.readers.personnes.length) saveReaders(known);
  await Promise.all([
    putItems(items, lecteur),
    commitInBatches(autresLectures.flatMap((record) => recordOperations({ ...record, bibliotheque: libraryId }))),
    commitInBatches(lecturesSansVolume.flatMap((record) => recordOperations(record))), // S192
    putPhotos(photos),
    commitInBatches([
      ...Object.entries(gammes).map(([id, range]) => weighed((batch) => batch.set(personal('gammes', id), range), range)),
      ...Object.entries(periodiques).map(([id, title]) => weighed((batch) => batch.set(personal('periodiques', id), title), title)), // S170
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
      ...periodiquesRemoved.map((id) => (batch) => batch.delete(personal('periodiques', id))),
      ...departsRemoved.map((id) => (batch) => batch.delete(personal('departs', id))),
      ...phrasesRemoved.map((id) => (batch) => batch.delete(personal('phrases', id))),
      ...seriesRemoved.map((id) => (batch) => batch.delete(personal('series', id))),
      ...fileRemoved.map((code) => (batch) => batch.delete(personal('rafale', code))),
    ]),
  ]);
}

/** S196 : l'appareil passe du clair au sombre ; aucun réglage ne change, les vues se remettent à l'ambiance. */
export const refreshViews = () => update({});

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
  if (!library || library.proprietaire !== state.user?.uid) throw new Error('Seule la personne propriétaire peut supprimer cette bibliothèque.');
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

// --- Partage (S14) ---

/** Invite un courriel dans une bibliothèque possédée (lecteur ou éditeur). Remplace une invitation en attente. */
export async function inviteMember(libraryId, email, role) {
  const library = state.libraries.find(({ id }) => id === libraryId);
  if (library?.proprietaire !== state.user?.uid) throw new Error('Seule la personne propriétaire peut inviter.');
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
      const items = readableOf(library.id, snapshot.docs.map(plainItem));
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
