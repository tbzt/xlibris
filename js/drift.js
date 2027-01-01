// Dériver (S93, docs/proposition-ressenti.md § 3 E) : l'archipel de sa propre collection et la dérive d'un volume à son voisin.
// Fonctions pures, sans hasard caché : les mêmes volumes donnent la même carte ; le seul tirage, « au hasard », est annoncé.
//
// Une île par genre (par style pour un disque dont un style est partagé, S103) ; deux îles se rapprochent quand elles partagent un style ou un
// auteur. Tous les volumes ont la même case : ni taille ni couleur ne disent la valeur ou la popularité.
// Les voisins viennent de ce que l'on possède (ou emprunte encore), chacun avec sa raison, tirée d'un champ ni absent ni déduit.

import { categoryOf, isMusicType } from './catalog.js';
import { layoutGraph } from './culture.js';
import { fieldState, solidStyles } from './evidence.js';
import { isOnShelf } from './finds.js';
import { isBroadMusic } from './genre.js';
import { cleanPlaces, placeIslands, placesOf } from './places.js';
import { nameKey } from './ranges.js';
import { normalize } from './search.js';
import { printed } from './media.js';
import { seriesId } from './series.js';
import { compareItems } from './spine.js';

export const SHORE = 'Sans genre';
export const CELL = 52; // unités de carte : une case, couverture comprise (le zoom de la vue l'agrandit ou la réduit)
const CELL_GAP = 6;
const ISLAND_PADDING = 16;
export const COAST_PAD = ISLAND_PADDING * 0.75; // des cases au rivage
const ISLAND_HEAD = 30; // le nom de l'île, au-dessus du rivage
const MIN_ISLAND = 140;
const MAP_MARGIN = 48;
const NEIGHBOURS = 3;
const WIDE_STYLE = 6; // îles : au-delà, un style partagé relierait tout à tout
const BROAD = 30; // un genre, un éditeur ou une année partagés par plus de volumes ne disent rien de deux d'entre eux (S99 : éditeur et année aussi)

// S158 : gardées d'un appel à l'autre ; « Dériver » les redemandait par milliers à chaque fiche (69 ms sur 90)
const keys = new Map();
export function keyOf(text) {
  const raw = String(text ?? '');
  let key = keys.get(raw);
  if (key === undefined) {
    if (keys.size > 20000) keys.clear();
    key = normalize(raw).replace(/\s+/g, ' ').trim();
    keys.set(raw, key);
  }
  return key;
}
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

/** Styles d'un volume qui se lit (S118) : ils ne donnent pas d'île, seulement des liens ; [] s'ils sont déduits. */
export const printedStyles = (item) => (printed(item.type) ? solidStyles(item).map((style) => String(style).trim()).filter(Boolean) : []);

/** Clés des noms qui relient un volume à d'autres îles ; un nom large (« Rock ») ne relie rien (S120). */
export const bridgeNames = (item) => [...islandNames(item), ...printedStyles(item)].filter((name) => !(isMusicType(item.type) && isBroadMusic(name))).map(keyOf);

/**
 * S100 (revue n° 5, P1) : île d'un volume sans genre ni style. Une BD, un comics, un jeu… n'ont pas de genre dans les notices
 * (la BnF ne le donne pas : la catégorie le dit déjà, js/genre.js) ; ils se rangent dans l'île de leur catégorie, marquée
 * comme telle. Un livre sans genre reste sur le rivage : sa catégorie ne dit rien de plus. → { id, nom } ou null.
 */
export function categoryIsland(item) {
  const { key, plural } = categoryOf(item);
  return key.startsWith('livre') ? null : { id: `§${key}`, nom: plural };
}

/**
 * S102 : îles de gamme. Un volume sans genre ni style, dont la gamme (non déduite) est partagée par au moins deux volumes
 * dans ce cas, va dans l'île de sa gamme plutôt que dans celle de sa catégorie : 122 jeux de rôle en un seul bloc ne disaient
 * rien. Même clé que l'écran Gamme (« L'Appel de Cthulhu » = « Appel de Cthulhu ») ; nom : l'orthographe la plus fréquente.
 * → Map id du volume → { id, nom }.
 */
function rangeIslands(items) {
  const byKey = new Map(); // clé → { ids, spellings: Map orthographe → n }
  for (const item of items) {
    // S118 : un jeu de rôle reste dans l'île de sa gamme, même avec un genre.
    if ((item.type !== 'jdr' && islandNames(item).length) || !shown(item, 'gamme')) continue;
    const name = String(item.meta.gamme).trim();
    const key = nameKey(name);
    if (!key) continue;
    const entry = byKey.get(key) ?? { ids: [], spellings: new Map() };
    entry.ids.push(item.id);
    entry.spellings.set(name, (entry.spellings.get(name) ?? 0) + 1);
    byKey.set(key, entry);
  }
  const found = new Map();
  for (const [key, { ids, spellings }] of byKey) {
    if (ids.length < 2) continue;
    const [nom] = [...spellings].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))[0];
    for (const id of ids) found.set(id, { id: `¤${key}`, nom });
  }
  return found;
}

/**
 * S103 : île d'un disque. Le premier de ses styles qu'un autre disque porte aussi ; aucun partagé, son genre (« Rock ») :
 * une île par style rare laissait la moitié des îles à un seul disque. → { nom, parGenre } ou null (pas un disque à styles).
 */
function discHome(item, styleCounts) {
  const names = islandNames(item);
  if (!isMusicType(item.type) || !names.length || !(item.meta?.styles ?? []).length) return null;
  const genre = String(item.meta?.genre ?? '').trim();
  // S120 : « Pop » ou « Rock » parmi les styles ne fait pas une maison, sauf s'il est aussi le genre.
  const shared = names.find((name) => styleCounts.get(keyOf(name)) >= 2 && (!isBroadMusic(name) || !genre || keyOf(name) === keyOf(genre)));
  if (shared) return { nom: shared, parGenre: false };
  return genre ? { nom: genre, parGenre: true } : { nom: null, parGenre: false };
}

/**
 * Îles : [{ id, nom, categorie, gamme, parGenre, parStyle, items }], un volume dans l'île de son premier nom (style ou genre), les autres noms
 * faisant pont (un disque : son premier style partagé, sinon son genre, compté dans parGenre ou parStyle — S103) ; sans nom, dans l'île de sa gamme (gamme: true, S102), sinon de sa catégorie (categorie: true), sinon sur le
 * rivage « Sans genre » (id '') ; la plus
 * peuplée d'abord, le rivage à la fin. Liens : [{ a, b, poids }] — styles ou auteurs partagés.
 */
export function islandsOf(items) {
  const islands = new Map();
  const home = new Map(); // id du volume → id de son île
  const ranges = rangeIslands(items);
  const styleCounts = new Map(); // S103 : disques par style
  for (const item of items) {
    if (!isMusicType(item.type)) continue;
    for (const style of new Set((item.meta?.styles ?? []).map(keyOf).filter(Boolean))) styleCounts.set(style, (styleCounts.get(style) ?? 0) + 1);
  }
  const homes = new Map(items.map((item) => [item.id, discHome(item, styleCounts)]));
  for (const item of items) {
    const disc = homes.get(item.id);
    const range = ranges.get(item.id);
    const first = disc ? disc.nom : range ? null : islandNames(item)[0];
    const fallback = first || range ? null : categoryIsland(item);
    const id = first ? keyOf(first) : range?.id ?? fallback?.id ?? '';
    if (!islands.has(id)) islands.set(id, { id, nom: first || range?.nom || fallback?.nom || SHORE, categorie: Boolean(fallback), gamme: Boolean(range), parGenre: 0, parStyle: 0, items: [] });
    islands.get(id).items.push(item);
    if (disc?.parGenre) islands.get(id).parGenre += 1;
    else if (disc?.nom) islands.get(id).parStyle += 1;
    home.set(item.id, id);
  }
  const bonds = new Map(); // « a\0b » → { styles: n (disques), volumes: n (lus : style ou genre de l'autre île), communs: Set de styles, auteurs: Map clé → { nom, volumes } }
  const bondOf = (a, b) => {
    if (!a || !b || a === b || !islands.has(a) || !islands.has(b)) return null;
    const key = a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
    if (!bonds.has(key)) bonds.set(key, { styles: 0, volumes: 0, communs: new Map(), auteurs: new Map() });
    return bonds.get(key);
  };
  for (const item of items) {
    const own = home.get(item.id);
    for (const other of new Set(bridgeNames(item).filter((name) => name !== own))) { // les styles qui ne sont pas sa maison ; un nom large ne relie rien (S120)
      const bond = bondOf(home.get(item.id), other);
      if (bond) bond[isMusicType(item.type) ? 'styles' : 'volumes'] += 1;
    }
  }
  // S118 : deux îles dont des volumes portent le même style (deux gammes lovecraftiennes). Un style répandu ne relie plus rien.
  const byStyle = new Map(); // clé → { nom, homes: Set île }
  for (const item of items) {
    for (const style of printedStyles(item)) {
      const key = keyOf(style);
      if (!byStyle.has(key)) byStyle.set(key, { nom: style, homes: new Set() });
      byStyle.get(key).homes.add(home.get(item.id));
    }
  }
  for (const [key, { nom, homes: carriers }] of byStyle) {
    const list = [...carriers].sort();
    if (list.length > WIDE_STYLE) continue;
    for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) bondOf(list[i], list[j])?.communs.set(key, nom);
  }
  const byAuthor = new Map(); // clé → { nom, homes: Map île → volumes }
  for (const item of items) {
    for (const author of new Set(item.meta?.auteurs ?? [])) {
      const key = keyOf(author);
      if (!key) continue;
      if (!byAuthor.has(key)) byAuthor.set(key, { nom: String(author).trim(), homes: new Map() });
      const { homes } = byAuthor.get(key);
      homes.set(home.get(item.id), (homes.get(home.get(item.id)) ?? 0) + 1);
    }
  }
  for (const [key, { nom, homes }] of byAuthor) {
    const list = [...homes.keys()].sort();
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) bondOf(list[i], list[j])?.auteurs.set(key, { nom, volumes: homes.get(list[i]) + homes.get(list[j]) });
    }
  }
  const ordered = [...islands.values()]
    .map((island) => ({ ...island, items: island.items.sort(compareItems) }))
    .sort((a, b) => (a.id === '') - (b.id === '') || b.items.length - a.items.length || a.nom.localeCompare(b.nom, 'fr'));
  const links = [...bonds].map(([key, { styles, volumes, communs, auteurs }]) => {
    const [a, b] = key.split('\u0000');
    const authors = [...auteurs.values()].sort((x, y) => y.volumes - x.volumes || x.nom.localeCompare(y.nom, 'fr'));
    return { a, b, poids: styles + volumes + communs.size + authors.length, styles, volumes, communs: [...communs.values()], auteurs: authors };
  }).sort((x, y) => y.poids - x.poids || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  return { islands: ordered, links };
}

/** S100 : carte où presque toutes les îles se touchent ; ses traits n'apparaissent qu'autour de l'île choisie. */
export const isDense = ({ links, islands }) => links.length > 20 && links.length > 2 * islands.length;

/** Pourquoi deux îles sont reliées, en une phrase courte : « Jean Ray (4 volumes), Thomas Owen (2 volumes) » ou « 3 disques portent les deux styles ». */
export function linkReason({ styles, volumes = 0, communs = [], auteurs }) {
  const parts = [];
  if (auteurs.length) {
    const named = auteurs.slice(0, 2).map(({ nom, volumes }) => `${nom} (${volumes} volumes)`);
    parts.push(named.join(', ') + (auteurs.length > 2 ? ` et ${auteurs.length - 2} autre${auteurs.length > 3 ? 's' : ''}` : ''));
  }
  if (styles) parts.push(`${styles} ${styles > 1 ? 'disques portent' : 'disque porte'} les deux styles`);
  if (volumes) parts.push(`${volumes} ${volumes > 1 ? 'volumes tiennent' : 'volume tient'} des deux`); // S118
  if (communs.length) parts.push(`${communs.length > 1 ? 'styles communs' : 'style commun'} : ${communs.slice(0, 2).join(', ')}`);
  return parts.join(' ; ');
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

/**
 * Cases d'une île, en rond : un quadrillage décalé d'une demi-case une ligne sur deux (comme des alvéoles), dont on garde
 * les n points les plus proches du centre ; puis l'ordre suit le tour de l'île, depuis le haut, dans le sens des aiguilles
 * d'une montre. Les volumes, déjà triés (auteur, série), y forment des quartiers : chaque auteur ou série a sa part.
 */
export function discCells(count) {
  const step = CELL + CELL_GAP;
  const reach = Math.ceil(Math.sqrt(count)) + 2;
  const points = [];
  for (let row = -reach; row <= reach; row += 1) {
    for (let column = -reach; column <= reach; column += 1) {
      const x = (column + (Math.abs(row) % 2) / 2) * step;
      const y = row * step * 0.92;
      points.push({ x, y, distance: Math.hypot(x, y) });
    }
  }
  const angle = ({ x, y }) => ((Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI));
  return points.sort((a, b) => a.distance - b.distance || angle(a) - angle(b)).slice(0, count)
    .sort((a, b) => (b.distance < step * 0.5) - (a.distance < step * 0.5) || angle(a) - angle(b) || a.distance - b.distance)
    .map(({ x, y }) => ({ x, y }));
}

/** Enveloppe convexe des cases, élargie de pad : [[x, y]] dans l'ordre du tour (S201 : partagée avec js/tide-map.js). */
export function hullOf(cells, pad) {
  const corners = cells.flatMap(({ x, y }) => [[x - pad, y - pad], [x + CELL + pad, y - pad], [x + CELL + pad, y + CELL + pad], [x - pad, y + CELL + pad]]);
  corners.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const hull = [];
    for (const point of list) {
      while (hull.length >= 2 && cross(hull[hull.length - 2], hull[hull.length - 1], point) <= 0) hull.pop();
      hull.push(point);
    }
    hull.pop();
    return hull;
  };
  return [...half(corners), ...half([...corners].reverse())];
}

/** Contour souple autour des cases : enveloppe convexe, élargie, aux coins arrondis (chemin SVG, repère de l'île). */
function shoreline(cells, pad) {
  const corners2 = hullOf(cells, pad);
  // Les longs côtés sont recoupés : l'arrondi ne mord alors que sur les angles, jamais sur une case.
  const hull = corners2.flatMap((point, index) => {
    const next = corners2[(index + 1) % corners2.length];
    const pieces = Math.max(1, Math.ceil(Math.hypot(next[0] - point[0], next[1] - point[1]) / 24));
    return Array.from({ length: pieces }, (_, k) => [point[0] + ((next[0] - point[0]) * k) / pieces, point[1] + ((next[1] - point[1]) * k) / pieces]);
  });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const round = (value) => Math.round(value * 10) / 10;
  const start = mid(hull[hull.length - 1], hull[0]);
  let path = `M${round(start[0])} ${round(start[1])}`;
  hull.forEach((point, index) => {
    const end = mid(point, hull[(index + 1) % hull.length]);
    path += ` Q${round(point[0])} ${round(point[1])} ${round(end[0])} ${round(end[1])}`;
  });
  return `${path} Z`;
}

/** Forme d'une île de count volumes : { cells: [{ x, y }], width, height, contour }, dans le repère de l'île. */
export function islandShape(count) {
  const raw = discCells(count);
  const [left, top] = [Math.min(...raw.map(({ x }) => x)), Math.min(...raw.map(({ y }) => y))];
  const natural = Math.max(...raw.map(({ x }) => x)) - left + CELL + 2 * ISLAND_PADDING;
  const width = Math.max(natural, MIN_ISLAND); // le nom a sa place, même au-dessus d'un seul volume
  const shift = (width - natural) / 2;
  const cells = raw.map(({ x, y }) => ({ x: Math.round(x - left + ISLAND_PADDING + shift), y: Math.round(y - top + ISLAND_PADDING + ISLAND_HEAD) }));
  const height = Math.max(...cells.map(({ y }) => y)) + CELL + ISLAND_PADDING;
  return { cells, width, height, contour: shoreline(cells, COAST_PAD) };
}

/** Toutes les places calculées par la force des liens : { boxes, largeur, hauteur }, sans marge. */
function computePlaces(islands, links, shapes, minWidth) {
  const area = [...shapes.values()].reduce((sum, { width, height }) => sum + (width + ISLAND_GAP) * (height + ISLAND_GAP), 0);
  const width = Math.max(minWidth, Math.round(Math.sqrt(area * 1.6)), Math.max(...[...shapes.values()].map((shape) => shape.width)));
  const { places } = layoutGraph({ nodes: islands.map(({ id }) => ({ id })), links }, shapes, { width, height: Math.max(CELL * 3, area / width), gap: ISLAND_GAP });
  const boxes = [...settle(islands.map(({ id }) => {
    const shape = shapes.get(id);
    const { x, y } = places.get(id);
    return { id, width: shape.width, height: shape.height, x: Math.round(Math.min(width - shape.width, Math.max(0, x - shape.width / 2))), y: Math.round(y - shape.height / 2) };
  })).values()];
  return { boxes, largeur: width, hauteur: Math.max(0, ...boxes.map(({ y, height }) => y + height)) };
}

/**
 * Carte : { width, height, cell, islands: [{ id, nom, categorie, gamme, x, y, width, height, contour, cells: [{ item, x, y }] }], links } en unités
 * de carte, origine en haut à gauche. La carte est plus grande que l'écran : on s'y promène (js/ui/archipelago-view.js).
 * minWidth : la largeur du cadre, en dessous de laquelle une carte calculée ne descend pas.
 * places (S111) : les places connues (js/places.js) ; sans elles, tout est calculé. La carte dit alors aussi arrangement :
 * { entry : les places à enregistrer, changed, recomputed : refaite malgré des places connues, because : [id] des îles
 * intermédiaires, moved : Map id → [x, y], ancien centre des îles déplacées }.
 */
export function archipelago(items, { minWidth = 360, places = null } = {}) {
  const { islands, links } = islandsOf(items);
  if (!islands.length) return { width: minWidth, height: 0, islands: [], links: [], cell: CELL, arrangement: { entry: null, changed: false, recomputed: false, because: [], moved: new Map() } };
  const shapes = new Map(islands.map(({ id, items: members }) => [id, islandShape(members.length)]));
  const known = cleanPlaces(places);
  const kept = placeIslands({ boxes: islands.map(({ id }) => ({ id, width: shapes.get(id).width, height: shapes.get(id).height })), links, known, gap: ISLAND_GAP });
  const keeps = Boolean(kept?.boxes);
  const { boxes, largeur, hauteur } = keeps
    ? { boxes: kept.boxes, largeur: Math.max(known.largeur, ...kept.boxes.map(({ x, width }) => x + width)), hauteur: Math.max(known.hauteur, ...kept.boxes.map(({ y, height }) => y + height)) }
    : computePlaces(islands, links, shapes, minWidth);
  // Une marge autour : en plan général, les noms débordent de leur île ; une île poussée au-delà du bord décale toute la carte.
  const [left, top] = [MAP_MARGIN - Math.min(0, ...boxes.map(({ x }) => x)), MAP_MARGIN - Math.min(0, ...boxes.map(({ y }) => y))];
  const corners = new Map(boxes.map((box) => [box.id, { ...box, x: box.x + left, y: box.y + top }]));
  const moved = new Map();
  for (const { id, x, y } of known?.iles ?? []) {
    const box = corners.get(id);
    if (box && Math.hypot(x + left - box.x - box.width / 2, y + top - box.y - box.height / 2) > 1) moved.set(id, [x + left, y + top]);
  }
  return {
    width: largeur + left + MAP_MARGIN,
    height: hauteur + top + MAP_MARGIN,
    cell: CELL,
    links,
    arrangement: {
      entry: placesOf(boxes, { largeur, hauteur }, keeps ? known : null),
      changed: keeps ? kept.changed : true,
      recomputed: Boolean(kept?.recompute),
      because: kept?.because ?? [],
      moved,
    },
    islands: islands.map(({ id, nom, categorie, gamme, parGenre, items: members }) => {
      const { cells, width: wide, height: tall, contour } = shapes.get(id);
      const { x, y } = corners.get(id);
      return { id, nom, categorie, gamme, parGenre, x, y, width: wide, height: tall, contour, cells: members.map((item, rank) => ({ item, ...cells[rank] })) };
    }),
  };
}

// ——— La dérive : d'un volume à ses voisins ———

const people = (item) => (shown(item, 'auteurs') ? item.meta.auteurs.map((name) => [keyOf(name), name.trim()]).filter(([key]) => key) : []);

/** Raisons de passer de item à other, la plus forte d'abord : [{ kind, texte }]. counts : volumes par nom d'île, par éditeur, par année. */
function reasons(item, other, counts) {
  const found = [];
  const music = isMusicType(item.type);
  const theirs = new Map(people(other));
  const shared = people(item).find(([key]) => theirs.has(key));
  if (shared) found.push({ kind: 'auteur', texte: `Même ${music ? 'artiste' : 'auteur'} : ${shared[1]}` });
  if (shown(item, 'editeur') && shown(other, 'editeur') && keyOf(item.meta.editeur) === keyOf(other.meta.editeur) && (counts.editeurs.get(keyOf(item.meta.editeur)) ?? 0) <= BROAD) {
    found.push({ kind: 'editeur', texte: `Même ${music ? 'label' : 'éditeur'} : ${item.meta.editeur.trim()}` });
  }
  const styles = isMusicType(other.type) === music ? solidStyles(item).filter((style) => solidStyles(other).some((theirsStyle) => keyOf(theirsStyle) === keyOf(style))) : [];
  const style = styles.find((name) => !(music && isBroadMusic(name)) && (counts.names.get(keyOf(name)) ?? 0) <= BROAD);
  if (style) found.push({ kind: 'style', texte: `Même style : ${style.trim()}` });
  else if (shown(item, 'genre') && shown(other, 'genre') && keyOf(item.meta.genre) === keyOf(other.meta.genre) && (counts.names.get(keyOf(item.meta.genre)) ?? 0) <= BROAD) {
    found.push({ kind: 'genre', texte: `Même genre : ${item.meta.genre.trim()}` });
  }
  if (shown(item, 'annee') && shown(other, 'annee') && Number(item.meta.annee) === Number(other.meta.annee) && isMusicType(other.type) === music
    && (counts.annees.get(yearKey(item)) ?? 0) <= BROAD) {
    found.push({ kind: 'annee', texte: `Même année d'édition : ${item.meta.annee}` }); // S99 : celle de la fiche, pas de l'œuvre
  }
  return found.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
}

const KIND_ORDER = ['auteur', 'style', 'editeur', 'genre', 'annee']; // S118 : un style partagé en dit plus que l'éditeur
const yearKey = (item) => `${isMusicType(item.type) ? 'm' : 'l'}${Number(item.meta.annee)}`;

/**
 * Voisins de item parmi les volumes sur l'étagère, hors de sa propre série (elle a déjà sa bande) : trois au plus, un par
 * raison autant que possible ; puis un « au hasard », annoncé. pick(n) → rang tiré dans [0, n) (injecté : testable).
 * → { voisins: [{ item, raison }], hasard: item | null }
 */
export function driftFrom(item, items, pick = () => 0) {
  const series = seriesId(item);
  const shelf = items.filter((other) => other.id !== item.id && isOnShelf(other) && (!series || seriesId(other) !== series));
  const counts = { names: new Map(), editeurs: new Map(), annees: new Map() };
  const add = (map, key) => key && map.set(key, (map.get(key) ?? 0) + 1);
  for (const other of items.filter(isOnShelf)) {
    for (const name of new Set([...islandNames(other), ...printedStyles(other), other.meta?.genre].filter(Boolean).map(keyOf))) add(counts.names, name);
    if (shown(other, 'editeur')) add(counts.editeurs, keyOf(other.meta.editeur));
    if (shown(other, 'annee')) add(counts.annees, yearKey(other));
  }
  const candidates = shelf.map((other) => ({ item: other, found: reasons(item, other, counts) }))
    .filter(({ found }) => found.length)
    .sort((a, b) => KIND_ORDER.indexOf(a.found[0].kind) - KIND_ORDER.indexOf(b.found[0].kind) || b.found.length - a.found.length || compareItems(a.item, b.item));
  const voisins = [];
  const usedKinds = new Set();
  // D'abord une raison différente chacun, puis ce qui reste ; S99 (revue n° 5, P6) : l'année seulement en dernier recours.
  for (const pass of ['distinct', 'any', 'year']) {
    for (const { item: other, found } of candidates) {
      if (voisins.length >= NEIGHBOURS) break;
      if (voisins.some((voisin) => voisin.item.id === other.id)) continue;
      const allowed = found.filter(({ kind }) => pass === 'year' || kind !== 'annee');
      const reason = pass === 'distinct' ? allowed.find(({ kind }) => !usedKinds.has(kind)) : allowed[0];
      if (!reason) continue;
      usedKinds.add(reason.kind);
      voisins.push({ item: other, raison: reason.texte, sorte: reason.kind }); // sorte : S101, pour le relevé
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
