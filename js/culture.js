// Carte culturelle (S67) : auteurs, séries ou gammes, univers et éditeurs reliés par les volumes qu'ils ont en commun. Fonctions
// pures, sans hasard : les mêmes volumes donnent la même carte.
//
// Un lien ne dit qu'une chose : « ces deux noms sont sur les mêmes volumes ». Rien n'est supposé (ni influence, ni parenté).

import { RAYON_LABELS, activityOfType, rayonOf } from './catalog.js';
import { nameKey } from './ranges.js';
import { timesRead } from './reading.js';

export const NODE_TYPES = { auteur: 'Auteurice ou artiste', ensemble: 'Série ou gamme', univers: 'Univers', editeur: 'Éditeur ou label' };
const AUTHORS_PER_VOLUME = 3; // un collectif relierait tout le monde à tout le monde
const NOBODY = new Set(['collectif', 'anonyme', 'divers', 'various', 'various artists', 'staff', 'inconnu']);

/** Noms portés par un volume, et les liens entre eux : la série au centre quand il y en a une, sinon l'auteur. */
function namesOf({ meta = {}, univers }, sans) {
  const name = (type, nom) => (!sans.includes(type) && nom?.trim() && nameKey(nom) && !NOBODY.has(nameKey(nom)) ? { id: `${type}|${nameKey(nom)}`, type, nom: nom.trim() } : null);
  const auteurs = (meta.auteurs ?? []).slice(0, AUTHORS_PER_VOLUME).map((nom) => name('auteur', nom)).filter(Boolean);
  const ensemble = name('ensemble', meta.gamme ?? '') ?? name('ensemble', meta.serie ?? '');
  const monde = name('univers', univers?.valeur ?? '');
  const editeur = name('editeur', meta.editeur ?? '');
  const pairs = [];
  const centre = ensemble ? [ensemble] : auteurs;
  if (ensemble) pairs.push(...auteurs.map((auteur) => [auteur, ensemble]));
  for (const other of [monde, editeur]) if (other) pairs.push(...centre.map((node) => [node, other]));
  return { names: [...auteurs, ensemble, monde, editeur].filter(Boolean), pairs };
}

const linkKey = (a, b) => [a, b].sort().join('\u0000');

const known = new WeakMap(); // volumes → { types écartés → graphe } : la même liste sert à la carte, à la recherche et aux chemins

/** Tous les noms et tous les liens : { nodes: Map id → nœud, links: Map clé → { a, b, nombre } }. sans : types de noms écartés (S150). */
function fullGraph(volumes, sans = []) {
  const kept = known.get(volumes) ?? {};
  known.set(volumes, kept);
  return (kept[[...sans].sort().join()] ??= readGraph(volumes, sans));
}

function readGraph(volumes, sans) {
  const nodes = new Map();
  const links = new Map();
  for (const volume of volumes) {
    const { names, pairs } = namesOf(volume, sans);
    for (const { id, type, nom } of new Map(names.map((entry) => [entry.id, entry])).values()) {
      const node = nodes.get(id) ?? { id, type, noms: new Map(), volumes: [], rayons: new Set() };
      node.noms.set(nom, (node.noms.get(nom) ?? 0) + 1);
      node.volumes.push(volume);
      node.rayons.add(rayonOf(volume));
      nodes.set(id, node);
    }
    for (const key of new Set(pairs.map(([a, b]) => linkKey(a.id, b.id)))) {
      const [a, b] = key.split('\u0000');
      const link = links.get(key) ?? { a, b, nombre: 0, volumes: [] };
      link.nombre += 1;
      link.volumes.push(volume); // S125 : un trait dit lesquels
      links.set(key, link);
    }
  }
  return { nodes, links };
}

/** Nom tel qu'il s'affiche : l'écriture la plus fréquente, et ses rayons dans l'ordre de l'application. */
const plainNode = ({ id, type, noms, volumes, rayons }) => ({
  id, type, nombre: volumes.length, rayons: Object.keys(RAYON_LABELS).filter((rayon) => rayons.has(rayon)), volumes,
  nom: [...noms].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))[0][0],
});

/** Tous les noms, les plus présents d'abord, dessinés ou non (S125) : pour bridges(). */
export const allNames = (volumes) => ({ nodes: [...fullGraph(volumes).nodes.values()].map(plainNode).sort((a, b) => b.nombre - a.nombre || a.id.localeCompare(b.id)) });

/**
 * Où en est la lecture de ces volumes (S126) : { lisibles, lus, enCours, aLire, sansStatut }, ou null si rien ne s'y lit (disques, films,
 * jeux). Un volume déjà lu et repris compte parmi les lus ; un abandon n'est compté que dans lisibles.
 */
export function readShare(volumes) {
  const books = volumes.filter(({ type }) => activityOfType(type) === 'lecture');
  if (!books.length) return null;
  const rest = books.filter((volume) => !timesRead(volume));
  const having = (statut) => rest.filter(({ lecture }) => (lecture?.statut ?? null) === statut).length;
  return { lisibles: books.length, lus: books.length - rest.length, enCours: having('en_cours'), aLire: having('pile'), sansStatut: having(null) };
}

/** Le nom, éditeurs à part, qui attend le plus : au moins trois volumes à lire, aucun lu ni en cours. { …nom, aLire } ou null. */
export function mostAwaited({ nodes }) {
  const [first] = nodes.filter(({ type }) => type !== 'editeur').map((node) => ({ node, share: readShare(node.volumes) }))
    .filter(({ share }) => share && !share.lus && !share.enCours && share.aLire >= 3)
    .sort((a, b) => b.share.aLire - a.share.aLire || a.node.id.localeCompare(b.node.id));
  return first ? { ...first.node, aLire: first.share.aLire } : null;
}

/** Les deux noms qui se croisent le plus, un éditeur mis à part : { a, b, nombre } (noms affichés et id), ou null s'ils n'ont qu'un volume en commun. */
export function strongestLink(volumes) {
  const { nodes, links } = fullGraph(volumes);
  const [best] = [...links.values()].filter(({ a, b, nombre }) => nombre > 1 && nodes.get(a).type !== 'editeur' && nodes.get(b).type !== 'editeur')
    .sort((one, two) => two.nombre - one.nombre || linkKey(one.a, one.b).localeCompare(linkKey(two.a, two.b)));
  return best ? { a: plainNode(nodes.get(best.a)), b: plainNode(nodes.get(best.b)), nombre: best.nombre } : null;
}

/**
 * Carte d'un seul nom (S125) : lui au centre, puis ceux qui partagent le plus de volumes avec lui, limit noms au plus. Même forme que
 * cultureGraph, et, dessinés ou non : proches, tous ses voisins [{ …nom, communs }], et liens, les traits qui l'y mènent. null si ce nom n'est sur aucun volume.
 * beyond (S150) : complète avec les voisins des voisins, qui portent alors par (le voisin qui les amène).
 */
export function focusGraph(volumes, id, limit = 24, sans = [], beyond = false) {
  const { nodes, links } = fullGraph(volumes, sans);
  if (!nodes.has(id)) return null;
  const proches = [...links.values()].filter(({ a, b }) => a === id || b === id)
    .map((link) => ({ ...plainNode(nodes.get(link.a === id ? link.b : link.a)), communs: link.nombre }))
    .sort((a, b) => b.communs - a.communs || b.nombre - a.nombre || a.id.localeCompare(b.id));
  const shown = [plainNode(nodes.get(id)), ...proches.slice(0, limit - 1)];
  const chosen = new Set(shown.map((node) => node.id));
  // S150 : la place qui reste va aux voisins des voisins, à tour de rôle ; un éditeur n'en amène pas (il touche presque tout).
  const queues = beyond ? shown.slice(1).filter(({ type }) => type !== 'editeur').map(({ id: par }) => ({
    par, next: [...links.values()].filter(({ a, b }) => a === par || b === par).sort((a, b) => b.nombre - a.nombre || linkKey(a.a, a.b).localeCompare(linkKey(b.a, b.b))).map(({ a, b }) => (a === par ? b : a)),
  })) : [];
  while (shown.length < limit && queues.some(({ next }) => next.length)) {
    for (const { par, next } of queues) {
      while (next.length && chosen.has(next[0])) next.shift();
      if (!next.length || shown.length >= limit) continue;
      chosen.add(next[0]);
      shown.push({ ...plainNode(nodes.get(next.shift())), par });
    }
  }
  const kept = [...links.values()].filter(({ a, b }) => chosen.has(a) && chosen.has(b));
  return {
    nodes: shown.map((node) => ({ ...node, voisins: kept.filter(({ a, b }) => a === node.id || b === node.id).map(({ a, b }) => (a === node.id ? b : a)) })),
    links: kept, liens: [...links.values()].filter(({ a, b }) => a === id || b === id), proches, masques: proches.filter((node) => !chosen.has(node.id)).length,
  };
}

/**
 * Carte de limit noms au plus : les plus présents, reliés entre eux. Les auteurs prennent la
 * 40 % de la place au plus, les éditeurs un sixième (S150). { nodes: [{ id, type, nom, nombre, rayons, volumes, voisins: [id] }], links, masques } — masques : noms
 * reliés qui n'ont pas trouvé place.
 */
export function cultureGraph(volumes, limit = 24, sans = []) {
  const { nodes, links } = fullGraph(volumes, sans);
  const neighbours = new Map([...nodes.keys()].map((id) => [id, []]));
  for (const { a, b } of links.values()) {
    neighbours.get(a).push(b);
    neighbours.get(b).push(a);
  }
  const ranked = [...nodes.values()].filter(({ id }) => neighbours.get(id).length)
    .sort((a, b) => b.volumes.length - a.volumes.length || neighbours.get(b.id).length - neighbours.get(a.id).length || a.id.localeCompare(b.id));
  const chosen = new Set();
  // Sans plafond, auteurs et éditeurs, présents sur presque tout, ne laisseraient ni série ni univers.
  const most = { auteur: Math.ceil(limit * 0.4), editeur: Math.ceil(limit / 6) };
  const count = { auteur: 0, editeur: 0, ensemble: 0, univers: 0 };
  const fits = (node) => !chosen.has(node.id) && count[node.type] < (most[node.type] ?? limit);
  // Les noms présents sur plusieurs volumes d'abord ; ensuite, ceux qu'un lien rattache à la carte.
  while (chosen.size < limit) {
    const next = ranked.find((node) => fits(node) && node.volumes.length > 1)
      ?? ranked.find((node) => fits(node) && neighbours.get(node.id).some((id) => chosen.has(id)))
      ?? (chosen.size ? null : ranked[0]);
    if (!next) break;
    chosen.add(next.id);
    count[next.type] += 1;
  }
  // Un nom resté seul fait entrer son voisin le plus présent, ou sort si la carte est pleine.
  for (const id of [...chosen]) {
    if (neighbours.get(id).some((other) => chosen.has(other))) continue;
    const partner = ranked.find((node) => neighbours.get(id).includes(node.id));
    if (chosen.size < limit && partner) chosen.add(partner.id);
    else chosen.delete(id);
  }
  const shown = ranked.filter(({ id }) => chosen.has(id));
  return {
    nodes: shown.map((node) => ({ ...plainNode(node), voisins: neighbours.get(node.id).filter((other) => chosen.has(other)) })),
    links: [...links.values()].filter(({ a, b }) => chosen.has(a) && chosen.has(b)),
    masques: ranked.length - shown.length,
  };
}

const THROUGH_PUBLISHER = 3; // un éditeur rapproche presque tout : on ne passe par lui que faute de mieux

/** De proche en proche depuis un nom : Map id → { cost, link (le trait qui y mène), from }. */
function reach({ nodes, links }, start) {
  const around = new Map([...nodes.keys()].map((id) => [id, []]));
  for (const link of links.values()) {
    around.get(link.a).push([link.b, link]);
    around.get(link.b).push([link.a, link]);
  }
  const found = new Map([[start, { cost: 0, link: null, from: null }]]);
  const levels = [[start]]; // coûts entiers : une file par coût
  for (let cost = 0; cost < levels.length; cost += 1) {
    for (const id of levels[cost] ?? []) {
      if (found.get(id).cost < cost) continue;
      for (const [other, link] of around.get(id).sort((one, two) => two[1].nombre - one[1].nombre || one[0].localeCompare(two[0]))) {
        const next = cost + (nodes.get(other).type === 'editeur' ? THROUGH_PUBLISHER : 1);
        if ((found.get(other)?.cost ?? Infinity) <= next) continue;
        found.set(other, { cost: next, link, from: id });
        (levels[next] ??= []).push(other);
      }
    }
  }
  return found;
}

/**
 * Chemin d'un nom à un autre (S150), chaque pas fait par des volumes en commun : { nodes, links } dans l'ordre, ou null si rien ne
 * les relie. Le plus court, en évitant les éditeurs quand un autre passage existe.
 */
export function pathBetween(volumes, from, to, sans = []) {
  const graph = fullGraph(volumes, sans);
  if (from === to || !graph.nodes.has(from) || !graph.nodes.has(to)) return null;
  const found = reach(graph, from);
  if (!found.has(to)) return null;
  const [ids, links] = [[to], []];
  while (ids[0] !== from) {
    const { link, from: before } = found.get(ids[0]);
    ids.unshift(before);
    links.unshift(link);
  }
  return { nodes: ids.map((id) => plainNode(graph.nodes.get(id))), links };
}

/** Le nom le plus éloigné, éditeurs à part, à trois pas au moins : { …nom } ou null. */
export function farthestFrom(volumes, id, sans = []) {
  const graph = fullGraph(volumes, sans);
  if (!graph.nodes.has(id)) return null;
  const [best] = [...reach(graph, id)].filter(([other, { cost }]) => cost >= 3 && graph.nodes.get(other).type !== 'editeur')
    .sort((a, b) => b[1].cost - a[1].cost || graph.nodes.get(b[0]).volumes.length - graph.nodes.get(a[0]).volumes.length || a[0].localeCompare(b[0]));
  return best ? plainNode(graph.nodes.get(best[0])) : null;
}

/** Noms de la carte qui contiennent ce texte ; ceux qui commencent par lui d'abord, puis les plus présents. */
export function searchNames(volumes, text, limit = 8, sans = []) {
  const wanted = nameKey(text);
  if (!wanted) return [];
  return [...fullGraph(volumes, sans).nodes.values()].map((node) => ({ node, at: node.id.slice(node.type.length + 1).indexOf(wanted) })).filter(({ at }) => at >= 0)
    .sort((a, b) => Math.sign(a.at) - Math.sign(b.at) || b.node.volumes.length - a.node.volumes.length || a.node.id.localeCompare(b.node.id))
    .slice(0, limit).map(({ node }) => plainNode(node));
}

/** Noms qui passent d'un rayon à l'autre (« Shadowrun » : jeux de rôle et romans) ; les éditeurs n'étonneraient personne. */
export const bridges = ({ nodes }, n = 3) => nodes.filter(({ type, rayons }) => type !== 'editeur' && rayons.length > 1).slice(0, n)
  .map(({ id, nom, rayons }) => ({ id, nom, rayons: rayons.map((rayon) => RAYON_LABELS[rayon]) }));

/**
 * Place les noms dans un cadre. boxes : Map id → { width, height } (place réelle de chaque étiquette). Ressorts sur les liens,
 * répulsion, puis écartement des étiquettes jusqu'à ce qu'aucune n'en recouvre une autre. Retour : { places: Map id →
 * { x, y } (centre), height } ; la hauteur grandit s'il le faut, jamais la largeur.
 */
export function layoutGraph({ nodes, links }, boxes, { width, height, gap = 8 }) {
  const count = nodes.length;
  const points = nodes.map(({ id }, index) => {
    const angle = index * 2.399963; // spirale régulière : départ étalé, toujours le même
    const radius = Math.sqrt((index + 0.5) / count);
    return { id, x: width / 2 + Math.cos(angle) * radius * width * 0.4, y: height / 2 + Math.sin(angle) * radius * height * 0.4, ...boxes.get(id) };
  });
  const byId = new Map(points.map((point) => [point.id, point]));
  // L'attraction vers le centre équilibre la répulsion pour que la carte remplisse le cadre, large ou haut, sans s'y coller.
  const side = Math.sqrt(width * height);
  const ideal = (side / Math.sqrt(Math.max(1, count))) * 0.4;
  const [towardX, towardY] = [0.235 * (side / width) ** 2, 0.235 * (side / height) ** 2];
  const clamp = (bottom) => {
    for (const point of points) {
      point.x = Math.min(width - point.width / 2, Math.max(point.width / 2, point.x));
      point.y = Math.min(bottom - point.height / 2, Math.max(point.height / 2, point.y));
    }
  };
  for (let step = 0; step < 300; step += 1) {
    const heat = 1 - step / 300;
    const moves = points.map((point) => ({ x: (width / 2 - point.x) * towardX, y: (height / 2 - point.y) * towardY }));
    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const dx = points[i].x - points[j].x || 0.1;
        const dy = points[i].y - points[j].y || 0.1;
        const push = (ideal * ideal) / (dx * dx + dy * dy) * 0.3;
        moves[i].x += dx * push; moves[i].y += dy * push;
        moves[j].x -= dx * push; moves[j].y -= dy * push;
      }
    }
    for (const { a, b } of links) {
      const [i, j] = [points.indexOf(byId.get(a)), points.indexOf(byId.get(b))];
      const dx = points[j].x - points[i].x;
      const dy = points[j].y - points[i].y;
      const distance = Math.hypot(dx, dy) || 1;
      const pull = ((distance - ideal * 2) / distance) * 0.08;
      moves[i].x += dx * pull; moves[i].y += dy * pull;
      moves[j].x -= dx * pull; moves[j].y -= dy * pull;
    }
    points.forEach((point, index) => {
      const length = Math.hypot(moves[index].x, moves[index].y) || 1;
      const most = Math.min(length, 30 * heat + 1);
      point.x += (moves[index].x / length) * most;
      point.y += (moves[index].y / length) * most;
    });
    clamp(height);
  }
  let bottom = height;
  const row = Math.max(...points.map((point) => point.height)) + gap;
  for (let pass = 0; pass < 400; pass += 1) {
    let touching = false;
    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const [one, two] = [points[i], points[j]];
        const overX = (one.width + two.width) / 2 + gap - Math.abs(one.x - two.x);
        const overY = (one.height + two.height) / 2 + gap - Math.abs(one.y - two.y);
        if (overX <= 0.01 || overY <= 0.01) continue;
        touching = true;
        const [axis, over] = overX < overY && pass < 200 ? ['x', overX] : ['y', overY]; // la largeur est comptée : on finit par descendre
        const side = one[axis] < two[axis] || (one[axis] === two[axis] && i < j) ? -1 : 1;
        one[axis] += (side * over) / 2;
        two[axis] -= (side * over) / 2;
      }
    }
    if (!touching) break;
    if (pass % 20 === 19) bottom += row / 2;
    clamp(bottom);
  }
  const top = Math.min(...points.map((point) => point.y - point.height / 2));
  for (const point of points) point.y -= top;
  return { places: new Map(points.map(({ id, x, y }) => [id, { x, y }])), height: Math.max(...points.map((point) => point.y + point.height / 2)) };
}
