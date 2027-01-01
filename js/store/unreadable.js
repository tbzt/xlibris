// Fiches qu'aucun écran ne saurait montrer (S193, js/readable.js) : mises de côté à l'arrivée, ni effacées ni réécrites.

import { state } from './core.js';
import { flawOf } from '../readable.js';

const aside = new Map(); // bibliothèque → [{ item, raison }]

/** Rend les fiches lisibles de cette bibliothèque et garde les autres à part. */
export function readableOf(libraryId, items) {
  const flaws = items.map((item) => ({ item, raison: flawOf(item) })).filter(({ raison }) => raison);
  aside.set(libraryId, flaws);
  if (!flaws.length) return items;
  const left = new Set(flaws.map(({ item }) => item));
  return items.filter((item) => !left.has(item));
}

/** Fiches mises de côté dans une bibliothèque déjà lue : [{ item, raison }]. */
export const getUnreadable = (libraryId = state.libraryId) => aside.get(libraryId) ?? [];
