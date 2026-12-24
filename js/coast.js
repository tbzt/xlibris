// La côte qui avance (S111, second temps) : ce qui a changé sur la carte depuis la dernière visite sur cet appareil. La
// mémoire (îles et leurs volumes) reste dans localStorage : elle dit ce que cet écran a déjà montré, rien de plus.

import { countOf } from './words.js';

const PREFIX = 'bibliotheque.archipel.';
const NAMED = 3; // îles nommées dans la phrase ; les autres sont comptées

/** Ce que la carte montre : { [id d'île]: [id de volume] }. */
export const visitOf = (map) => Object.fromEntries(map.islands.map(({ id, cells }) => [id, cells.map(({ item }) => item.id)]));

/** { grown: [{ id, nom, before, added: [id] }], fresh: [{ id, nom }] } ; tout vide sans visite connue. */
export function changesSince(visit, map) {
  if (!visit || !Object.keys(visit).length) return { grown: [], fresh: [] };
  const grown = [];
  const fresh = [];
  for (const { id, nom, cells } of map.islands) {
    if (!Object.hasOwn(visit, id)) fresh.push({ id, nom });
    else if (cells.length > visit[id].length) {
      const seen = new Set(visit[id]);
      grown.push({ id, nom, before: visit[id].length, added: cells.map(({ item }) => item.id).filter((item) => !seen.has(item)) });
    }
  }
  return { grown, fresh };
}

const listed = (parts, separator) => parts.slice(0, NAMED).join(separator) + (parts.length > NAMED ? ` et ${countOf(parts.length - NAMED, 'autre île', 'autres îles')}` : '');

/** La phrase, '' si rien n'a changé. returning : premier dessin de la visite ; recomputed : la carte a été refaite. */
export function changesText({ grown, fresh }, sizes, { returning = true, recomputed = false } = {}) {
  const parts = [];
  if (grown.length) {
    const words = grown.map(({ id, nom, before }) => `${nom}, ${countOf(sizes.get(id) - before, 'volume')} de plus`);
    parts.push(`${returning ? 'Depuis votre dernière visite' : 'À l\'instant'} : ${listed(words, ' ; ')}.`);
  }
  if (fresh.length) parts.push(`${fresh.length > 1 ? 'Nouvelles îles' : 'Nouvelle île'} : ${listed(fresh.map(({ nom }) => nom), ', ')}.`);
  if (recomputed) parts.push('La carte s\'est réorganisée.');
  return parts.join(' ');
}

export function readVisit(library) {
  try {
    const visit = JSON.parse(localStorage.getItem(PREFIX + library));
    if (visit === null || typeof visit !== 'object' || Array.isArray(visit)) return null;
    return Object.fromEntries(Object.entries(visit).filter(([, ids]) => Array.isArray(ids)));
  } catch {
    return null;
  }
}

export function keepVisit(library, map) {
  try {
    localStorage.setItem(PREFIX + library, JSON.stringify(visitOf(map)));
  } catch { /* stockage plein ou refusé : la côte n'avancera pas, rien d'autre ne manque */ }
}
