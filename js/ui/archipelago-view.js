// Vue « Archipel » de la Collection (S93, S94 ; docs/proposition-ressenti.md § 3 E). Une île par genre (par style pour un
// disque) ; les îles qui partagent un style ou un auteur se rapprochent et un trait les relie. La carte est plus grande que
// l'écran : on s'y promène dans un cadre (doigt, souris), on zoome sans la recalculer (deux doigts, Ctrl + molette, − et +),
// la boussole conduit à une île. En plan général, seuls les noms restent lisibles.
//
// La balade : le volume ouvert éclaire ses voisins de « Dériver », reliés à lui avec leur raison ; chaque volume ouvert
// laisse une trace, d'île en île. Le chemin n'est gardé que pendant la visite (ctx.isles, tenu par collection.js).
// S111 : la mer sous les îles et la côte qui avance (js/ui/coast-view.js) ; les places des îles se gardent (js/places.js).
// Chaque case est un vrai bouton ; la même carte existe en liste, plus bas. Le dessin est le même pour les mêmes volumes.

import { archipelago, driftFrom, isDense } from '../drift.js';
import { stampsOf } from '../stamps.js';
import { tideEvent } from '../tide-map.js';
import { TIDES, stepText, stepsOf, tideNotes, tideSentence, tideSteps } from '../tide.js';
import { describeItem } from '../spine.js';
import { countOf } from '../words.js';
import { newsOf, paintSea, playNews } from './coast-view.js';
import { coverImage, plate } from './cover.js';
import { el } from './dom.js';
import { salleOf, toCloth } from '../style.js';
import { dropTide, goTo, isPlaying, leaveTide, playTide, spotOf, startTide, stopPlaying, tidePlace, write } from './tide-view.js';

const SVG = 'http://www.w3.org/2000/svg';
const ZOOM_MAX = 2.5;
const ZOOM_STEP = 1.4;
const OVERVIEW = 22; // px à l'écran : une case plus petite et l'on passe au plan général
const TRAIL_MAX = 60;
const views = new WeakMap(); // conteneur → { map, ctx, frame, centers, islandOf, watcher, ... } (le dessin en cours)

const svg = (name, attributes = {}) => {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
};

const tint = (item, ctx) => (ctx.style === 'classique' ? ctx.colorOf(item) : toCloth(ctx.colorOf(item)));
const cellFace = (item, ctx) => coverImage(item, { loading: 'lazy' }) ?? plate('tile-plate', tint(item, ctx), item.meta.titre, '');

/** S104 : la salle (famille d'objets) la plus présente dans une île : sa couleur en cabinet, comme les bandes du Mur. */
function salleOfIsland(island) {
  const counts = new Map();
  for (const { item } of island.cells) counts.set(salleOf(item.type), (counts.get(salleOf(item.type)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'livres';
}

function cell({ item, x, y }, size, ctx) {
  const button = el('button', {
    type: 'button',
    className: `tile isle-cell${stampsOf(item).length ? ' is-lit' : ''}`,
    'aria-label': describeItem(item),
    'aria-expanded': String(item.id === ctx.selectedId),
    'aria-controls': 'record',
    'data-id': item.id,
    'data-possession': item.possession,
    title: item.meta.titre,
    onclick: () => ctx.onPick(item.id),
  }); // S202 : sa couverture vient de près seulement (dressCells)
  button.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;--c:${tint(item, ctx)}`; // S104 : sa teinte, en plan général
  return button;
}

// Même adresse que js/ui/range.js (rangeHref) : importé d'ici, ce module ferait cercle avec la Collection.
const rangeHref = (name) => `#/gamme?nom=${encodeURIComponent(name)}`;

/** S100, S102 : ce qu'est une île qui n'est pas un genre, en un mot ; null pour une île de genre ou de style. */
const kindOf = (island) => (island.gamme ? 'gamme' : island.categorie ? 'catégorie' : null);

/** Ce qu'est une île, en un mot ou deux, sous son nom ; '' pour une île de genre où rien n'est à dire. */
function islandKind(island) {
  if (!island.id) return '';
  if (island.gamme) return 'Gamme';
  if (island.categorie) return 'Catégorie, sans genre';
  if (island.parGenre) return island.parGenre === island.cells.length ? 'Rangés par genre : styles uniques' : `Dont ${island.parGenre} par genre : style unique`; // S103
  return '';
}

/**
 * S104 : l'île choisie, en panneau court plutôt qu'en phrase — son nom et son nombre, ce qu'elle est, ses trois voisines les
 * plus proches avec ce qui les relie (deux auteurs au plus, ou des styles), puis les liens utiles.
 */
function islandPanel(view, id) {
  const island = view.map.islands.find((entry) => entry.id === id);
  if (!island) return [];
  const kind = islandKind(island);
  const head = el('h3', { className: 'isle-panel-title' }, island.nom, ' ', el('span', { className: 'isle-panel-count' }, countOf(island.cells.length, 'volume')));
  const parts = [head, kind ? el('p', { className: 'isle-panel-kind' }, kind) : ''];
  if (!island.id) {
    parts.push(el('p', { className: 'isle-panel-more' }, el('a', { href: '#/entretien' }, 'Compléter les genres')));
    return parts;
  }
  const byId = new Map(view.map.islands.map((entry) => [entry.id, entry]));
  const linked = view.map.links.filter(({ a, b }) => a === id || b === id); // les plus forts d'abord
  const why = ({ styles, volumes, communs, auteurs }) => [
    ...auteurs.slice(0, 2).map(({ nom }) => nom),
    auteurs.length > 2 ? `+${auteurs.length - 2}` : '',
    styles ? countOf(styles, 'disque commun', 'disques communs') : '',
    volumes ? countOf(volumes, 'volume commun', 'volumes communs') : '',
    ...communs.slice(0, 2), // S118 : styles partagés
  ].filter(Boolean).join(', ');
  if (linked.length) {
    parts.push(el('ul', { className: 'isle-panel-links' }, ...linked.slice(0, 3).map((link) => {
      const other = byId.get(link.a === id ? link.b : link.a);
      return el('li', {}, el('button', { type: 'button', className: 'link', onclick: () => focusIsland(view, other.id) }, other.nom), el('span', {}, ` ${why(link)}`));
    })));
  }
  const more = [];
  if (linked.length > 3) more.push(el('span', { className: 'note' }, `+${countOf(linked.length - 3, 'île', 'îles')}`));
  if (!linked.length) more.push(el('span', { className: 'note' }, 'Reliée à aucune autre île'));
  if (island.gamme) more.push(el('a', { href: rangeHref(island.nom) }, 'Voir la gamme')); // S102 : l'écran de la gamme
  if (more.length) parts.push(el('p', { className: 'isle-panel-more' }, ...more.flatMap((node, index) => (index ? [' · ', node] : [node]))));
  return parts;
}

// ——— Promenade : zoom, déplacement, boussole ———

function zoomBounds(view) {
  const { frame, map } = view;
  const fit = Math.min(1, frame.clientWidth / map.width, frame.clientHeight / Math.max(1, map.height));
  return { min: Math.min(fit, 1), max: ZOOM_MAX };
}

/** Zoom à z, le point (ax, ay) du cadre restant sous le doigt ou la souris. */
function setZoom(view, wanted, ax = view.frame.clientWidth / 2, ay = view.frame.clientHeight / 2) {
  const { frame, sizer, sea, map, ctx } = view;
  const { min, max } = zoomBounds(view);
  const zoom = Math.min(max, Math.max(min, wanted || min));
  const before = view.zoom ?? zoom;
  const [ox, oy] = view.offset ?? [0, 0];
  const [mx, my] = [(frame.scrollLeft + ax - ox) / before, (frame.scrollTop + ay - oy) / before];
  view.zoom = zoom;
  ctx.isles.zoom = zoom;
  // S111 : la mer remplit le cadre ; une carte plus petite que lui y flotte, centrée.
  const fill = (inner, outer) => (inner <= outer + 1 ? outer : Math.ceil(inner));
  const [wide, tall] = [fill(map.width * zoom, frame.clientWidth), fill(map.height * zoom, frame.clientHeight)];
  sizer.style.width = `${wide}px`;
  sizer.style.height = `${tall}px`;
  view.offset = [Math.max(0, (wide - map.width * zoom) / 2), Math.max(0, (tall - map.height * zoom) / 2)];
  sea.style.left = `${view.offset[0]}px`;
  sea.style.top = `${view.offset[1]}px`;
  sea.style.transform = `scale(${zoom})`;
  sea.style.setProperty('--z', zoom);
  sea.classList.toggle('is-overview', map.cell * zoom < OVERVIEW);
  if (sea.isConnected) dressCells(view);
  frame.scrollLeft = mx * zoom + view.offset[0] - ax;
  frame.scrollTop = my * zoom + view.offset[1] - ay;
  for (const button of view.zoomButtons) button.disabled = button.dataset.step > 0 ? zoom >= max - 0.001 : zoom <= min + 0.001;
  if (Math.abs(zoom - (view.quietAt ?? 0)) > 0.001) { // S100 : les noms se replacent quand le geste s'arrête
    clearTimeout(view.quietTimer);
    view.quietTimer = setTimeout(() => { if (!view.canvas) quietNames(view); }, 120);
  }
}

/**
 * S100 (revue n° 5, P4) : un nom par île tant qu'il ne recouvre pas un autre, les plus grandes îles d'abord (l'île choisie
 * avant tout). Les autres s'effacent, sans quitter l'ordre du clavier : ils reparaissent au focus et au survol de leur île.
 */
function quietNames(view) {
  if (!view.frame.isConnected) return;
  view.quietAt = view.zoom;
  const names = [...view.sea.querySelectorAll('.isle-name')];
  const pressed = names.filter((name) => name.getAttribute('aria-pressed') === 'true');
  const kept = [];
  const PAD = 3;
  for (const name of names) name.classList.remove('is-quiet');
  const seen = names.filter((name) => !name.closest('.isle').classList.contains('is-ebb')); // S201 : une île sous l'eau ne cache aucun nom
  const boxes = new Map(seen.map((name) => [name, name.getBoundingClientRect()])); // toutes les mesures d'abord, puis les classes
  for (const name of [...pressed, ...seen.filter((one) => !pressed.includes(one))]) { // ordre de la carte : la plus peuplée d'abord
    const box = boxes.get(name);
    if (!box) continue;
    const clash = kept.some((other) => box.left < other.right + PAD && other.left < box.right + PAD && box.top < other.bottom + PAD && other.top < box.bottom + PAD);
    if (clash) name.classList.add('is-quiet');
    else kept.push(box);
  }
}

/**
 * S202 : les couvertures, de près seulement, pour les cases du cadre et de ses abords. En plan général on n'en voit aucune, et les
 * charger toutes figeait le téléphone : chaque image arrivée fait recalculer la page.
 */
function dressCells(view) {
  if (view.sea.classList.contains('is-overview')) {
    view.dresser?.disconnect();
    view.dresser = null;
    return;
  }
  if (view.dresser) return;
  const dress = (cell) => { if (!cell.firstChild) cell.append(cellFace(view.itemOf.get(cell.dataset.id), view.ctx)); };
  const bare = [...view.sea.querySelectorAll('.isle-cell:empty')];
  if (typeof IntersectionObserver !== 'function') {
    bare.forEach(dress);
    return;
  }
  view.dresser = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      view.dresser?.unobserve(target);
      dress(target);
    }
  }, { root: view.frame, rootMargin: '160px' });
  for (const cell of bare) view.dresser.observe(cell);
}

/** Conduit le cadre au point (x, y) de la carte, centré. */
function glideTo(view, x, y, smooth = true) {
  const { frame, zoom, offset: [ox, oy] } = view;
  const behavior = smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant';
  frame.scrollTo({ left: x * zoom + ox - frame.clientWidth / 2, top: y * zoom + oy - frame.clientHeight / 2, behavior });
}

function walkable(view) {
  const { frame } = view;
  // Souris : on attrape la mer et on la tire. Le doigt fait défiler nativement.
  let grab = null;
  frame.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('button, a, select')) return;
    grab = { x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop };
    frame.classList.add('is-grabbing');
    frame.setPointerCapture(event.pointerId);
  });
  frame.addEventListener('pointermove', (event) => {
    if (!grab) return;
    frame.scrollLeft = grab.left - (event.clientX - grab.x);
    frame.scrollTop = grab.top - (event.clientY - grab.y);
  });
  const release = () => {
    grab = null;
    frame.classList.remove('is-grabbing');
  };
  frame.addEventListener('pointerup', release);
  frame.addEventListener('pointercancel', release);
  // S202 : pendant une marée, la carte vue est une image ; la toucher l'arrête, et ses volumes redeviennent des boutons.
  frame.addEventListener('click', (event) => {
    if (!view.canvas) return;
    event.preventDefault();
    event.stopPropagation();
    stopTide(view);
  }, true);
  // Deux doigts : zoom continu autour du milieu des doigts ; la page ne zoome pas.
  let pinch = null;
  const spread = ([one, two]) => Math.hypot(one.clientX - two.clientX, one.clientY - two.clientY);
  const middle = ([one, two]) => {
    const box = frame.getBoundingClientRect();
    return [(one.clientX + two.clientX) / 2 - box.left, (one.clientY + two.clientY) / 2 - box.top];
  };
  frame.addEventListener('touchstart', (event) => {
    if (event.touches.length === 2) pinch = { distance: spread(event.touches), zoom: view.zoom };
  }, { passive: true });
  frame.addEventListener('touchmove', (event) => {
    if (!pinch || event.touches.length !== 2) return;
    event.preventDefault();
    setZoom(view, pinch.zoom * (spread(event.touches) / pinch.distance), ...middle(event.touches));
  }, { passive: false });
  frame.addEventListener('touchend', (event) => { if (event.touches.length < 2) pinch = null; });
  // Ctrl + molette (et le pincement d'un pavé tactile, que Chrome traduit ainsi).
  frame.addEventListener('wheel', (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const box = frame.getBoundingClientRect();
    setZoom(view, view.zoom * Math.exp(-event.deltaY * 0.0025), event.clientX - box.left, event.clientY - box.top);
  }, { passive: false });
  frame.addEventListener('scroll', () => {
    view.ctx.isles.left = (frame.scrollLeft - view.offset[0]) / view.zoom;
    view.ctx.isles.top = (frame.scrollTop - view.offset[1]) / view.zoom;
  }, { passive: true });
}

// ——— Îles reliées ———

function focusIsland(view, id, { keep = true } = {}) {
  if (keep) view.ctx.isles.focus = id;
  const linked = new Set(view.map.links.filter(({ a, b }) => a === id || b === id).flatMap(({ a, b }) => [a, b]));
  for (const node of view.sea.querySelectorAll('.isle')) {
    node.classList.toggle('is-focus', node.dataset.island === id);
    node.classList.toggle('is-linked', id != null && node.dataset.island !== id && linked.has(node.dataset.island));
  }
  for (const line of view.sea.querySelectorAll('.isle-links line')) line.classList.toggle('is-lit', id != null && (line.dataset.a === id || line.dataset.b === id));
  for (const button of view.sea.querySelectorAll('.isle-name')) button.setAttribute('aria-pressed', String(button.closest('.isle').dataset.island === view.ctx.isles.focus));
  view.says.replaceChildren(...(id == null ? [] : islandPanel(view, id)));
  if (keep && view.quietAt != null) quietNames(view); // l'île choisie garde son nom
}

// ——— La balade : voisins et trace ———

function paintWalk(view, { glide = false } = {}) {
  const { ctx, centers, walk, sea } = view;
  const id = ctx.selectedId;
  walk.replaceChildren();
  for (const node of sea.querySelectorAll('.isle-cell.is-here, .isle-cell.is-neighbour')) {
    node.classList.remove('is-here', 'is-neighbour');
    delete node.dataset.reason;
    node.setAttribute('aria-label', describeItem(view.itemOf.get(node.dataset.id)));
  }
  const trail = ctx.isles.trail.filter((step) => centers.has(step));
  if (trail.length > 1) {
    walk.append(svg('polyline', { class: 'isle-trail', points: trail.map((step) => centers.get(step).join(',')).join(' ') }));
    for (const step of trail.slice(0, -1)) {
      const [x, y] = centers.get(step);
      walk.append(svg('circle', { class: 'isle-step', cx: x, cy: y, r: 5 }));
    }
  }
  view.trailTools.hidden = ctx.isles.trail.length < 2;
  view.trailCount.textContent = `Chemin : ${countOf(ctx.isles.trail.length, 'volume')}`;
  if (!id || !centers.has(id)) return;
  const here = sea.querySelector(`.isle-cell[data-id="${CSS.escape(id)}"]`);
  here?.classList.add('is-here');
  const item = view.itemOf.get(id);
  const { voisins } = driftFrom(item, ctx.all ?? [...view.itemOf.values()]);
  const [hx, hy] = centers.get(id);
  for (const { item: other, raison } of voisins) {
    const node = sea.querySelector(`.isle-cell[data-id="${CSS.escape(other.id)}"]`);
    if (!node) continue; // hors de la recherche en cours
    node.classList.add('is-neighbour');
    node.dataset.reason = raison;
    node.setAttribute('aria-label', `${describeItem(other)}. Voisin : ${raison}`);
    const [x, y] = centers.get(other.id);
    walk.append(svg('line', { class: 'isle-near', x1: hx, y1: hy, x2: x, y2: y }));
  }
  if (glide) {
    const box = view.frame.getBoundingClientRect();
    const spot = here?.getBoundingClientRect();
    if (!spot || spot.left < box.left || spot.right > box.right || spot.top < box.top || spot.bottom > box.bottom) glideTo(view, hx, hy);
  }
}

/** Le volume ouvert a changé (fiche, « Dériver », Échap) : voisins éclairés, un pas de plus sur le chemin. */
/**
 * S99 (revue n° 5, P12) : « Voir dans l'archipel » depuis la fiche. La carte se rapproche jusqu'à lire les cases et se
 * centre sur le volume ; s'il n'est pas sur la carte (recherche en cours, wishlist), la carte le dit. → true s'il y est.
 */
export function revealOnMap(container, id) {
  const view = views.get(container);
  if (!view) return false;
  delete view.ctx.isles.reveal;
  if (!view.centers.has(id)) {
    if (view.ctx.isles.focus != null) focusIsland(view, null);
    view.says.textContent = view.film && view.itemOf.has(id) ? 'Sous l\'eau : cette marée ne le découvre pas à l\'année choisie.' : 'Hors de la carte : la recherche ou les filtres en cours l\'écartent.';
    view.frame.scrollIntoView({ block: 'nearest' });
    return false;
  }
  const [x, y] = view.centers.get(id);
  setZoom(view, Math.max(view.zoom, 1));
  glideTo(view, x, y, false);
  view.frame.scrollIntoView({ block: 'nearest' });
  return true;
}

export function followArchipelago(container, id) {
  const view = views.get(container);
  if (!view) return;
  view.ctx = { ...view.ctx, selectedId: id };
  if (id && view.ctx.isles.focus != null) focusIsland(view, null); // un volume ouvert : le panneau de l'île laisse voir la carte
  const { trail } = view.ctx.isles;
  if (id && view.centers.has(id) && trail[trail.length - 1] !== id) {
    trail.push(id);
    if (trail.length > TRAIL_MAX) trail.splice(0, trail.length - TRAIL_MAX);
  }
  paintWalk(view, { glide: true });
}

// ——— Les marées (S96 ; le mouvement : js/ui/tide-view.js, S201) ———

function stopTide(view) {
  stopPlaying(view);
  if (view.tide) {
    view.tide.play.textContent = 'Faire défiler';
    view.tide.play.setAttribute('aria-pressed', 'false');
    if (view.film) {
      const items = [...view.itemOf.values()];
      tellTide(view, items, view.film.undated);
    }
  }
}

/** Les volumes de chaque année, en barres au-dessus du curseur : on voit où la marée monte. */
function tideGauge(view, years, mode) {
  const counts = new Map(years.map((year) => [year, 0]));
  for (const item of view.itemOf.values()) for (const year of stepsOf(item, mode, years[0])) counts.set(year, counts.get(year) + 1);
  const most = Math.max(...counts.values());
  return years.map((year) => {
    const bar = el('span', { 'data-year': year });
    bar.style.height = `${Math.max(8, Math.round((Math.sqrt(counts.get(year)) / Math.sqrt(most)) * 100))}%`;
    return bar;
  });
}

/** Mène la carte à l'année choisie ; sans marée, à la carte entière. fresh : carte tout juste dessinée, sans mouvement. */
function applyTide(view, { fresh = false } = {}) {
  const { ctx, tide } = view;
  const { mode } = ctx.isles.tide;
  const items = [...view.itemOf.values()];
  const { steps: years, undated } = mode ? tideSteps(items, mode) : { steps: [], undated: 0 };
  tide.slider.hidden = !mode || !years.length;
  tide.play.hidden = !mode || years.length < 2;
  tide.year.hidden = !mode || !years.length;
  tide.gauge.hidden = !mode || years.length < 2;
  if (!mode || !years.length) {
    leaveTide(view);
    tide.says.textContent = mode ? 'Aucun volume daté pour cette marée.' : '';
    return;
  }
  if (!years.includes(ctx.isles.tide.year)) ctx.isles.tide.year = years.at(-1);
  const { year } = ctx.isles.tide;
  tide.slider.max = String(years.length - 1);
  if (tide.gauge.dataset.mode !== mode) {
    tide.gauge.dataset.mode = mode;
    tide.gauge.replaceChildren(...tideGauge(view, years, mode));
  }
  startTide(view, items, mode);
  goTo(view, years.indexOf(year), { now: fresh });
  tellTide(view, items, undated);
}

/** Le curseur, l'année et sa phrase, d'après l'année choisie. */
function tellTide(view, items, undated) {
  const { ctx, tide, film } = view;
  const { mode, year } = ctx.isles.tide;
  const frame = film.frames[film.years.indexOf(year)];
  tide.slider.value = String(film.years.indexOf(year));
  tide.slider.setAttribute('aria-valuetext', stepText(year));
  write(tide.year, stepText(year, true));
  for (const bar of tide.gauge.children) bar.classList.toggle('is-past', mode === 'lectures' ? bar.dataset.year === String(year) : bar.dataset.year <= String(year));
  const islands = [...frame.isles.values()].filter(({ alpha }) => alpha).length;
  if (isPlaying(view)) return; // S202 : la phrase s'écrit à l'arrêt ; la changer à chaque étape coûtait une image entière
  const notes = [tideSentence(mode, year, frame.shown.size, islands)];
  const event = tideEvent(frame, view.names);
  if (event) notes.push(`${event}.`);
  notes.push(...tideNotes(items, mode, year)); // S99 : ce que la marée montre vraiment
  if (undated) notes.push(`${countOf(undated, 'volume')} sans date ${undated > 1 ? 'restent' : 'reste'} hors de la marée.`);
  write(tide.says, notes.join(' '));
}

/** S201 : choisir une marée la fait monter aussitôt ; son dernier état ressemble à la carte entière. */
function launchTide(view) {
  const { tide } = view.ctx.isles;
  if (!tide.launch) return;
  tide.launch = false;
  if (view.film?.frames.length > 1 && !isPlaying(view) && !matchMedia('(prefers-reduced-motion: reduce)').matches) view.tide.play.click();
}

/** narrow (S127) : sur téléphone, les marées sont repliées sous un mot, qui dit celle en cours ; la carte remonte d'autant. */
function tideControls(view, narrow) {
  const { ctx } = view;
  const heading = el('summary', {});
  const nameTide = () => { heading.textContent = ctx.isles.tide.mode ? `Marée : ${TIDES[ctx.isles.tide.mode].toLowerCase()}` : 'Marées'; };
  nameTide();
  // S104 : des mots, comme « Rayon · Univers · Genre » ailleurs, plutôt qu'une liste déroulante
  const mode = el('div', { className: 'choices segmented isle-tide-modes', role: 'group', 'aria-label': 'Marée' },
    ...[['', 'Sans marée'], ...Object.entries(TIDES)].map(([value, label]) => el('button', {
      type: 'button', 'data-tide': value, 'aria-pressed': String((ctx.isles.tide.mode ?? '') === value),
      onclick: () => {
        stopTide(view);
        ctx.isles.tide = { mode: value || null, year: null };
        for (const button of mode.children) button.setAttribute('aria-pressed', String(button.dataset.tide === value));
        nameTide();
        ctx.isles.tide.launch = Boolean(value);
        // S204 : le choix se voit d'abord, puis la marée se calcule (jusqu'à une seconde sur un téléphone)
        requestAnimationFrame(() => setTimeout(() => {
          if (!view.frame.isConnected || (ctx.isles.tide.mode ?? '') !== value) return;
          applyTide(view);
          launchTide(view);
        }));
      },
    }, label)));
  const yearsNow = () => tideSteps([...view.itemOf.values()], ctx.isles.tide.mode).steps;
  const slider = el('input', {
    type: 'range', min: '0', max: '0', step: '1', 'aria-label': 'Date',
    oninput: ({ target }) => {
      stopTide(view);
      ctx.isles.tide.year = yearsNow()[Number(target.value)];
      applyTide(view);
    },
  });
  const play = el('button', {
    type: 'button', className: 'link', 'aria-pressed': 'false',
    onclick: () => {
      if (isPlaying(view)) {
        stopTide(view);
        return;
      }
      const items = [...view.itemOf.values()];
      const { steps: years, undated } = tideSteps(items, ctx.isles.tide.mode);
      play.textContent = 'Arrêter';
      play.setAttribute('aria-pressed', 'true');
      playTide(view, {
        from: view.resume ?? (ctx.isles.tide.year === years.at(-1) ? 0 : years.indexOf(ctx.isles.tide.year)), // au bout : on repart du début
        onYear: (year) => {
          ctx.isles.tide.year = year;
          tellTide(view, items, undated);
        },
        onEnd: () => stopTide(view),
      });
    },
  }, 'Faire défiler');
  const year = el('output', { className: 'isle-tide-year' });
  const says = el('p', { className: 'note isle-tide-says' });
  const gauge = el('div', { className: 'isle-tide-gauge', 'aria-hidden': 'true' });
  view.tide = { mode, slider, play, year, says, gauge };
  const controls = [mode, el('div', { className: 'isle-tide-row' }, year, el('div', { className: 'isle-tide-scale' }, gauge, slider), play)]; // S201 : la phrase se lit sous la carte, qui reste près du curseur
  if (!narrow) return el('div', { className: 'isle-tide' }, ...controls);
  return el('details', { className: 'isle-tide', open: ctx.isles.tideOpen ?? Boolean(ctx.isles.tide.mode), ontoggle: ({ target }) => { ctx.isles.tideOpen = target.open; } },
    heading, el('div', { className: 'isle-tide' }, ...controls));
}

// ——— Dessin ———

function listing(map, ctx) {
  return el('details', { className: 'isle-list' },
    el('summary', {}, 'La carte en liste'),
    ...map.islands.map((island) => el('section', {},
      el('h3', {}, `${island.nom} `, el('span', { className: 'note' }, `${kindOf(island) ? `${kindOf(island)}, ` : ''}${countOf(island.cells.length, 'volume')}`)),
      el('ul', {}, ...island.cells.map(({ item }) => el('li', {}, el('button', {
        type: 'button', className: 'isle-entry', onclick: () => ctx.onPick(item.id),
      }, describeItem(item))))))));
}

/**
 * Dessine l'archipel des volumes trouvés dans container. ctx : celui des autres vues (onPick, selectedId, colorOf, style,
 * all), plus isles : { zoom, left, top, trail, focus }, gardé par collection.js d'un dessin à l'autre.
 * S111 : whole (la carte entière, sans filtre), places (connues ; null : aucune ; undefined : pas encore lues), onPlaces
 * (places à enregistrer), library et home (tous les volumes sur l'étagère). Sans eux, la carte est calculée et rien n'est gardé.
 */
export function renderArchipelago(container, items, ctx) {
  views.get(container)?.watcher?.disconnect();
  views.get(container)?.dresser?.disconnect();
  const resume = tidePlace(views.get(container)); // S203 : une synchronisation redessine la carte ; la marée en cours continue
  if (views.get(container)) dropTide(views.get(container));
  ctx.isles.tide ??= { mode: null, year: null };
  const width = Math.max(280, Math.floor(container.clientWidth || container.parentElement?.clientWidth || 360));
  // Un filtre garde les îles à leur place ; il n'enregistre rien.
  const places = ctx.places ?? (ctx.whole === false && ctx.home?.length ? archipelago(ctx.home, { minWidth: width }).arrangement.entry : null);
  const map = archipelago(items, { minWidth: width, places });
  const keeps = Boolean(ctx.whole && ctx.library && ctx.places !== undefined); // places lues : la carte peut s'enregistrer
  const view = { map, ctx, centers: new Map(), itemOf: new Map(items.map((item) => [item.id, item])), zoom: null };
  const half = map.cell / 2;
  for (const island of map.islands) for (const { item, x, y } of island.cells) view.centers.set(item.id, [island.x + x + half, island.y + y + half]);

  const shore = map.islands.find(({ id }) => id === '');
  // S100 (P5) : quand presque toutes les îles se touchent, les traits ne disent plus rien ; ils n'apparaissent qu'autour de
  // l'île choisie ou survolée.
  const dense = isDense(map);
  const zoomButton = (step, label, sign) => el('button', {
    type: 'button', className: 'isle-zoom', 'aria-label': label, title: label, 'data-step': step,
    onclick: () => setZoom(view, view.zoom * (step > 0 ? ZOOM_STEP : 1 / ZOOM_STEP)),
  }, sign);
  view.zoomButtons = [zoomButton(-1, 'Éloigner', '−'), zoomButton(1, 'Rapprocher', '+')];
  const whole = el('button', {
    type: 'button', className: 'isle-zoom isle-whole',
    onclick: () => {
      setZoom(view, 0);
      glideTo(view, map.width / 2, map.height / 2);
    },
  }, 'Toute la carte');
  const compass = el('select', {
    'aria-label': 'Aller à une île',
    onchange: ({ target }) => {
      const id = target.value;
      target.value = '';
      const island = map.islands.find((entry) => entry.id === id);
      if (!island) return;
      setZoom(view, Math.min(1.2, (view.frame.clientWidth - 24) / island.width, (view.frame.clientHeight - 24) / island.height));
      glideTo(view, ...spotOf(view, island)); // S201 : où elle est à cette marée
      focusIsland(view, id);
    },
  }, el('option', { value: '' }, width < 640 ? 'Île…' : 'Aller à une île'),
  ...[...map.islands].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(({ id, nom, cells }) => el('option', { value: id }, `${nom} (${cells.length})`)));

  view.trailCount = el('span', { className: 'note' });
  view.trailTools = el('span', { className: 'isle-trail-tools', hidden: true },
    view.trailCount,
    el('button', {
      type: 'button', className: 'link',
      onclick: () => {
        const [first] = ctx.isles.trail;
        ctx.isles.trail.splice(0, ctx.isles.trail.length, first);
        if (first && first !== view.ctx.selectedId) ctx.onPick(first);
        else paintWalk(view);
        if (first && view.centers.has(first)) glideTo(view, ...view.centers.get(first));
      },
    }, 'Revenir au départ'),
    el('button', {
      type: 'button', className: 'link',
      onclick: () => {
        ctx.isles.trail.splice(0, ctx.isles.trail.length, ...(view.ctx.selectedId ? [view.ctx.selectedId] : []));
        paintWalk(view);
      },
    }, 'Effacer le chemin'));

  if (keeps) {
    const news = newsOf(map, ctx.library, !ctx.isles.visited);
    ctx.isles.visited = true;
    if (news) ctx.isles.news = news;
  }
  view.says = el('div', { className: 'isle-says', 'aria-live': 'polite' });
  // S104 : un titre comme ceux des rayons, sans paragraphe ; ce que l'on peut faire se voit en le faisant.
  const islandCount = map.islands.filter(({ id }) => id).length;
  const head = el('div', { className: 'isle-head' },
    el('div', { className: 'isle-title' },
      el('h2', {}, 'Archipel'),
      el('span', { className: 'isle-total' }, islandCount.toLocaleString('fr'), el('span', { className: 'visually-hidden' }, ` île${islandCount > 1 ? 's' : ''}`))),
    shore ? el('p', { className: 'note' }, `${countOf(shore.cells.length, 'livre')} sans genre, sur le rivage. `, el('a', { href: '#/entretien' }, 'Compléter les genres')) : '',
    el('div', { className: 'isle-tools' }, compass, el('span', { className: 'choices segmented isle-zooms', role: 'group', 'aria-label': 'Zoom' }, ...view.zoomButtons, whole), view.trailTools),
    tideControls(view, width < 640),
    ctx.isles.news?.text ? el('p', { className: 'note isle-news', role: 'status' }, ctx.isles.news.text) : '');

  const links = svg('svg', { class: 'isle-links', 'aria-hidden': 'true', width: map.width, height: map.height });
  const byId = new Map(map.islands.map((island) => [island.id, island]));
  for (const { a, b, poids } of map.links) {
    const [one, two] = [byId.get(a), byId.get(b)];
    links.append(svg('line', {
      x1: one.x + one.width / 2, y1: one.y + one.height / 2, x2: two.x + two.width / 2, y2: two.y + two.height / 2,
      'stroke-width': Math.min(6, 1.5 + Math.log2(poids)), 'data-a': a, 'data-b': b,
    }));
  }
  view.walk = svg('svg', { class: 'isle-walk', 'aria-hidden': 'true', width: map.width, height: map.height });
  view.sea = el('div', { className: `isle-sea${dense ? ' is-dense' : ''}`, role: 'group', 'aria-label': 'Archipel' },
    links,
    ...map.islands.map((island) => {
      const outline = svg('svg', { class: 'isle-shore', 'aria-hidden': 'true', width: island.width, height: island.height });
      outline.append(svg('path', { d: island.contour }));
      const name = el('button', {
        type: 'button', className: `isle-name${kindOf(island) ? ' is-category' : ''}`, 'aria-pressed': 'false',
        title: kindOf(island) ? `${island.nom} : ${kindOf(island)}, faute de genre` : island.nom,
        'aria-label': kindOf(island) ? `${island.nom}, ${kindOf(island)}` : island.nom,
        onclick: () => focusIsland(view, ctx.isles.focus === island.id ? null : island.id),
        onmouseenter: () => focusIsland(view, island.id, { keep: false }),
        onmouseleave: () => focusIsland(view, ctx.isles.focus, { keep: false }),
      }, island.nom);
      const node = el('section', {
        className: `isle${island.id ? '' : ' is-shore'}`, 'data-island': island.id, ...(island.id ? { 'data-salle': salleOfIsland(island) } : {}), 'aria-label': `${island.nom}${kindOf(island) ? `, ${kindOf(island)}` : ''}, ${countOf(island.cells.length, 'volume')}`,
      }, outline, name, ...island.cells.map((entry) => cell(entry, map.cell, ctx)));
      node.style.cssText = `left:${island.x}px;top:${island.y}px;width:${island.width}px;height:${island.height}px`;
      return node;
    }),
    view.walk);
  view.sea.style.cssText = `width:${map.width}px;height:${map.height}px`;
  view.sizer = el('div', { className: 'isle-sizer' }, view.sea);
  view.frame = el('div', { className: 'isle-frame' }, view.sizer);
  view.stage = el('div', { className: 'isle-stage', 'aria-hidden': 'true', hidden: true }, el('span', { className: 'isle-stage-year' }), el('span', { className: 'isle-stage-event' }));
  view.onSettled = () => { // les îles se sont posées : noms, voisins et trace les rejoignent
    quietNames(view);
    paintWalk(view);
  };
  container.replaceChildren(el('div', { className: 'archipelago' }, head, el('div', { className: 'isle-window' }, view.frame, view.says, view.stage), view.tide.says, listing(map, ctx)));
  views.set(container, view);

  walkable(view);
  const first = ctx.isles.zoom == null;
  setZoom(view, ctx.isles.zoom ?? 0, 0, 0); // première visite : toute la carte
  const { min } = zoomBounds(view);
  paintSea(view, Math.max(0, view.frame.clientWidth / min - map.width, view.frame.clientHeight / min - map.height) / 2);
  if (first) glideTo(view, map.width / 2, map.height / 2, false);
  else view.frame.scrollTo({ left: (ctx.isles.left ?? 0) * view.zoom + view.offset[0], top: (ctx.isles.top ?? 0) * view.zoom + view.offset[1], behavior: 'instant' });
  if (ctx.isles.focus != null && byId.has(ctx.isles.focus)) focusIsland(view, ctx.isles.focus);
  if (ctx.selectedId && view.centers.has(ctx.selectedId) && ctx.isles.trail[ctx.isles.trail.length - 1] !== ctx.selectedId) ctx.isles.trail.push(ctx.selectedId);
  paintWalk(view);
  applyTide(view, { fresh: true });
  if (resume != null && ctx.isles.reveal == null && view.film && resume < view.film.frames.length - 1) {
    view.resume = resume;
    view.tide.play.click();
    view.resume = null;
  }
  launchTide(view); // la carte a été redessinée entre le choix et le départ
  if (ctx.isles.reveal != null) revealOnMap(container, ctx.isles.reveal); // S99 : venu de « Voir dans l'archipel »
  clearTimeout(view.quietTimer);
  quietNames(view);
  if (ctx.isles.news && ctx.whole && !view.film) playNews(view, ctx.isles.news);
  if (keeps && map.arrangement.changed) queueMicrotask(() => ctx.onPlaces(map.arrangement.entry)); // après le dessin : enregistrer prévient les écrans

  if (typeof ResizeObserver === 'function') {
    view.watcher = new ResizeObserver(([entry]) => {
      if (Math.abs(entry.contentRect.width - width) > 40 && container.isConnected && container.querySelector('.archipelago')) {
        view.watcher.disconnect();
        renderArchipelago(container, items, view.ctx);
      }
    });
    view.watcher.observe(container);
  }
}

/** La vue a changé : plus d'observation de largeur. */
export function leaveArchipelago(container) {
  views.get(container)?.watcher?.disconnect();
  views.get(container)?.dresser?.disconnect();
  if (views.get(container)) dropTide(views.get(container));
  views.delete(container);
}
