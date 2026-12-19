// État applicatif : compte, items et réglages, synchronisés par Firestore.
// Firestore garde une copie locale : lecture et écriture fonctionnent hors ligne,
// l'envoi se fait au retour du réseau.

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
  getDocs,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const SETTINGS_KEY = 'bibliotheque.ui'; // copie locale, pour afficher le bon thème avant la connexion
const BATCH_SIZE = 450; // Firestore limite un lot à 500 écritures

const SETTING_VALUES = {
  theme: ['velin', 'acajou', 'nuit'],
  vue: ['etagere', 'mur', 'liste'],
  rangement: ['type', 'univers', 'teinte'],
  scan: ['ajouter', 'verifier'],
  ajoutType: ['livre', 'bd', 'comics', 'jdr'],
};

const ERROR_MESSAGES = {
  'permission-denied': 'Accès refusé par les règles Firestore.',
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
  status: 'loading', // 'loading' | 'signed-out' | 'ready'
  user: null,
  items: [],
  settings: cleanSettings(readLocalSettings()),
  pendingWrites: false,
  fromCache: true,
  error: null,
};
const listeners = new Set();
let stopSync = () => {};

function readLocalSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {};
  } catch {
    return {};
  }
}

/** Ne garde que les réglages connus ; complète avec les valeurs par défaut. */
function cleanSettings(raw) {
  return Object.fromEntries(
    Object.entries(SETTING_VALUES).map(([name, allowed]) => [
      name,
      allowed.includes(raw?.[name]) ? raw[name] : allowed[0],
    ]),
  );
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
export const getSync = () => ({ pendingWrites: state.pendingWrites, fromCache: state.fromCache, error: state.error });

function userPath(...segments) {
  if (!state.user) throw new Error('Connectez-vous pour modifier la bibliothèque.');
  return ['users', state.user.uid, ...segments];
}
const itemRef = (id) => doc(db, ...userPath('items', id));

/** Les écritures ne sont pas attendues : hors ligne, leur confirmation n'arrive qu'au retour du réseau. */
function track(promise) {
  promise.catch((error) => update({ error: describe(error) }));
}

function commitInBatches(operations) {
  for (let start = 0; start < operations.length; start += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const operation of operations.slice(start, start + BATCH_SIZE)) operation(batch);
    track(batch.commit());
  }
}

const toRecord = ({ id, ...record }) => record;
const now = () => new Date().toISOString();

function startSync(uid) {
  const stopItems = onSnapshot(collection(db, 'users', uid, 'items'), { includeMetadataChanges: true }, (snapshot) => {
    const changed = state.status !== 'ready' || snapshot.docChanges().length > 0;
    update({
      status: 'ready',
      items: changed ? snapshot.docs.map((document) => ({ ...document.data(), id: document.id })) : state.items,
      pendingWrites: snapshot.metadata.hasPendingWrites,
      fromCache: snapshot.metadata.fromCache,
    });
  }, (error) => update({ status: 'ready', error: describe(error) }));

  const stopSettings = onSnapshot(doc(db, 'users', uid, 'settings', 'ui'), (snapshot) => {
    if (!snapshot.exists()) return;
    const settings = cleanSettings(snapshot.data());
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    update({ settings });
  }, (error) => update({ error: describe(error) }));

  return () => {
    stopItems();
    stopSettings();
  };
}

onAuthStateChanged(auth, (user) => {
  stopSync();
  stopSync = () => {};
  if (!user) {
    update({ status: 'signed-out', user: null, items: [], pendingWrites: false, error: null });
    return;
  }
  const { uid, displayName, email } = user;
  update({ status: 'loading', user: { uid, displayName, email }, items: [], error: null });
  stopSync = startSync(uid);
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

/** Crée un item et retourne son identifiant. */
export function addItem(item) {
  const id = doc(collection(db, ...userPath('items'))).id;
  const date = now();
  track(setDoc(itemRef(id), { ...toRecord(item), dates: { ajout: date, maj: date } }));
  return id;
}

/** Fusionne changes dans l'item (les objets sont fusionnés, les tableaux remplacés). */
export function updateItem(id, changes) {
  track(setDoc(itemRef(id), { ...toRecord(changes), dates: { maj: now() } }, { merge: true }));
}

/** Remplace l'item entier (un champ vidé disparaît) et date la modification. */
export function saveItem(item) {
  track(setDoc(itemRef(item.id), { ...toRecord(item), dates: { ...item.dates, maj: now() } }));
}

export function deleteItem(id) {
  track(deleteDoc(itemRef(id)));
  track(deleteDoc(photoRef(id)));
}

// Photos de couverture : une vignette JPEG (data URL) par item, dans users/{uid}/photos/{id}.
// À part des items, pour que la collection reste légère ; lues à la demande, puis gardées en mémoire.
const photoRef = (id) => doc(db, ...userPath('photos', id));
const photoCache = new Map();

/** Data URL de la photo de l'item, ou null. Fonctionne hors ligne si la photo a déjà été lue. */
export function getPhoto(id) {
  if (!photoCache.has(id)) {
    photoCache.set(id, getDoc(photoRef(id))
      .then((snapshot) => snapshot.data()?.data ?? null)
      .catch(() => {
        photoCache.delete(id);
        return null;
      }));
  }
  return photoCache.get(id);
}

export function savePhoto(id, dataUrl) {
  photoCache.set(id, Promise.resolve(dataUrl));
  track(setDoc(photoRef(id), { data: dataUrl, date: now() }));
}

export function deletePhoto(id) {
  photoCache.delete(id);
  track(deleteDoc(photoRef(id)));
}

/** Toutes les photos { id: dataUrl }, pour la sauvegarde. */
export async function getAllPhotos() {
  const snapshot = await getDocs(collection(db, ...userPath('photos')));
  return Object.fromEntries(snapshot.docs.map((document) => [document.id, document.data().data]));
}

/** Enregistre des photos { id: dataUrl } (import d'une sauvegarde). */
export function putPhotos(photos) {
  commitInBatches(Object.entries(photos).map(([id, data]) => (batch) => {
    photoCache.set(id, Promise.resolve(data));
    batch.set(photoRef(id), { data, date: now() });
  }));
}

/** Enregistre les items tels quels (import, sauvegarde) ; un id déjà présent est remplacé. */
export function putItems(items) {
  commitInBatches(items.map((item) => (batch) => batch.set(itemRef(item.id), toRecord(item))));
}

/** Remplace toute la collection par items. */
export function replaceItems(items) {
  const kept = new Set(items.map(({ id }) => id));
  commitInBatches([
    ...state.items.filter(({ id }) => !kept.has(id)).map(({ id }) => (batch) => batch.delete(itemRef(id))),
    ...state.items.filter(({ id, manuel }) => !kept.has(id) && manuel?.photoCouverture).map(({ id }) => (batch) => batch.delete(photoRef(id))),
    ...items.map((item) => (batch) => batch.set(itemRef(item.id), toRecord(item))),
  ]);
}

export function saveSettings(settings) {
  const clean = cleanSettings(settings);
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
  update({ settings: clean });
  if (state.user) track(setDoc(doc(db, ...userPath('settings', 'ui')), clean));
}
