// Supprimer hors ligne sans effacer ce qu'un autre appareil a écrit depuis (S195, js/removals.js).

import { doc, runTransaction, waitForPendingWrites } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { db, describe, state, update } from './core.js';
import { overlaid, revisions } from './writes.js';
import { changeRemovals, changedSince, readRemovals, seenOf } from '../removals.js';
import { ME, readerKey } from '../readers.js';
import { sharedReadingId } from '../family.js';

const same = (entry) => (other) => other.item === entry.item && other.bibliotheque === entry.bibliotheque;
const itemPath = ({ bibliotheque, item }) => `libraries/${bibliotheque}/items/${item}`;
const readingPath = (key) => `users/${state.user.uid}/lectures/${key}`;
const refOf = (path) => doc(db, ...path.split('/'));

function remember(change) {
  const retraits = changeRemovals(state.user.uid, change);
  Object.assign(state, { retraits });
  update({ items: overlaid() });
}
/** À la connexion, et quand un autre onglet a changé la liste. */
export function loadRemovals() {
  Object.assign(state, { retraits: state.user ? readRemovals(state.user.uid) : [] });
}
globalThis.addEventListener?.('storage', ({ key }) => {
  if (key !== 'bibliotheque.retraits' || !state.user) return;
  loadRemovals();
  update({ items: overlaid() });
});

/** Le serveur ne répond pas : ce que l'on supprime a pu changer ailleurs. */
export const mustWait = () => state.fromCache || navigator.onLine === false;

/** Cache ces volumes et garde leur suppression pour le retour du réseau. entries : [{ id, readers, depart? }]. */
export function deferRemovals(entries) {
  const le = new Date().toISOString();
  const made = entries.map(({ id, readers, depart }) => {
    const item = { bibliotheque: state.libraryId, item: id };
    const path = itemPath(item);
    const keys = readers.map((reader) => readerKey(state.libraryId, id, reader));
    return {
      ...item, le, titre: state.items.find((one) => one.id === id)?.meta?.titre ?? '',
      vus: {
        [path]: seenOf(true, revisions.get(path)),
        ...Object.fromEntries(keys.map((key) => [readingPath(key), seenOf(state.lectures.has(key), revisions.get(readingPath(key)))])),
      },
      ...(depart ? { depart } : {}),
    };
  });
  try {
    remember((list) => [...list.filter((entry) => !made.some(same(entry))), ...made]);
  } catch {
    update({ error: 'Le stockage de cet appareil est plein : suppression non enregistrée. Recommencez une fois connecté.' });
  }
}

/** Oublie la suppression de ces volumes ; retourne ceux qui attendaient vraiment. */
export function forgetRemovals(ids, libraryId = state.libraryId) {
  const waiting = state.retraits.filter(({ item, bibliotheque }) => bibliotheque === libraryId && ids.includes(item) && !underway.has(item)).map(({ item }) => item);
  if (waiting.length) remember((list) => list.filter(({ item, bibliotheque }) => bibliotheque !== libraryId || !waiting.includes(item)));
  return waiting;
}

/** Volumes de la bibliothèque affichée, supprimés ici et changés ailleurs : la question à poser. */
export const getDisputedRemovals = () => state.retraits.filter(({ change, bibliotheque }) => change && bibliotheque === state.libraryId);

const underway = new Map(); // volume → promesse de sa suppression, le temps que le serveur réponde
/** « Annuler » pendant que le serveur supprime : attendre la fin, puis remettre. */
export const settled = (ids) => Promise.all(ids.map((id) => underway.get(id)));
export const isUnderway = (id) => underway.has(id);

let running = false;
/** Le réseau est là : chaque volume est relu, puis supprimé ou rendu. onRemoved(retrait) : il n'est plus sur le serveur. */
export async function settleRemovals(onRemoved) {
  if (running || !state.retraits.some(({ change }) => !change)) return;
  running = true;
  const { uid } = state.user;
  try {
    await waitForPendingWrites(db).catch(() => {}); // un geste d'ici arrivé après la suppression ferait renaître le volume
    for (const entry of state.retraits.filter(({ change }) => !change)) {
      if (state.user?.uid !== uid) return;
      if (!state.retraits.some(same(entry))) continue; // annulé entre-temps
      const work = settleOne(entry);
      underway.set(entry.item, work.catch(() => {}));
      try {
        const change = await work;
        if (state.user?.uid !== uid) return;
        if (!change) onRemoved(entry);
        remember((list) => list.flatMap((one) => (!same(entry)(one) ? [one] : change ? [{ ...one, change }] : [])));
      } catch (error) {
        if (state.user?.uid !== uid) return;
        if (error.code !== 'permission-denied') return; // réseau reparti : au prochain retour
        remember((list) => list.filter((one) => !same(entry)(one)));
        update({ error: describe(error) });
      } finally {
        underway.delete(entry.item);
      }
    }
  } finally {
    running = false;
  }
}

function settleOne(entry) {
  const { bibliotheque, item, vus } = entry;
  const paths = Object.keys(vus);
  return runTransaction(db, async (transaction) => {
    const documents = [];
    for (const path of paths) {
      const snapshot = await transaction.get(refOf(path));
      documents.push({ path, vus: vus[path], data: snapshot.exists() ? snapshot.data() : undefined });
    }
    const found = documents.find(({ path }) => path === itemPath(entry)).data;
    const change = found ? changedSince(documents) : null; // déjà supprimé ailleurs : rien à demander
    if (change) return change;
    const { uid } = state.user;
    transaction.delete(refOf(itemPath(entry)));
    transaction.delete(refOf(`libraries/${bibliotheque}/photos/${item}`));
    for (const { path, data } of documents) {
      if (path === itemPath(entry) || !data) continue;
      transaction.delete(refOf(path));
      if (state.settings.partageLectures) transaction.delete(refOf(`libraries/${bibliotheque}/lectures/${sharedReadingId(uid, item, data.lecteur ?? ME)}`));
    }
    return null;
  });
}
