// Socle du magasin (js/store.js) : connexion à Firebase, état, abonnés, chemins des documents, écriture par lots.
// Seuls js/store.js et ses modules l'importent ; le reste de l'application passe par js/store.js.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { browserLocalPersistence, browserPopupRedirectResolver, indexedDBLocalPersistence, initializeAuth } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  doc, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, writeBatch,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { backupDates } from '../backup.js';
import { packOperations, sizeOf } from '../batches.js';
import { sharedReadingId } from '../family.js';
import { firebaseConfig } from '../firebase-config.js';
import { foldedShelves } from '../folding.js';
import { isHidden } from '../removals.js';
import { unknownOf } from '../keep.js';
import { canEdit } from '../libraries.js';
import { cleanProfile } from '../profile.js';
import { ME, cleanReaders, readerName } from '../readers.js';
import { pinnedTags, savedSearches } from '../search.js';

export const SETTINGS_KEY = 'bibliotheque.ui'; // copie locale, pour afficher le bon thème avant la connexion

const SETTING_VALUES = {
  style: ['classique', 'rayonnage', 'cabinet'], // S68 ; une ambiance par style (js/style.js)
  theme: ['velin', 'acajou', 'nuit'],
  rayonnageAmbiance: ['rayonnage', 'rayonnage-nuit'],
  cabinetAmbiance: ['cabinet', 'cabinet-clair', 'cabinet-nuit'],
  clarte: ['choisie', 'appareil'], // S196 : l'ambiance choisie, ou celle qui suit le clair et le sombre de l'appareil
  vue: ['etagere', 'mur', 'liste', 'archipel'], // archipel : S93 ; au Cabinet depuis S137, les deux autres styles ont la leur (js/style.js)
  vueRayonnage: ['etagere', 'mur', 'liste', 'archipel'],
  vueClassique: ['catalogue', 'etagere', 'mur', 'liste', 'archipel'],
  rangement: ['type', 'univers', 'genre', 'teinte'],
  // S48 : continues par défaut. Nouvelle clé : « tablettes » (S34) valait « separees » sans qu'on l'ait choisi.
  meuble: ['continues', 'separees'],
  murTaille: ['moyenne', 'petite', 'grande'], // taille des couvertures
  gardien: ['passe', 'reste'], // il passe de temps en temps dans la Collection, ou reste chez lui (js/ui/guardian-visit.js)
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

const app = initializeApp(firebaseConfig);
export const auth = initializeAuth(app, {
  // S202 : Firebase laisse 2,5 s à IndexedDB ; passé ce délai, sans second choix, la connexion n'était gardée qu'en mémoire et se perdait.
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});
auth.languageCode = 'fr';
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
});

export const state = {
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
  periodiques: new Map(), // titres de magazines (users/{uid}/periodiques, S170, js/periodicals.js)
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
  veille: undefined, // S180 : users/{uid}/settings/veille, { [bibliothèque]: … } (js/watch.js) ; undefined tant qu'il n'est pas lu
  expeditions: undefined, // S108 : users/{uid}/settings/expeditions, { [bibliothèque]: { liste, ecartees } } ; undefined tant qu'il n'est pas lu
  gardien: undefined, // users/{uid}/settings/gardien, js/guardian.js ; undefined tant qu'il n'est pas lu, null s'il n'existe pas
  trophees: undefined, // S107 : users/{uid}/settings/trophees, paliers obtenus ; undefined tant qu'il n'est pas lu, null s'il n'existe pas
  departs: new Map(), // S143 : volumes partis (users/{uid}/departs), toutes bibliothèques
  phrases: new Map(), // S142 : phrases du Récit (users/{uid}/phrases), toutes bibliothèques
  florileges: new Map(), // florilèges de ce compte (users/{uid}/florileges, S66), toutes bibliothèques
  vitrines: new Map(), // vitrines publiées par ce compte, par bibliothèque (users/{uid}/vitrines, S64)
  rafale: [], // codes scannés en rafale ou hors ligne (users/{uid}/rafale), toutes bibliothèques
  retraits: [], // S195 : volumes supprimés ici hors ligne, en attente du réseau (js/removals.js)
  items: [], // volumes affichés : rawItems + lectures personnelles
  settings: cleanSettings(readLocalSettings()),
  pendingWrites: false,
  fromCache: true,
  syncedAt: null, // dernière réception du serveur pour la bibliothèque affichée (ISO), gardée sur l'appareil
  error: null,
};
export const listeners = new Set();

function readLocalSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {};
  } catch {
    return {};
  }
}

/** Réglages connus, complétés par leurs valeurs par défaut ; ceux d'une version plus récente sont gardés tels quels (S77). */
export function cleanSettings(raw) {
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

export const describe = (error) => ERROR_MESSAGES[error.code] ?? `Erreur : ${error.message}`;

export function update(changes) {
  Object.assign(state, changes);
  for (const listener of listeners) {
    try {
      listener();
    } catch (error) { // S193 : un écran en panne n'empêche ni les autres de suivre, ni l'écriture en cours ; l'erreur reste dans la console
      console.error(error);
    }
  }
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
export const getSync = () => ({ pendingWrites: state.pendingWrites || state.retraits.some(({ change }) => !change), pendingCount: state.pendingCount ?? 0, fromCache: state.fromCache, syncedAt: state.syncedAt, error: state.error });
export const getLibraries = () => state.libraries;
export const getLibrary = () => state.libraries.find(({ id }) => id === state.libraryId) ?? null;
export const canEditLibrary = () => canEdit(getLibrary(), state.user?.uid);
/** Lectures personnelles de toutes les bibliothèques : [{ key, bibliotheque, item, lecture, etats, volume }]. */
export const getReadings = () => [...state.lectures].filter(([, record]) => !isHidden(state.retraits, record.bibliotheque, record.item)).map(([key, record]) => ({ ...record, key }));
export const getReceivedInvitations = () => state.invitationsRecues;
export const getSentInvitations = () => state.invitationsEnvoyees;
export const getReservation = (itemId) => state.reservations.get(itemId) ?? null;
export const getBurst = () => state.rafale;
/** Titres de magazines suivis (S170) : Map id → fiche de titre. */
export const getPeriodicals = () => state.periodiques;
/** Liste de référence d'une gamme (js/ranges.js), ou undefined si elle n'a jamais été lue. */
export const getRange = (id) => state.gammes.get(id);

export function libraryPath(...segments) {
  if (!state.user) throw new Error('Connectez-vous pour modifier la bibliothèque.');
  if (!state.libraryId) throw new Error('Aucune bibliothèque ouverte.');
  return ['libraries', state.libraryId, ...segments];
}
export const itemRef = (id) => doc(db, ...libraryPath('items', id));
export const photoRef = (id) => doc(db, ...libraryPath('photos', id));
export const readingRef = (key) => doc(db, 'users', state.user.uid, 'lectures', key);
export const sharedReadingRef = (libId, itemId, reader = ME) => doc(db, 'libraries', libId, 'lectures', sharedReadingId(state.user.uid, itemId, reader));
/** Personnes dont une lecture peut exister pour un volume : le compte, puis ses proches sans compte. */
export const everyReader = () => [ME, ...state.readers.personnes.map(({ id }) => id)];
export const nameFor = (reader) => readerName(state.readers, reader) || getProfile().nom;
export const reservationRef = (itemId) => doc(db, ...libraryPath('reservations', itemId));

/** Les écritures ne sont pas attendues : hors ligne, leur confirmation n'arrive qu'au retour du réseau. */
export function track(promise) {
  promise.catch((error) => update({ error: describe(error) }));
  return promise;
}

/** Opération d'écriture avec la taille de son document (packOperations). */
export const weighed = (operation, data) => Object.assign(operation, { size: sizeOf(data) });

/**
 * Envoie les opérations par lots, dans l'ordre ; la promesse se résout quand tous les lots sont confirmés. S129 : un document effacé
 * ailleurs fait refuser tout le lot ; ses opérations sont alors reprises une par une, et la fiche modifiée ici revient entière
 * (operation.recreate) : une modification n'est jamais perdue parce que le volume a été supprimé sur un autre appareil.
 * S187 : cette reprise ne survit pas à un redémarrage (le lot en attente est alors renvoyé par Firestore, sans ce code) : un seul volume supprimé
 * ailleurs emportait tous les autres. Chaque fiche modifiée part donc seule ; ajouts, retraits et restaurations restent groupés.
 */
export function commitInBatches(operations) {
  return Promise.all(packOperations(operations, { alone: ({ recreate }) => Boolean(recreate) }).map((lot) => {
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

export const toRecord = ({ id, ...record }) => record;
export const now = () => new Date().toISOString();

/** Mon nom et mon ex-libris (S78), complétés par le nom du compte. */
export const getProfile = () => cleanProfile(state.profil, state.user?.displayName ?? '');

export const OTHER_LIBRARIES_TTL = 10 * 60 * 1000;
export const otherLibrariesCache = new Map(); // libId → { date, items }
