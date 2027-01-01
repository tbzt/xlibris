// Cercle d'amis (S82) et demandes d'emprunt (S78) : leurs écoutes, la copie montrée aux amis, les réponses.

import {
  arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where, writeBatch,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { commitInBatches, db, getLibrary, getProfile, listeners, now, otherLibrariesCache, state, track, update } from './core.js';
import { changeOperation, unpack } from './writes.js';
import { acceptedLink, buildCatalogue, catalogueId, catalogueKey, cleanSharing, linkId, newLink, readLinks, sharesNothing } from '../circle.js';
import { localDay } from '../day.js';
import { giveBack, lend } from '../item-edit.js';
import { canEdit, normalizeEmail } from '../libraries.js';
import { cleanProfile } from '../profile.js';
import { answers, assertFree, borrowedFromFriends, inbox, myRequest, newRequest, requestId } from '../requests.js';
import { changesBetween } from '../revision.js';

/**
 * Demandes d'emprunt (S78) des bibliothèques partagées : toutes si je les gère, sinon les miennes. Règles v6 pas encore publiées :
 * l'écoute est refusée, et l'application ne propose rien.
 */
const requestWatches = new Map(); // bibliothèque → { all, stop, list }
export function closeRequests() {
  for (const { stop } of requestWatches.values()) stop();
  requestWatches.clear();
}
export function openRequests() {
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
export function openCircle({ uid, email }) {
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
/** S192 : seules les cases changées partent : un rayon retiré sur un autre appareil ne redevient pas visible. */
export function saveSharing(sharing) {
  const { libraryId } = state;
  const [before, next] = [getSharing(libraryId), cleanSharing(sharing)];
  const removed = before.salles.filter((salle) => !next.salles.includes(salle));
  const added = next.salles.filter((salle) => !before.salles.includes(salle));
  const write = (values) => (batch) => batch.set(doc(db, 'users', state.user.uid, 'settings', 'cercle'), { partages: { [libraryId]: values } }, { merge: true });
  const operations = [
    removed.length && write({ salles: arrayRemove(...removed) }), added.length && write({ salles: arrayUnion(...added) }),
    before.envies !== next.envies && write({ envies: next.envies }),
  ].filter(Boolean);
  update({ partages: { ...state.partages, [libraryId]: next } });
  return commitInBatches(operations);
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
