// Vitrines publiques (S64) et florilèges (S66).

import { collection, deleteDoc, deleteField, doc, setDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { db, describe, state, track, update } from './core.js';
import { anthologiesOf } from '../anthology.js';
import { sameValue } from '../revision.js';
import { newShowcaseId } from '../showcase.js';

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
