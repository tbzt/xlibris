// Dériver (S93, docs/proposition-ressenti.md § 3 E) : l'archipel de sa propre collection et la dérive d'un volume à son voisin.
// Fonctions pures, sans hasard caché : les mêmes volumes donnent la même carte ; le seul tirage, « au hasard », est annoncé.
//
// Une île par genre (par style pour un disque qui en porte) ; deux îles se rapprochent quand elles partagent un style ou un
// auteur. Tous les volumes ont la même case : ni taille ni couleur ne disent la valeur ou la popularité.
// Les voisins viennent de ce que l'on possède (ou emprunte encore), chacun avec sa raison, tirée d'un champ ni absent ni déduit.

import { isMusicType } from './catalog.js';
import { layoutGraph } from './culture.js';
import { fieldState } from './evidence.js';
import { isOnShelf } from './finds.js';
import { normalize } from './search.js';
import { seriesId } from './series.js';
import { compareItems } from './spine.js';

export const SHORE = 'Sans genre';
export const CELL_SIZES = { petite: 36, moyenne: 52, grande: 76 }; // px : une case, couverture comprise
const CELL_GAP = 4;
const ISLAND_PADDING = 10;
const ISLAND_HEAD = 26; // px : le nom de l'île
const NEIGHBOURS = 3;
const BROAD = 30; // un genre partagé par plus de volumes ne dit rien de deux d'entre eux

const keyOf = (text) => normalize(String(text ?? '')).replace(/\s+/g, ' ').trim();
const shown = (item, field) => {
  const value = item.meta?.[field];
  const filled = Array.isArray(value) ? value.some((entry) => String(entry ?? '').trim()) : value != null && String(value).trim() !== '';
  return filled && fieldState(item, field) !== 'deduit';
};

/** Noms d'îles d'un volume : ses styles (disque), sinon son genre ; [] s'il n'en a pas. */
export function islandNames(item) {
  const styles = (item.meta?.styles ?? []).map((style) => String(style ?? '').trim()).filter(Boolean);
  if (isMusicType(item.type) && styles.length) return styles;
  const genre = String(item.meta?.genre ?? '').trim();
  return genre ? [genre] : [];
}

/**
 * Îles : [{ id, nom, items }], un volume dans l'île de son premier nom (style ou genre), les autres noms faisant pont ; la
 * plus peuplée d'abord, le rivage « Sans genre » à la fin. Liens : [{ a, b, poids }] — styles ou auteurs partagés.
 */
export function islandsOf(items) {
  const islands = new Map();
  const home = new Map(); // id du volume → id de son île
  for (const item of items) {
    const [first] = islandNames(item);
    const id = first ? keyOf(first) : '';
    if (!islands.has(id)) islands.set(id, { id, nom: first || SHORE, items: [] });
    islands.get(id).items.push(item);
    home.set(item.id, id);
  }
  const weights = new Map();
  const bond = (a, b) => {
    if (!a || !b || a === b || !islands.has(a) || !islands.has(b)) return;
    const key = a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
    weights.set(key, (weights.get(key) ?? 0) + 1);
  };
  for (const item of items) for (const other of islandNames(item).slice(1)) bond(home.get(item.id), keyOf(other));
  const byAuthor = new Map();
  for (const item of items) {
    for (const author of item.meta?.auteurs ?? []) {
      const key = keyOf(author);
      if (!key) continue;
      if (!byAuthor.has(key)) byAuthor.set(key, new Set());
      byAuthor.get(key).add(home.get(item.id));
    }
  }
  for (const homes of byAuthor.values()) {
    const list = [...homes].sort();
    for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) bond(list[i], list[j]);
  }
  const ordered = [...islands.values()]
    .map((island) => ({ ...island, items: island.items.sort(compareItems) }))
    .sort((a, b) => (a.id === '') - (b.id === '') || b.items.length - a.items.length || a.nom.localeCompare(b.nom, 'fr'));
  const links = [...weights].map(([key, poids]) => {
    const [a, b] = key.split('\u0000');
    return { a, b, poids };
  }).sort((x, y) => y.poids - x.poids || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  return { islands: ordered, links };
}

const ISLAND_GAP = 24;

/**
 * Dernier passage : la force laisse parfois deux îles se toucher sur un cadre étroit. De haut en bas, chaque île descend
 * sous celles qu'elle recouvre ; rien ne bouge de côté, et l'ordre reste le même pour les mêmes volumes.
 */
function settle(boxes) {
  const placed = [];
  const order = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x || (a.id < b.id ? -1 : 1));
  for (const box of order) {
    let moved = true;
    while (moved) {
      moved = false;
      for (const other of placed) {
        const apartX = box.x + box.width + ISLAND_GAP <= other.x || other.x + other.width + ISLAND_GAP <= box.x;
        const apartY = box.y + box.height + ISLAND_GAP <= other.y || other.y + other.height + ISLAND_GAP <= box.y;
        if (!apartX && !apartY) {
          box.y = other.y + other.height + ISLAND_GAP;
          moved = true;
        }
      }
    }
    placed.push(box);
  }
  const top = Math.min(...placed.map(({ y }) => y));
  return new Map(placed.map((box) => [box.id, { ...box, y: box.y - top }]));
}

/** Colonnes d'une île : un carré autant que possible, jamais plus large que le cadre. */
function columnsFor(count, cell, width) {
  const most = Math.max(1, Math.floor((width - 2 * ISLAND_PADDING + CELL_GAP) / (cell + CELL_GAP)));
  return Math.max(1, Math.min(most, Math.ceil(Math.sqrt(count))));
}

/**
 * Carte : { width, height, islands: [{ id, nom, x, y, width, height, cells: [{ item, x, y }] }], links } en px, origine en haut à
 * gauche. Le placement des îles vient de layoutGraph (js/culture.js) : aucune n'en recouvre une autre.
 */
export function archipelago(items, { width, size = 'moyenne' }) {
  const cell = CELL_SIZES[size] ?? CELL_SIZES.moyenne;
  const { islands, links } = islandsOf(items);
  if (!islands.length) return { width, height: 0, islands: [], links: [], cell };
  const boxes = new Map(islands.map(({ id, items: members }) => {
    const columns = columnsFor(members.length, cell, width);
    const rows = Math.ceil(members.length / columns);
    return [id, {
      width: Math.min(width, columns * (cell + CELL_GAP) - CELL_GAP + 2 * ISLAND_PADDING),
      height: rows * (cell + CELL_GAP) - CELL_GAP + 2 * ISLAND_PADDING + ISLAND_HEAD,
      columns,
    }];
  }));
  const area = [...boxes.values()].reduce((sum, box) => sum + (box.width + 24) * (box.height + 24), 0);
  const { places } = layoutGraph({ nodes: islands.map(({ id }) => ({ id })), links }, boxes, { width, height: Math.max(cell * 3, area / width), gap: ISLAND_GAP });
  const corners = settle(islands.map(({ id }) => {
    const box = boxes.get(id);
    const { x, y } = places.get(id);
    return { id, width: box.width, height: box.height, x: Math.round(Math.min(width - box.width, Math.max(0, x - box.width / 2))), y: Math.round(y - box.height / 2) };
  }));
  return {
    width,
    height: Math.max(0, ...[...corners.values()].map(({ y, height: tall }) => y + tall)),
    cell,
    links,
    islands: islands.map(({ id, nom, items: members }) => {
      const box = boxes.get(id);
      const { x, y } = corners.get(id);
      return {
        id, nom, width: box.width, height: box.height, x, y,
        cells: members.map((item, rank) => ({
          item,
          x: ISLAND_PADDING + (rank % box.columns) * (cell + CELL_GAP),
          y: ISLAND_HEAD + ISLAND_PADDING + Math.floor(rank / box.columns) * (cell + CELL_GAP),
        })),
      };
    }),
  };
}

// ——— La dérive : d'un volume à ses voisins ———

const people = (item) => (shown(item, 'auteurs') ? item.meta.auteurs.map((name) => [keyOf(name), name.trim()]).filter(([key]) => key) : []);

/** Raisons de passer de item à other, la plus forte d'abord : [{ kind, texte }]. counts : volumes par nom d'île. */
function reasons(item, other, counts) {
  const found = [];
  const music = isMusicType(item.type);
  const theirs = new Map(people(other));
  const shared = people(item).find(([key]) => theirs.has(key));
  if (shared) found.push({ kind: 'auteur', texte: `Même ${music ? 'artiste' : 'auteur'} : ${shared[1]}` });
  if (shown(item, 'editeur') && shown(other, 'editeur') && keyOf(item.meta.editeur) === keyOf(other.meta.editeur)) {
    found.push({ kind: 'editeur', texte: `Même ${music ? 'label' : 'éditeur'} : ${item.meta.editeur.trim()}` });
  }
  const styles = music && shown(item, 'styles') && shown(other, 'styles') ? item.meta.styles.filter((style) => other.meta.styles.some((theirsStyle) => keyOf(theirsStyle) === keyOf(style))) : [];
  const style = styles.find((name) => (counts.get(keyOf(name)) ?? 0) <= BROAD);
  if (style) found.push({ kind: 'style', texte: `Même style : ${style.trim()}` });
  else if (shown(item, 'genre') && shown(other, 'genre') && keyOf(item.meta.genre) === keyOf(other.meta.genre) && (counts.get(keyOf(item.meta.genre)) ?? 0) <= BROAD) {
    found.push({ kind: 'genre', texte: `Même genre : ${item.meta.genre.trim()}` });
  }
  if (shown(item, 'annee') && shown(other, 'annee') && Number(item.meta.annee) === Number(other.meta.annee) && isMusicType(other.type) === music) {
    found.push({ kind: 'annee', texte: `Même année : ${item.meta.annee}` });
  }
  return found;
}

const KIND_ORDER = ['auteur', 'editeur', 'style', 'genre', 'annee'];

/**
 * Voisins de item parmi les volumes sur l'étagère, hors de sa propre série (elle a déjà sa bande) : trois au plus, un par
 * raison autant que possible ; puis un « au hasard », annoncé. pick(n) → rang tiré dans [0, n) (injecté : testable).
 * → { voisins: [{ item, raison }], hasard: item | null }
 */
export function driftFrom(item, items, pick = () => 0) {
  const series = seriesId(item);
  const shelf = items.filter((other) => other.id !== item.id && isOnShelf(other) && (!series || seriesId(other) !== series));
  const counts = new Map();
  for (const other of items.filter(isOnShelf)) {
    for (const name of new Set([...islandNames(other), other.meta?.genre].filter(Boolean).map(keyOf))) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const candidates = shelf.map((other) => ({ item: other, found: reasons(item, other, counts) }))
    .filter(({ found }) => found.length)
    .sort((a, b) => KIND_ORDER.indexOf(a.found[0].kind) - KIND_ORDER.indexOf(b.found[0].kind) || b.found.length - a.found.length || compareItems(a.item, b.item));
  const voisins = [];
  const usedKinds = new Set();
  for (const pass of [true, false]) { // d'abord une raison différente chacun, puis ce qui reste
    for (const { item: other, found } of candidates) {
      if (voisins.length >= NEIGHBOURS) break;
      if (voisins.some((voisin) => voisin.item.id === other.id)) continue;
      const reason = pass ? found.find(({ kind }) => !usedKinds.has(kind)) : found[0];
      if (!reason) continue;
      usedKinds.add(reason.kind);
      voisins.push({ item: other, raison: reason.texte });
    }
  }
  const rest = shelf.filter((other) => !voisins.some((voisin) => voisin.item.id === other.id)).sort(compareItems);
  return { voisins, hasard: rest.length ? rest[Math.min(rest.length - 1, Math.max(0, pick(rest.length)))] : null };
}

/** Rang « au hasard » du jour : le même toute la journée pour un même volume, un autre demain. */
export function dailyPick(id, day) {
  let value = 0x811c9dc5;
  for (const char of `${id}|${day}`) value = Math.imul(value ^ char.codePointAt(0), 0x01000193) >>> 0;
  return (n) => value % n;
}
