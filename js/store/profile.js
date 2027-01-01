// Mon profil et les ex-libris (S78, S80), et leur retour depuis une sauvegarde (S192).

import { deleteDoc, deleteField, doc, getDocFromServer, setDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { getCircle, saveSharing } from './circle.js';
import { db, getLibrary, getProfile, state, track, update } from './core.js';
import { setLibraryReader } from './people.js';
import { cleanSharing } from '../circle.js';
import { mainLibraryId, normalizeEmail } from '../libraries.js';
import { cleanProfile } from '../profile.js';
import { ME, readerOf } from '../readers.js';

export const libraryRef = (id) => doc(db, 'libraries', id);
export const myProfile = () => {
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

/**
 * S192 : ce que la sauvegarde garde de vous, remis là où rien n'existe encore ; un ex-libris ou un partage déjà choisi ici n'est pas remplacé.
 * Le partage ne revient que dans sa propre bibliothèque (same), ou si aucun ami ne peut la voir. empty : la bibliothèque était vide.
 * Retourne { repris: [noms], undo }.
 */
export async function restoreIdentity({ profil = null, exlibris = null, partage = null, lecteur = null }, { same = false, empty = false } = {}) {
  const library = getLibrary();
  const uid = state.user.uid;
  const main = library.id === mainLibraryId(uid);
  const repris = [];
  const undo = [];
  const profileRef = doc(db, 'users', uid, 'settings', 'profil');
  if (profil && !(await getDocFromServer(profileRef)).exists()) {
    await saveProfile(profil);
    repris.push('votre ex-libris');
    undo.push(() => { update({ profil: null }); return track(deleteDoc(profileRef)); });
  }
  if (exlibris && !main && ownsLibrary(library) && !library.profils?.bibliotheque && await saveExlibris(exlibris)) {
    repris.push('l\'ex-libris de la bibliothèque');
    undo.push(() => track(updateDoc(libraryRef(library.id), { 'profils.bibliotheque': deleteField() })));
  }
  const unseen = state.liens !== null && !getCircle().amis.length;
  if (partage && ownsLibrary(library) && !state.partages[library.id] && (same || unseen)) {
    await saveSharing(partage);
    repris.push('ce que la bibliothèque montre à vos amis');
    undo.push(() => saveSharing(cleanSharing(null)));
  }
  if (lecteur && empty && !readerOf(state.readers, library.id)) { // « Bibliothèque de Léo » : sans cela, ses lectures reviennent mais ne s'affichent pas
    setLibraryReader(library.id, lecteur);
    undo.push(() => setLibraryReader(library.id, ME));
  }
  return { repris, undo: () => Promise.all(undo.map((back) => back())) };
}
