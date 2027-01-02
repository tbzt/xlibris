// La marée en mouvement (S201) : amène la carte dessinée (js/ui/archipelago-view.js) d'une année à l'autre, d'après le film de
// js/tide-map.js. Une seule position, « at », entre deux années ; elle avance seule quand la marée défile, et rattrape
// l'année choisie quand on touche le curseur. Animations réduites : la carte passe d'une année à l'autre sans glisser.
//
// S202 : tant que ça bouge, tout se dessine sur une image (js/ui/tide-canvas.js) ; la vraie carte n'est mise à jour qu'à l'arrêt.

import { stepText } from '../tide.js';
import { closeCanvas, drawFrame, openCanvas } from './tide-canvas.js';
import { between, coastPath, neckPath, radiusAt, tideEvent, tideFilm, wholeFrame } from '../tide-map.js';

const SVG = 'http://www.w3.org/2000/svg';
const CHASE = 260; // ms : le curseur tire la carte derrière lui
const LEAVE = 900; // ms : entrer dans une marée, en sortir
const FILM = 45000; // ms visés pour un film entier, une année tenant entre SLOWEST et QUICKEST
const [QUICKEST, SLOWEST] = [420, 2000];
const MANY = 600; // volumes : au-delà, entrer ou sortir ne fait glisser que les îles
const ISLET = 130; // rayon, en unités de carte : une douzaine de volumes
const WAKE = 4; // années de sillage derrière une île

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const path = (className) => {
  const node = document.createElementNS(SVG, 'path');
  node.setAttribute('class', className);
  return node;
};

/**
 * Change un texte sans remplacer son nœud : le remplacer faisait recalculer le style de toute la page (règles :has et :empty),
 * 75 ms par année sur 1 500 volumes.
 */
export function write(node, text) {
  if (node.firstChild && text) node.firstChild.data = text;
  else if (node.textContent !== text) node.textContent = text;
}

export const isPlaying = (view) => Boolean(view.playing);

/** Où en est une marée qui défile, entre deux étapes ; null si elle ne défile pas. */
export const tidePlace = (view) => (view?.playing ? view.at : null);

export function stopPlaying(view) {
  if (!view.playing) return;
  view.playing = null;
  if (view.film) view.goal = view.at == null ? view.goal : Math.round(view.at);
}

/** Arrête tout : la carte va être redessinée ou quittée. */
export function dropTide(view) {
  cancelAnimationFrame(view.ticking);
  clearTimeout(view.waiting);
  view.ticking = null;
  view.playing = null;
  closeCanvas(view);
}

/** Centre d'une île (celle de la carte entière), là où la marée l'a menée. */
export function spotOf(view, island) {
  const isle = view.now?.isles.get(island.id);
  return isle?.alpha ? [isle.x, isle.y] : [island.x + island.width / 2, island.y + island.height / 2];
}

/** Les nœuds de la carte, relevés une fois. */
function partsOf(view) {
  if (view.parts) return view.parts;
  const { sea, map } = view;
  const isles = new Map();
  for (const node of sea.querySelectorAll('.isle')) {
    isles.set(node.dataset.island, {
      node, name: node.querySelector('.isle-name'), coasts: [], coast: node.querySelector('.isle-shore path'),
      cells: new Map([...node.querySelectorAll('.isle-cell')].map((cell) => [cell.dataset.id, { cell, left: parseFloat(cell.style.left), top: parseFloat(cell.style.top) }])),
    });
  }
  for (const coast of sea.querySelectorAll('[data-coast]')) isles.get(coast.dataset.coast)?.coasts.push(coast);
  for (const island of map.islands) isles.get(island.id).island = island;
  const water = sea.querySelector('.sea');
  const wakes = document.createElementNS(SVG, 'g');
  wakes.setAttribute('class', 'sea-wakes');
  water.append(wakes);
  view.parts = {
    isles, wakes, necks: new Map(),
    bands: [...water.querySelectorAll('.sea-slope, .sea-surf, .sea-shoal, .sea-sand')],
    lines: [...sea.querySelectorAll('.isle-links line')],
  };
  return view.parts;
}

/** Dessine une image du film ; rien n'est touché de ce qui n'a pas bougé depuis la précédente. */
function paint(view, frame) {
  const parts = partsOf(view);
  const old = view.painted;
  if (old === frame) return;
  const stirred = new Set();
  for (const [id, isle] of frame.isles) {
    const was = old?.isles.get(id);
    if (was && was.x === isle.x && was.y === isle.y && was.alpha === isle.alpha && was.form === isle.form) continue;
    stirred.add(id);
    const part = parts.isles.get(id);
    const [bx, by] = view.whole.isles.get(id).form.box; // le cadre de l'île entière, qui ne change pas de taille
    part.node.style.left = `${isle.x + bx}px`;
    part.node.style.top = `${isle.y + by}px`;
    const hidden = isle.alpha < 0.02;
    part.node.classList.toggle('is-ebb', hidden);
    part.node.style.opacity = isle.alpha < 1 ? String(isle.alpha) : '';
    for (const coast of part.coasts) {
      coast.setAttribute('transform', `translate(${isle.x.toFixed(1)} ${isle.y.toFixed(1)})`);
      coast.classList.toggle('is-ebb', hidden);
    }
    if (was?.form === isle.form) continue;
    part.name.style.setProperty('--rise', `${(isle.form.box[1] - by).toFixed(1)}px`); // de près, le nom suit le rivage
    part.name.style.setProperty('--foot', `${(radiusAt(isle.form.radii, Math.PI / 2) - by).toFixed(1)}px`);
    part.node.classList.toggle('is-islet', isle.form.reach < ISLET); // de loin, un nom posé dessus cacherait l'îlot
    part.coast.setAttribute('d', coastPath(isle.form.radii, -bx, -by));
    const shape = coastPath(isle.form.radii);
    for (const coast of part.coasts) coast.setAttribute('d', shape);
    for (const [cellId, { cell, left, top }] of part.cells) {
      const spot = isle.form.at.get(cellId);
      if (was && was.form.at.get(cellId) === spot) continue;
      const seen = Boolean(spot && spot[2] > 0.02);
      cell.classList.toggle('is-ebb', !seen);
      if (!seen) continue;
      cell.style.translate = `${(spot[0] - bx - left).toFixed(1)}px ${(spot[1] - by - top).toFixed(1)}px`;
      cell.style.scale = spot[2] < 1 ? spot[2].toFixed(2) : '';
    }
  }
  paintNecks(view, frame, stirred);
  parts.lines.forEach((line, index) => {
    const { a, b } = line.dataset;
    line.classList.toggle('is-ebb', Boolean(frame.weights && !frame.weights[index]));
    if (!stirred.has(a) && !stirred.has(b)) return;
    const [one, other] = [frame.isles.get(a), frame.isles.get(b)];
    line.setAttribute('x1', one.x.toFixed(1));
    line.setAttribute('y1', one.y.toFixed(1));
    line.setAttribute('x2', other.x.toFixed(1));
    line.setAttribute('y2', other.y.toFixed(1));
  });
  view.painted = frame;
}

/** Les langues de terre : une par attache, dans chaque bande d'eau, pour que plage et écume les entourent. */
function paintNecks(view, frame, stirred) {
  const { necks, bands } = partsOf(view);
  for (const [key, nodes] of necks) {
    if (frame.ties.has(key)) continue;
    for (const node of nodes) node.remove();
    necks.delete(key);
  }
  for (const [key, force] of frame.ties) {
    const [a, b] = key.split('\u0000');
    const known = necks.get(key);
    if (known && !stirred.has(a) && !stirred.has(b) && view.painted?.ties.get(key) === force) continue;
    const nodes = known ?? bands.map((band) => band.appendChild(path('sea-neck')));
    necks.set(key, nodes);
    const d = neckPath(frame.isles.get(a), frame.isles.get(b), force);
    for (const node of nodes) node.setAttribute('d', d);
  }
}

/** Le sillage : d'où vient chaque île, sur les dernières années. → Map île → [{ x, y }], de l'ancienne place à celle d'aujourd'hui. */
function wakesOf(view, frame) {
  const { film, at } = view;
  const found = new Map();
  if (!film) return found;
  const start = Math.max(0, Math.ceil(at) - WAKE);
  for (const [id, isle] of frame.isles) {
    if (isle.alpha < 1) continue;
    const points = [];
    for (let year = start; year < at; year += 1) if (film.frames[year].isles.get(id).alpha) points.push(film.frames[year].isles.get(id));
    if (points.length && Math.hypot(points[0].x - isle.x, points[0].y - isle.y) > isle.form.reach * 0.6) found.set(id, [...points, isle]);
  }
  return found;
}

/** Les sillages de la carte posée. */
function paintWakes(view) {
  const { wakes } = partsOf(view);
  wakes.replaceChildren(...[...wakesOf(view, view.now).values()].map((points) => {
    const node = path('sea-wake');
    node.setAttribute('d', `M${points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`);
    return node;
  }));
}

/** L'année en grand et ce qui vient de s'y passer, posés sur la mer. */
function tell(view) {
  const index = Math.round(view.at);
  if (view.told === index) return;
  view.told = index;
  const frame = view.film.frames[index];
  const [year, event] = view.stage.children;
  write(year, stepText(frame.year));
  const text = tideEvent(frame, view.names);
  clearTimeout(view.waiting);
  if (text) {
    write(event, text);
    event.classList.add('is-on');
  } else { // la phrase précédente reste le temps d'être lue
    view.waiting = setTimeout(() => event.classList.remove('is-on'), isPlaying(view) ? 1600 : 0);
  }
}

/** La carte est posée : ce qui s'appuie sur les places des volumes (voisins, trace) les suit. */
function rest(view) {
  view.ticking = null;
  paint(view, view.now);
  paintWakes(view);
  view.sea.classList.remove('is-moving');
  closeCanvas(view);
  for (const [id, isle] of view.now.isles) for (const [item, [x, y]] of isle.form.at) view.centers.set(item, [isle.x + x + view.map.cell / 2, isle.y + y + view.map.cell / 2]);
  if (view.film) for (const item of view.itemOf.keys()) if (!view.film.frames[Math.round(view.at)].shown.has(item)) view.centers.delete(item);
  void view.onSettled();
}

function frameAt(view) {
  const low = Math.floor(view.at);
  const { frames } = view.film;
  return low >= frames.length - 1 ? frames.at(-1) : between(frames[low], frames[low + 1], view.at - low);
}

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

function tick(view, now) {
  if (!view.frame.isConnected) { // la Collection a été quittée
    dropTide(view);
    return;
  }
  const spent = Math.min(64, now - (view.clock ?? now));
  view.clock = now;
  const { playing, film } = view;
  if (view.passage) { // entrer dans une marée, changer de marée, en sortir
    const t = Math.min(1, (now - view.passage.start) / LEAVE);
    const to = film ? frameAt(view) : view.whole;
    view.now = between(view.passage.from, to, ease(t), { swift: view.itemOf.size > MANY });
    if (t >= 1) view.passage = null;
  } else if (film) {
    if (playing) {
      view.at = Math.min(film.frames.length - 1, view.at + spent / playing.paces[Math.floor(view.at)]);
      const year = Math.round(view.at);
      if (year !== view.goal) playing.onYear(film.years[year]);
      view.goal = year;
    } else {
      const left = view.goal - view.at;
      view.at = Math.abs(left) < 0.004 ? view.goal : view.at + left * (1 - Math.exp(-spent / CHASE));
    }
    view.now = frameAt(view);
  }
  const step = film ? Math.round(view.at) : 0;
  drawFrame(view, view.now, { wakes: view.passage ? [] : [...wakesOf(view, view.now).values()], step, islet: film ? ISLET : 0, time: now });
  if (film) {
    tell(view);
    if (playing && view.at >= film.frames.length - 1) playing.onEnd();
  }
  if (view.passage || (view.film && (view.playing || view.at !== view.goal))) view.ticking = requestAnimationFrame((time) => tick(view, time));
  else rest(view);
}

function run(view) {
  if (view.ticking) return;
  view.clock = null;
  partsOf(view);
  openCanvas(view);
  view.sea.classList.add('is-moving');
  view.ticking = requestAnimationFrame((time) => tick(view, time));
}

/** Le film d'une marée, gardé d'un dessin à l'autre (ctx.isles) tant que les volumes et les places sont les mêmes : une synchronisation ne le refait pas. */
function filmOf(view, items, mode) {
  const films = view.ctx.isles.films ??= new Map();
  const spots = view.map.islands.map(({ id, x, y }) => `${id} ${x} ${y}`).join('|');
  const known = films.get(mode);
  if (known?.spots === spots && known.items.length === items.length && known.items.every((item, index) => item === items[index])) return known.film;
  const film = { ...tideFilm(view.map, items, mode), mode };
  films.set(mode, { spots, items, film });
  return film;
}

/** Entre dans une marée (ou en change) ; la carte y glisse depuis ce qu'elle montre. */
export function startTide(view, items, mode) {
  if (view.film?.mode === mode) return;
  view.whole ??= wholeFrame(view.map);
  view.now ??= view.whole;
  view.names ??= new Map(view.map.islands.map(({ id, nom }) => [id, nom]));
  view.film = filmOf(view, items, mode);
  view.at = null;
  view.told = null;
  view.passage = { from: view.now, start: performance.now() };
  view.stage.hidden = false;
  view.sea.classList.add('is-tidal');
}

/** Va à l'année de rang index ; now : sans mouvement. */
export function goTo(view, index, { now = false } = {}) {
  view.goal = index;
  view.at ??= index;
  if (now || still()) {
    view.at = index;
    view.passage = null;
    view.now = view.film.frames[index];
    tell(view);
    rest(view);
    return;
  }
  run(view);
}

/** Sort de la marée : les îles retrouvent leur taille et leur place. */
export function leaveTide(view) {
  if (!view.film) return;
  view.film = null;
  clearTimeout(view.waiting);
  view.stage.hidden = true;
  view.sea.classList.remove('is-tidal');
  if (still()) {
    view.now = view.whole;
    rest(view);
    return;
  }
  view.passage = { from: view.now, start: performance.now() };
  run(view);
}

/** Déroule le film depuis le rang from ; onYear(année) à chaque année passée, onEnd() au bout. */
export function playTide(view, { from, onYear, onEnd }) {
  const count = view.film.frames.length;
  const pace = Math.min(SLOWEST, Math.max(QUICKEST, FILM / count));
  // une étape où presque rien n'arrive passe vite : le temps va aux étapes pleines
  const news = view.film.frames.map(({ isles }, index, frames) => [...isles].reduce((sum, [id, { form }]) => sum + Math.abs(form.count - (frames[index - 1]?.isles.get(id).form.count ?? 0)), 0));
  const usual = [...news].sort((a, b) => b - a)[Math.floor(count / 4)] || 1;
  const paces = news.map((_, index) => pace * (0.3 + 0.7 * Math.min(1, (news[index + 1] ?? usual) / usual)));
  const playing = { paces, onYear, onEnd };
  view.playing = playing;
  if (still()) { // une année après l'autre, sans glisser
    const step = (index) => {
      if (view.playing !== playing || !view.frame.isConnected) return;
      goTo(view, index, { now: true });
      onYear(view.film.years[index]);
      if (index + 1 < count) setTimeout(() => step(index + 1), Math.max(900, pace));
      else onEnd();
    };
    step(Math.round(from));
    return;
  }
  if (Math.abs(from - view.at) > 1) view.passage = { from: view.now, start: performance.now() }; // retour au début : la mer se retire
  view.at = from;
  view.goal = Math.round(from);
  onYear(view.film.years[view.goal]);
  run(view);
}
