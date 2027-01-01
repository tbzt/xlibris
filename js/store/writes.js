// Écrire ce qui change, et rien d'autre (S129, js/revision.js) : volumes, lectures personnelles, révisions de deux appareils.

import { arrayRemove, arrayUnion, deleteField } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { canEditLibrary, commitInBatches, itemRef, nameFor, now, readingRef, sharedReadingRef, state, toRecord, weighed } from './core.js';
import { withPossessionDay } from '../arrival.js';
import { localDay } from '../day.js';
import { DEVICE } from '../device.js';
import { sharedReading } from '../family.js';
import { carryReading } from '../keep.js';
import { overlayItems, readingRecord, readingSnapshot, splitItem } from '../libraries.js';
import { ME, readerKey, readerOf } from '../readers.js';
import { isHidden } from '../removals.js';
import {
  changesBetween, headsOf, isGesture, newRevision, reconcile, sameValue, staleRevisions, valueAt, withChanges, withoutAnswered,
  withoutHollow,
} from '../revision.js';

/**
 * Porté par chaque volume affiché, et recopié par { ...item } : le volume et la lecture stockés dont il vient. C'est par rapport à eux
 * qu'une modification se mesure, même si un autre appareil a changé la fiche entre-temps. Un symbole : ni Firestore, ni une sauvegarde
 * ne le voient. Un volume venu d'ailleurs (sauvegarde) n'en a pas ; il se mesure alors à l'état présent.
 */
const ORIGIN = Symbol('origine');
const markOrigin = (item, volume, lecture) => Object.assign(item, { [ORIGIN]: { volume, lecture } });

export const revisions = new Map(); // chemin du document → ses révisions, telles que lues ou tout juste écrites
export const gestures = new Map(); // chemin du document → [{ from, to, paths }] : ce que cette visite y a écrit, pour « Annuler »
export const deletedHere = new Set(); // chemins effacés ici : à recréer entiers
const FOLLOWING = new Set(['dates', 'maj', 'volume', 'bibliotheque', 'item']); // suivent toute écriture : à eux seuls, pas un changement
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Une lecture réunie de deux appareils peut n'avoir que des parties notées : le statut et les états ont leur valeur vide. */
export const asReading = (record) => ({ ...record, lecture: { statut: null, debut: null, fin: null, ...record.lecture }, etats: record.etats ?? [] });

/** Sépare un document lu de ses révisions, gardées à part : le reste de l'application ne les voit pas. */
export function unpack(path, data) {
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
export function changeOperation(ref, changes, { revision, whole = null } = {}) {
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

const overlays = new WeakMap(); // volume stocké → volume affiché (overlayItems)

export function overlaid(rawItems = state.rawItems, lectures = state.lectures, libraryId = state.libraryId, reader = readerOf(state.readers, libraryId)) {
  const shown = state.retraits.length ? rawItems.filter(({ id }) => !isHidden(state.retraits, libraryId, id)) : rawItems; // S195
  return overlayItems(shown, (item) => lectures.get(readerKey(libraryId, item.id, reader)), state.items, overlays, markOrigin);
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
export function readingOperations(item, reader = readerOf(state.readers, state.libraryId)) {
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
export function itemOperations(item, given = item.dates, reader = undefined) {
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

/** S129 : fiches modifiées sur deux appareils qui ne se voyaient pas. Seulement ce que le serveur a confirmé ; le refaire ne change rien. */
export function reunite(snapshot, options = {}) {
  if (!options.personnel && !canEditLibrary()) return;
  const operations = snapshot.docs.filter((document) => headsOf(revisions.get(document.ref.path)).length > 1)
    .map((document) => { const { revisions: ignored, ...data } = document.data(); return reunion(document.ref, data, options); }).filter(Boolean);
  if (operations.length) commitInBatches(operations);
}

/** Écritures d'une lecture telle quelle, sous la clé d'une personne, copie partagée comprise. */
export function recordOperations(record, reader = record.lecteur ?? ME) {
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

export const plainItem = (document) => { const { revisions: ignored, ...item } = document.data(); return { ...withoutHollow(item), id: document.id }; };
