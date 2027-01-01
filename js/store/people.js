// Personnes sans compte (S61) : leur liste, et la personne de chaque bibliothèque. Espace personnel, déjà couvert par les règles.

import { arrayRemove, arrayUnion, deleteField, doc } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { commitInBatches, db, state, update } from './core.js';
import { overlaid } from './writes.js';
import { readerName, readerOf, readersPatch, renamedReader, withLibraryReader, withReader, withoutReader } from '../readers.js';

let storedPeople = []; // la liste telle qu'enregistrée (readersPatch)
export const rememberPeople = (list) => { storedPeople = Array.isArray(list) ? list : []; };

/** S192 : seules les différences partent : une personne ajoutée ou renommée sur un autre appareil reste. */
export function saveReaders(readers) {
  const { retires, ajoutes, parBibliotheque } = readersPatch(state.readers, readers, storedPeople);
  Object.assign(state, { readers });
  update({ items: overlaid() }); // affichage immédiat, même hors ligne
  const write = (data) => (batch) => batch.set(doc(db, 'users', state.user.uid, 'settings', 'lecteurs'), data, { merge: true });
  const libraries = Object.entries(parBibliotheque).map(([id, reader]) => [id, reader ?? deleteField()]);
  return commitInBatches([
    retires.length && write({ personnes: arrayRemove(...retires) }), ajoutes.length && write({ personnes: arrayUnion(...ajoutes) }),
    libraries.length && write({ parBibliotheque: Object.fromEntries(libraries) }),
  ].filter(Boolean));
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
