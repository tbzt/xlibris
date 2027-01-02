// La carte à chaque année d'une marée (S201) : les îles grandissent avec leurs volumes, dérivent vers celles avec qui elles
// partagent des auteurs ou des styles, et se rejoignent. Fonctions pures, sans hasard : les mêmes volumes, le même film.
//
// Rien n'est inventé pour le mouvement : la taille d'une île est le nombre de ses volumes découverts cette année-là ; une île
// ne s'attache qu'à une autre, celle avec qui elle partage le plus, d'après les seuls
// volumes découverts. Chaque volume garde l'île qu'il a sur la carte entière. Les places de la carte entière ne changent pas.

import { CELL, COAST_PAD, bridgeNames, discCells, hullOf, islandShape, keyOf, printedStyles } from './drift.js';
import { shownAt, tideSteps } from './tide.js';

export const RAYS = 40; // points d'un rivage, toujours autant : une forme passe à une autre sans à-coup
const STEPS = 1400; // pas de calcul pour tout le film, entre FEWEST et MOST par étape : on s'approche, on n'arrive pas d'un bond
const [FEWEST, MOST] = [14, 40];
const PUSHES = 12; // puis les îles ne font plus que s'écarter : aucune n'en couvre une autre
const APART = 34; // mer entre deux îles qui ne sont pas attachées
const NAME_ROOM = 24; // une île attachée par le haut ou le bas laisse la place d'un nom
const NARROW = 0.45; // part de la carte occupée au tout début
const ANCHOR = 0.03; // rappel vers la place de la carte entière
const PULL = 0.09; // vers l'île à laquelle on est attachée
const LEAN = 0.004; // vers une île à laquelle on est seulement reliée

const blanks = { radii: new Array(RAYS).fill(0), at: new Map(), count: 0, reach: 0 };

/** Distance du centre au rivage, dans chaque direction (l'enveloppe est convexe et contient le centre). */
function radiiOf(points) {
  const hull = hullOf(points.map(({ x, y }) => ({ x: x - CELL / 2, y: y - CELL / 2 })), COAST_PAD);
  return Array.from({ length: RAYS }, (_, ray) => {
    const [ux, uy] = [Math.cos((ray * 2 * Math.PI) / RAYS), Math.sin((ray * 2 * Math.PI) / RAYS)];
    let far = 0;
    hull.forEach(([x1, y1], index) => {
      const [x2, y2] = hull[(index + 1) % hull.length];
      const [ex, ey] = [x2 - x1, y2 - y1];
      const det = ex * uy - ey * ux;
      if (Math.abs(det) < 1e-9) return;
      const distance = (ex * y1 - ey * x1) / det;
      const along = (ux * y1 - uy * x1) / det;
      if (distance > 0 && along >= -1e-6 && along <= 1 + 1e-6) far = Math.max(far, distance);
    });
    return far;
  });
}

const sizes = new Map(); // nombre de volumes → forme, sans les volumes
/** Forme d'une île de count volumes, autour de son centre : rivage, boîte (celle de islandShape) et places des cases. */
function sizeOf(count) {
  if (!sizes.has(count)) {
    const points = discCells(count);
    const shape = islandShape(count);
    const radii = radiiOf(points);
    sizes.set(count, {
      radii, points, count, reach: Math.max(...radii),
      box: [points[0].x - CELL / 2 - shape.cells[0].x, points[0].y - CELL / 2 - shape.cells[0].y, shape.width, shape.height],
    });
  }
  return sizes.get(count);
}

let rings = []; // rang d'arrivée → place, du centre vers le bord ; les n premières font l'île de n volumes (discCells)
const fromNorth = ({ x, y }) => (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI);
function ringSpots(count) {
  if (rings.length < count) {
    const points = discCells(count).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y) || fromNorth(a) - fromNorth(b));
    rings = points.map(({ x, y }, rank) => rings[rank] ?? [x - CELL / 2, y - CELL / 2, 1]);
  }
  return rings;
}

/**
 * Forme d'une île montrant ces volumes : { radii, box: [x, y, l, h], at: Map id → [x, y, échelle], count, reach }.
 * growing : elle pousse du centre vers le bord, dans l'ordre d'ids ; un volume garde sa place tant que l'île grandit, et sa
 * place est le même objet (rien à redessiner). Sinon, les places de la carte entière, par quartiers d'auteurs.
 */
function formOf(ids, growing = true) {
  if (!ids.length) return { ...blanks, box: sizeOf(1).box };
  const { points, ...size } = sizeOf(ids.length);
  const spots = growing ? ringSpots(ids.length) : points.map(({ x, y }) => [x - CELL / 2, y - CELL / 2, 1]);
  return { ...size, at: new Map(ids.map((id, rank) => [id, spots[rank]])) };
}

/** Rayon du rivage vers un angle (radians), entre deux points mesurés. */
export function radiusAt(radii, angle) {
  let turn = (angle * RAYS) / (2 * Math.PI);
  turn -= Math.floor(turn / RAYS) * RAYS;
  const low = Math.floor(turn);
  const from = radii[low % RAYS];
  return from + (radii[(low + 1) % RAYS] - from) * (turn - low);
}

/** Ce qui relie deux îles, volume par volume : pour chaque lien, { a, b, proofs: [{ nom, left: [ids], right: [ids] }], bridges: [ids] }. */
function proofsOf(map) {
  const index = new Map(); // île → Map clé d'auteur ou de style → ids
  const names = new Map(); // île → Map nom de genre ou de style → ids
  const note = (table, key, id) => key && table.set(key, [...(table.get(key) ?? []), id]);
  for (const island of map.islands) {
    const [people, styles, pools] = [new Map(), new Map(), new Map()];
    for (const { item } of island.cells) {
      for (const key of new Set((item.meta?.auteurs ?? []).map(keyOf))) note(people, key, item.id);
      for (const key of new Set(printedStyles(item).map(keyOf))) note(styles, key, item.id);
      for (const key of new Set(bridgeNames(item))) note(pools, key, item.id);
    }
    index.set(island.id, { people, styles });
    names.set(island.id, pools);
  }
  return map.links.map((link) => {
    const { a, b } = link;
    const pair = (table, nom) => ({ nom, left: index.get(a)[table].get(keyOf(nom)) ?? [], right: index.get(b)[table].get(keyOf(nom)) ?? [] });
    return {
      a, b,
      proofs: [...link.auteurs.map(({ nom }) => pair('people', nom)), ...link.communs.map((nom) => pair('styles', nom))],
      // un volume d'une île qui porte aussi le nom de l'autre (un disque rock et folk, un roman au style de l'autre île)
      bridges: link.styles || link.volumes ? [...(names.get(a).get(b) ?? []), ...(names.get(b).get(a) ?? [])] : [],
    };
  });
}

/** Poids d'un lien et noms qui le font, d'après les volumes découverts. */
function weigh({ a, b, proofs, bridges }, shown, counts) {
  if (!counts.has(a) || !counts.has(b)) return { weight: 0, names: [] }; // S204 : un disque peut porter le style d'une île encore sous l'eau
  const seen = (ids) => ids.some((id) => shown.has(id));
  const names = proofs.filter(({ left, right }) => seen(left) && seen(right)).map(({ nom }) => nom);
  return { weight: names.length + bridges.filter((id) => shown.has(id)).length, names };
}

/**
 * Attaches d'une année : chaque île tient à celle avec qui elle partage le plus ; à égalité, elle garde celle qu'elle avait
 * (held : Map île → île), sinon la plus grande. → [{ key, a, b, names }], une île attachée à l'autre comptant une fois.
 */
function tiesOf(links, weights, counts, held) {
  const best = new Map();
  links.forEach(({ a, b }, index) => {
    const { weight, names } = weights[index];
    if (!weight) return;
    for (const [one, other] of [[a, b], [b, a]]) {
      const now = best.get(one);
      const rank = [weight, held.get(one) === other ? 1 : 0, counts.get(other)];
      const order = now ? rank.map((value, at) => value - now.rank[at]).find(Boolean) ?? 0 : 1;
      if (order > 0) best.set(one, { other, rank, names });
    }
  });
  held.clear();
  const ties = new Map();
  for (const [one, { other, names }] of best) {
    held.set(one, other);
    const [a, b] = one < other ? [one, other] : [other, one];
    ties.set(`${a}\u0000${b}`, { key: `${a}\u0000${b}`, a, b, names });
  }
  return [...ties.values()];
}

/** Distance voulue entre deux centres, rivage contre rivage. */
function touching(one, other, angle) {
  const room = NAME_ROOM * Math.sin(angle) ** 2;
  return radiusAt(one.radii, angle) + radiusAt(other.radii, angle + Math.PI) + room - 3;
}

/**
 * Une année de dérive, en place : bodies [{ id, x, y, home, form }] des îles découvertes. S204 : l'angle entre deux îles ne se calcule
 * que si elles sont assez proches pour se toucher ; avec cent îles, le départ attendait plusieurs secondes sur un téléphone.
 */
function settle(bodies, ties, leans, { width, height }, drawing) {
  const count = bodies.length;
  const rank = new Map(bodies.map(({ id }, index) => [id, index]));
  const tied = new Set(ties.flatMap(({ a, b }) => [rank.get(a) * count + rank.get(b), rank.get(b) * count + rank.get(a)]));
  const bonds = ties.map(({ a, b }) => [bodies[rank.get(a)], bodies[rank.get(b)]]);
  const slopes = leans.map(({ a, b, pull }) => [bodies[rank.get(a)], bodies[rank.get(b)], pull]);
  const mass = bodies.map(({ form }) => form.reach ** 2);
  const weight = new Map(bodies.map((body, index) => [body, mass[index]]));
  const shift = (one, other, amount, ux, uy) => { // amount > 0 : les rapproche ; la plus petite fait le chemin
    const share = weight.get(other) / (weight.get(one) + weight.get(other));
    one.x += ux * amount * share;
    one.y += uy * amount * share;
    other.x -= ux * amount * (1 - share);
    other.y -= uy * amount * (1 - share);
  };
  for (let step = 0; step < drawing + PUSHES; step += 1) {
    if (step < drawing) { // ensuite, les îles ne font plus que s'écarter
      for (const body of bodies) {
        body.x += (body.home[0] - body.x) * ANCHOR;
        body.y += (body.home[1] - body.y) * ANCHOR;
      }
      for (const [one, other, pull] of slopes) {
        const [dx, dy] = [other.x - one.x, other.y - one.y];
        const distance = Math.sqrt(dx * dx + dy * dy) || 1;
        const spare = distance - one.form.reach - other.form.reach - APART; // un penchant : le rayon le plus large suffit
        if (spare > 0) shift(one, other, spare * pull, dx / distance, dy / distance);
      }
    }
    for (const [one, other] of bonds) {
      const [dx, dy] = [other.x - one.x, other.y - one.y];
      const distance = Math.sqrt(dx * dx + dy * dy) || 1;
      const spare = distance - touching(one.form, other.form, Math.atan2(dy, dx));
      if (spare > 0) shift(one, other, spare * PULL, dx / distance, dy / distance);
    }
    for (let i = 0; i < count; i += 1) {
      const one = bodies[i];
      for (let j = i + 1; j < count; j += 1) {
        const other = bodies[j];
        const dx = other.x - one.x;
        const dy = other.y - one.y;
        const near = one.form.reach + other.form.reach + APART + NAME_ROOM;
        const square = dx * dx + dy * dy;
        if (square > near * near) continue;
        const distance = Math.sqrt(square) || 1;
        const room = touching(one.form, other.form, Math.atan2(dy, dx)) + (tied.has(i * count + j) ? 0 : APART);
        if (distance < room) shift(one, other, (distance - room) * 0.5, square ? dx / distance : 1, dy / distance);
      }
    }
    for (const body of bodies) {
      const { reach } = body.form;
      body.x = Math.min(width - reach, Math.max(reach, body.x));
      body.y = Math.min(height - reach, Math.max(reach + NAME_ROOM, body.y));
    }
  }
}

/** La carte entière, dans la forme d'une année : le point de départ et de retour d'une marée. */
export function wholeFrame(map) {
  const isles = new Map(map.islands.map((island) => {
    const form = formOf(island.cells.map(({ item }) => item.id), false);
    return [island.id, { x: island.x - form.box[0], y: island.y - form.box[1], alpha: 1, form }];
  }));
  return { isles, ties: new Map(), weights: null, shown: null };
}

/**
 * Le film d'une marée : { years, undated, frames }. Une image par année :
 * { year, shown: Set, isles: Map id → { x, y, alpha, form }, ties: Map clé → 1, weights: [poids de map.links], joined, left, risen, count }.
 * joined, left : attaches nouées et dénouées cette année-là [{ a, b, names }] ; risen : îles qui viennent d'émerger.
 */
export function tideFilm(map, items, mode) {
  const { steps: years, undated } = tideSteps(items, mode);
  const whole = wholeFrame(map);
  const links = proofsOf(map);
  const spots = new Map([...whole.isles].map(([id, { x, y }]) => [id, { id, x, y, home: [x, y], form: null }]));
  const drawing = Math.max(FEWEST, Math.min(MOST, Math.round(STEPS / (years.length || 1))));
  const held = new Map();
  const land = map.islands.reduce((sum, { cells }) => sum + cells.length, 0);
  const frames = [];
  for (const year of years) {
    const shown = shownAt(items, mode, year);
    const before = frames.at(-1);
    for (const island of map.islands) {
      const ids = island.cells.map(({ item }) => item.id).filter((id) => shown.has(id));
      const old = before?.isles.get(island.id).form;
      const stay = old ? [...old.at.keys()].filter((id) => shown.has(id)) : []; // les premiers arrivés au centre
      const fresh = ids.filter((id) => !old?.at.has(id));
      spots.get(island.id).form = old && !fresh.length && stay.length === old.count ? old : formOf([...stay, ...fresh]);
    }
    // la terre qui pousse écarte les îles : serrées au début, à leur place une fois toutes là
    const spread = NARROW + (1 - NARROW) * Math.sqrt(shown.size / land);
    for (const [id, spot] of spots) {
      const { x, y } = whole.isles.get(id);
      spot.home = [map.width / 2 + (x - map.width / 2) * spread, map.height / 2 + (y - map.height / 2) * spread];
      if (!before || (!before.isles.get(id).alpha && spot.form.count)) [spot.x, spot.y] = spot.home;
    }
    const bodies = [...spots.values()].filter(({ form }) => form.count);
    const counts = new Map(bodies.map(({ id, form }) => [id, form.count]));
    const weights = links.map((link) => weigh(link, shown, counts));
    const ties = tiesOf(links, weights, counts, held);
    const leans = links.flatMap(({ a, b }, index) => (weights[index].weight ? [{ a, b, pull: LEAN * Math.min(5, weights[index].weight) }] : []));
    settle(bodies, ties, leans, map, drawing);
    const near = ties.filter(({ a, b }) => { // une attache que d'autres îles empêchent de se toucher n'est pas annoncée
      const [one, other] = [spots.get(a), spots.get(b)];
      const angle = Math.atan2(other.y - one.y, other.x - one.x);
      return Math.hypot(other.x - one.x, other.y - one.y) - touching(one.form, other.form, angle) < APART;
    });
    const size = ({ a, b }) => counts.get(a) + counts.get(b);
    near.sort((one, other) => size(other) - size(one) || (one.key < other.key ? -1 : 1)); // la phrase nomme les plus grandes
    const keys = new Map(near.map((tie) => [tie.key, 1]));
    frames.push({
      year, shown, weights: weights.map(({ weight }) => weight), ties: keys, tied: near, count: shown.size,
      isles: new Map([...spots.values()].map(({ id, x, y, form }) => [id, { x, y, alpha: form.count ? 1 : 0, form }])),
      joined: near.filter(({ key }) => !before?.ties.has(key)),
      left: (before?.tied ?? []).filter(({ key, a, b }) => !keys.has(key) && counts.has(a) && counts.has(b)),
      risen: bodies.filter(({ id }) => before && !before.isles.get(id).alpha).map(({ id }) => id),
    });
  }
  return { years, undated, frames };
}

const mix = (from, to, t) => from + (to - from) * t;

function mixForms(from, to, t, swift) {
  if (from === to) return from;
  const at = swift ? to.at : new Map();
  if (!swift) for (const [id, spot] of to.at) {
    const old = from.at.get(id);
    const [x, y, scale] = spot;
    at.set(id, old === spot ? spot : old ? [mix(old[0], x, t), mix(old[1], y, t), mix(old[2], scale, t)] : [x, y, scale * t]);
  }
  if (!swift) for (const [id, [x, y, scale]] of from.at) if (!to.at.has(id) && t < 1) at.set(id, [x, y, scale * (1 - t)]);
  return {
    at, count: t < 0.5 ? from.count : to.count, reach: mix(from.reach, to.reach, t),
    radii: from.radii.map((radius, ray) => mix(radius, to.radii[ray], t)),
    box: from.box.map((value, side) => mix(value, to.box[side], t)),
  };
}

/**
 * Une image entre deux autres, t de 0 à 1 ; deux formes égales restent le même objet (rien à redessiner).
 * swift : les volumes prennent leur place d'un coup, seules les îles glissent (grande collection dont tout se réordonne).
 */
export function between(from, to, t, { swift = false } = {}) {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const ties = new Map();
  for (const key of new Set([...from.ties.keys(), ...to.ties.keys()])) ties.set(key, mix(from.ties.get(key) ?? 0, to.ties.get(key) ?? 0, t));
  return {
    ties,
    weights: t < 0.5 ? from.weights : to.weights,
    isles: new Map([...to.isles].map(([id, isle]) => {
      const old = from.isles.get(id);
      const [rising, sinking] = [!old.alpha && isle.alpha, old.alpha && !isle.alpha];
      return [id, {
        // une île émerge là où elle sera, et s'enfonce là où elle était
        x: rising ? isle.x : sinking ? old.x : mix(old.x, isle.x, t),
        y: rising ? isle.y : sinking ? old.y : mix(old.y, isle.y, t),
        alpha: mix(old.alpha, isle.alpha, t),
        form: mixForms(old.form, isle.form, t, swift),
      }];
    })),
  };
}

const round = (value) => Math.round(value * 10) / 10;

/** Rivage en chemin SVG, autour du centre de l'île ; (dx, dy) : décalage du repère. */
export function coastPath(radii, dx = 0, dy = 0) {
  const points = radii.map((radius, ray) => [dx + radius * Math.cos((ray * 2 * Math.PI) / RAYS), dy + radius * Math.sin((ray * 2 * Math.PI) / RAYS)]);
  const middle = (one, other) => `${round((one[0] + other[0]) / 2)} ${round((one[1] + other[1]) / 2)}`;
  return `M${middle(points.at(-1), points[0])}${points.map((point, ray) => `Q${round(point[0])} ${round(point[1])} ${middle(point, points[(ray + 1) % RAYS])}`).join('')}Z`;
}

const REACH = 70; // mer au plus entre deux îles pour qu'une langue de terre commence à les relier

/** La langue de terre entre deux îles qui se rejoignent, '' si elles sont trop loin. force : 0 à 1. */
export function neckPath(one, other, force = 1) {
  const angle = Math.atan2(other.y - one.y, other.x - one.x);
  const gap = Math.hypot(other.x - one.x, other.y - one.y) - radiusAt(one.form.radii, angle) - radiusAt(other.form.radii, angle + Math.PI);
  const close = Math.min(1, Math.max(0, 1 - gap / REACH)) * force * Math.min(one.alpha, other.alpha);
  if (close < 0.04) return '';
  const wide = Math.min(one.form.reach, other.form.reach) * 0.8 * close; // demi-largeur aux deux bouts
  const edge = (isle, toward, side) => {
    const reach = Math.max(1, radiusAt(isle.form.radii, toward));
    const turn = toward + side * Math.asin(Math.min(0.95, wide / reach));
    const radius = radiusAt(isle.form.radii, turn) - 4; // un peu sous la terre : pas de jour entre les deux
    return [isle.x + radius * Math.cos(turn), isle.y + radius * Math.sin(turn)];
  };
  const [a1, a2, b1, b2] = [edge(one, angle, 1), edge(one, angle, -1), edge(other, angle + Math.PI, -1), edge(other, angle + Math.PI, 1)];
  const waist = (p, q, side) => { // le creux, au milieu ; il se comble à mesure qu'elles se touchent
    const [mx, my] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const inward = wide * 0.55 * (1 - close * 0.6) * side;
    return [mx + Math.sin(angle) * inward, my - Math.cos(angle) * inward];
  };
  const spot = (point) => `${round(point[0])} ${round(point[1])}`;
  return `M${spot(a1)}Q${spot(waist(a1, b1, 1))} ${spot(b1)}L${spot(b2)}Q${spot(waist(a2, b2, -1))} ${spot(a2)}Z`;
}

/** Ce qui s'est passé cette année-là, en mots : une phrase courte, '' si rien. names : Map id → nom d'île. */
export function tideEvent({ joined, left, risen }, names) {
  const why = ({ names: shared }) => (shared.length ? ` (${shared.slice(0, 2).join(', ')}${shared.length > 2 ? '…' : ''})` : '');
  const more = (list) => (list.length > 1 ? ` · +${list.length - 1}` : '');
  if (joined.length) return `${names.get(joined[0].a)} et ${names.get(joined[0].b)} se rejoignent${why(joined[0])}${more(joined)}`;
  if (left.length) return `${names.get(left[0].a)} et ${names.get(left[0].b)} s'éloignent${more(left)}`;
  if (risen.length) return risen.length > 1 ? `Émergent ${risen.slice(0, 2).map((id) => names.get(id)).join(' et ')}${risen.length > 2 ? ` · +${risen.length - 2}` : ''}` : `${names.get(risen[0])} émerge`;
  return '';
}
