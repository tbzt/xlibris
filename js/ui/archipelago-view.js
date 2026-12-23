// Vue « Archipel » de la Collection (S93, S94 ; docs/proposition-ressenti.md § 3 E). Une île par genre (par style pour un
// disque) ; les îles qui partagent un style ou un auteur se rapprochent et un trait les relie. La carte est plus grande que
// l'écran : on s'y promène dans un cadre (doigt, souris), on zoome sans la recalculer (deux doigts, Ctrl + molette, − et +),
// la boussole conduit à une île. En plan général, seuls les noms restent lisibles.
//
// La balade : le volume ouvert éclaire ses voisins de « Dériver », reliés à lui avec leur raison ; chaque volume ouvert
// laisse une trace, d'île en île. Le chemin n'est gardé que pendant la visite (ctx.isles, tenu par collection.js).
// Chaque case est un vrai bouton ; la même carte existe en liste, plus bas. Le dessin est le même pour les mêmes volumes.

import { SHORE, archipelago, driftFrom, linkReason } from '../drift.js';
import { stampsOf } from '../stamps.js';
import { describeItem } from '../spine.js';
import { countOf } from '../words.js';
import { coverImage, plate } from './cover.js';
import { el } from './dom.js';
import { toCloth } from '../style.js';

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

const cellFace = (item, ctx) => coverImage(item, { loading: 'lazy' })
  ?? plate('tile-plate', ctx.style === 'classique' ? ctx.colorOf(item) : toCloth(ctx.colorOf(item)), item.meta.titre, '');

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
  }, cellFace(item, ctx));
  button.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
  return button;
}

/** Une phrase pour une île : ce qui la relie aux autres, ou ce qui manque au rivage. */
function islandSentence(view, id) {
  const island = view.map.islands.find((entry) => entry.id === id);
  if (!island) return '';
  const head = `${island.nom}, ${countOf(island.cells.length, 'volume')}.`;
  if (island.nom === SHORE && !island.id) {
    return `${head} L'Entretien cherche le genre des livres et des disques qui ont un ISBN ou un EAN ; les autres se complètent dans « Modifier ».`;
  }
  const names = new Map(view.map.islands.map((entry) => [entry.id, entry.nom]));
  const linked = view.map.links.filter(({ a, b }) => a === id || b === id);
  if (!linked.length) return `${head} Aucun auteur ni style ne la relie à une autre île.`;
  const strongest = linked.slice(0, 3).map((link) => `à ${names.get(link.a === id ? link.b : link.a)} : ${linkReason(link)}`); // links : les plus forts d'abord
  const rest = linked.length - strongest.length;
  return `${head} Reliée ${strongest.join(' ; ')}${rest ? ` ; et à ${countOf(rest, 'autre île', 'autres îles')}` : ''}.`;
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
  const [mx, my] = [(frame.scrollLeft + ax) / before, (frame.scrollTop + ay) / before];
  view.zoom = zoom;
  ctx.isles.zoom = zoom;
  sizer.style.width = `${Math.ceil(map.width * zoom)}px`;
  sizer.style.height = `${Math.ceil(map.height * zoom)}px`;
  sea.style.transform = `scale(${zoom})`;
  sea.style.setProperty('--z', zoom);
  sea.classList.toggle('is-overview', map.cell * zoom < OVERVIEW);
  frame.scrollLeft = mx * zoom - ax;
  frame.scrollTop = my * zoom - ay;
  for (const button of view.zoomButtons) button.disabled = button.dataset.step > 0 ? zoom >= max - 0.001 : zoom <= min + 0.001;
}

/** Conduit le cadre au point (x, y) de la carte, centré. */
function glideTo(view, x, y, smooth = true) {
  const { frame, zoom } = view;
  const behavior = smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant';
  frame.scrollTo({ left: x * zoom - frame.clientWidth / 2, top: y * zoom - frame.clientHeight / 2, behavior });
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
    view.ctx.isles.left = frame.scrollLeft / view.zoom;
    view.ctx.isles.top = frame.scrollTop / view.zoom;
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
  view.says.textContent = id == null ? '' : islandSentence(view, id);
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
export function followArchipelago(container, id) {
  const view = views.get(container);
  if (!view) return;
  view.ctx = { ...view.ctx, selectedId: id };
  if (id && view.ctx.isles.focus != null) focusIsland(view, null); // un volume ouvert : la phrase de l'île laisse voir la carte
  const { trail } = view.ctx.isles;
  if (id && view.centers.has(id) && trail[trail.length - 1] !== id) {
    trail.push(id);
    if (trail.length > TRAIL_MAX) trail.splice(0, trail.length - TRAIL_MAX);
  }
  paintWalk(view, { glide: true });
}

// ——— Dessin ———

function listing(map, ctx) {
  return el('details', { className: 'isle-list' },
    el('summary', {}, 'La carte en liste'),
    ...map.islands.map(({ nom, cells }) => el('section', {},
      el('h3', {}, `${nom} `, el('span', { className: 'note' }, countOf(cells.length, 'volume'))),
      el('ul', {}, ...cells.map(({ item }) => el('li', {}, el('button', {
        type: 'button', className: 'isle-entry', onclick: () => ctx.onPick(item.id),
      }, describeItem(item))))))));
}

/**
 * Dessine l'archipel des volumes trouvés dans container. ctx : celui des autres vues (onPick, selectedId, colorOf, style,
 * all), plus isles : { zoom, left, top, trail, focus }, gardé par collection.js d'un dessin à l'autre.
 */
export function renderArchipelago(container, items, ctx) {
  views.get(container)?.watcher?.disconnect();
  const width = Math.max(280, Math.floor(container.clientWidth || container.parentElement?.clientWidth || 360));
  const map = archipelago(items, { minWidth: width });
  const view = { map, ctx, centers: new Map(), itemOf: new Map(items.map((item) => [item.id, item])), zoom: null };
  const half = map.cell / 2;
  for (const island of map.islands) for (const { item, x, y } of island.cells) view.centers.set(item.id, [island.x + x + half, island.y + y + half]);

  const shore = map.islands.find(({ id }) => id === '');
  const named = map.islands.length - (shore ? 1 : 0);
  const zoomButton = (step, label, sign) => el('button', {
    type: 'button', className: 'isle-zoom', 'aria-label': label, title: label, 'data-step': step,
    onclick: () => setZoom(view, view.zoom * (step > 0 ? ZOOM_STEP : 1 / ZOOM_STEP)),
  }, sign);
  view.zoomButtons = [zoomButton(-1, 'Éloigner', '−'), zoomButton(1, 'Rapprocher', '+')];
  const compass = el('select', {
    'aria-label': 'Aller à une île',
    onchange: ({ target }) => {
      const id = target.value;
      target.value = '';
      if (id === '*') {
        setZoom(view, 0);
        glideTo(view, map.width / 2, map.height / 2);
        return;
      }
      const island = map.islands.find((entry) => entry.id === id);
      if (!island) return;
      setZoom(view, Math.min(1.2, (view.frame.clientWidth - 24) / island.width, (view.frame.clientHeight - 24) / island.height));
      glideTo(view, island.x + island.width / 2, island.y + island.height / 2);
      focusIsland(view, id);
    },
  }, el('option', { value: '' }, 'Aller à…'), el('option', { value: '*' }, 'Toute la carte'),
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

  view.says = el('p', { className: 'isle-says', role: 'status' });
  const head = el('div', { className: 'isle-head' },
    el('p', { className: 'note' }, named
      ? `${countOf(named, 'île')}${shore ? `, et ${countOf(shore.cells.length, 'volume')} sans genre sur le rivage` : ''}. Les îles proches partagent un style ou un auteur ; touchez un nom pour savoir lequel.`
      : 'Aucun genre renseigné : tout est sur le rivage.',
    ...(shore ? [' ', el('a', { href: '#/inventaire' }, 'Compléter les genres')] : [])),
    el('div', { className: 'isle-tools' }, compass, el('span', { className: 'isle-zooms', role: 'group', 'aria-label': 'Zoom' }, ...view.zoomButtons), view.trailTools));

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
  view.sea = el('div', { className: 'isle-sea', role: 'group', 'aria-label': 'Archipel' },
    links,
    ...map.islands.map((island) => {
      const outline = svg('svg', { class: 'isle-shore', 'aria-hidden': 'true', width: island.width, height: island.height });
      outline.append(svg('path', { d: island.contour }));
      const name = el('button', {
        type: 'button', className: 'isle-name', 'aria-pressed': 'false', title: island.nom,
        onclick: () => focusIsland(view, ctx.isles.focus === island.id ? null : island.id),
        onmouseenter: () => focusIsland(view, island.id, { keep: false }),
        onmouseleave: () => focusIsland(view, ctx.isles.focus, { keep: false }),
      }, island.nom);
      const node = el('section', {
        className: `isle${island.id ? '' : ' is-shore'}`, 'data-island': island.id, 'aria-label': `${island.nom}, ${countOf(island.cells.length, 'volume')}`,
      }, outline, name, ...island.cells.map((entry) => cell(entry, map.cell, ctx)));
      node.style.cssText = `left:${island.x}px;top:${island.y}px;width:${island.width}px;height:${island.height}px`;
      return node;
    }),
    view.walk);
  view.sea.style.cssText = `width:${map.width}px;height:${map.height}px`;
  view.sizer = el('div', { className: 'isle-sizer' }, view.sea);
  view.frame = el('div', { className: 'isle-frame' }, view.sizer);
  container.replaceChildren(el('div', { className: 'archipelago' }, head, el('div', { className: 'isle-window' }, view.frame, view.says), listing(map, ctx)));
  views.set(container, view);

  walkable(view);
  const first = ctx.isles.zoom == null;
  setZoom(view, ctx.isles.zoom ?? 0, 0, 0); // première visite : toute la carte
  if (first) glideTo(view, map.width / 2, map.height / 2, false);
  else view.frame.scrollTo({ left: (ctx.isles.left ?? 0) * view.zoom, top: (ctx.isles.top ?? 0) * view.zoom, behavior: 'instant' });
  if (ctx.isles.focus != null && byId.has(ctx.isles.focus)) focusIsland(view, ctx.isles.focus);
  if (ctx.selectedId && view.centers.has(ctx.selectedId) && ctx.isles.trail[ctx.isles.trail.length - 1] !== ctx.selectedId) ctx.isles.trail.push(ctx.selectedId);
  paintWalk(view);

  if (typeof ResizeObserver === 'function') {
    view.watcher = new ResizeObserver(([entry]) => {
      if (Math.abs(entry.contentRect.width - width) > 40 && container.querySelector('.archipelago')) {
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
  views.delete(container);
}
