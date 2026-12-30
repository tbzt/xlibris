// Comptes autorisés et demandes d'accès (S128) : l'administrateur du projet, et le compte qui attend.

import {
  arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, onSnapshot, setDoc, writeBatch,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { db, describe, now, state, track, update } from './core.js';
import { accessInbox, newAccessRequest } from '../access.js';
import { ADMIN_UID } from '../firebase-config.js';
import { normalizeEmail } from '../libraries.js';

/** S128 : demandes et comptes autorisés, pour l'administrateur seul. */
export function openAccess(uid) {
  if (uid !== ADMIN_UID) return () => {};
  const set = (values) => update({ acces: { ...state.acces, ...values } });
  const stops = [
    onSnapshot(collection(db, 'demandesAcces'), (snapshot) => set({ demandes: snapshot.docs.map((document) => ({ ...document.data(), id: document.id })), erreur: '' }), (error) => set({ erreur: describe(error) })),
    onSnapshot(doc(db, 'config', 'acces'), (snapshot) => set({ comptes: snapshot.data()?.emails ?? [] }), () => set({ comptes: [] })),
  ];
  return () => { for (const stop of stops) stop(); };
}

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
