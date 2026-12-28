// La scène de la carte culturelle (S150) : les noms, les traits, le regard. On la déplace au doigt ou à la souris, on s'en approche à
// deux doigts, avec Ctrl + molette ou les boutons ; plus on s'approche, plus de noms s'écrivent. Au clavier, un seul arrêt de tabulation,
// puis les flèches. Un nom déjà là quand la carte change va à sa nouvelle place au lieu de disparaître.
//
// Elle ne sait rien des volumes : culture-map.js lui donne des formes prêtes et des places, et apprend ce qui est touché.

import { fitView, nextToward, placeLabels } from '../map-layout.js';
import { el } from './dom.js';

const SVG = 'http://www.w3.org/2000/svg';
const TOUCH = 22; // px : largeur sensible d'un trait, bien plus fin à l'œil
const DRAG = 6; // px : en deçà, c'est un toucher
const TRAVEL = 620; // ms
const CLOSER = 5; // fois la vue d'ensemble, au plus près
const STEP = 1.5;
const EDGE = 14; // px : aucune étiquette ne touche le cadre
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const ease = (t) => 1 - (1 - t) ** 3;
const mix = (from, to, t) => from + (to - from) * t;

/** Tracé d'un trait : tendu (Cabinet), arqué comme sur une carte ancienne (Classique), fil qui pend (Rayonnage). */
const BENDS = {
  cabinet: (a, b) => `M${a.x} ${a.y}L${b.x} ${b.y}`,
  classique: (a, b) => `M${a.x} ${a.y}Q${(a.x + b.x) / 2 + (b.y - a.y) * 0.14} ${(a.y + b.y) / 2 - (b.x - a.x) * 0.14} ${b.x} ${b.y}`,
  rayonnage: (a, b) => `M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + Math.min(40, Math.abs(b.x - a.x) * 0.22)} ${b.x} ${b.y}`,
};

/** onPick(id), onLink(link), onSettle({ hidden }) : nombre de noms sans étiquette au zoom courant. */
export function createStage({ onPick, onLink, onSettle }) {
  const lines = document.createElementNS(SVG, 'svg');
  lines.setAttribute('aria-hidden', 'true');
  const names = el('div', { className: 'culture-names' });
  const canvas = el('div', { className: 'culture-canvas', role: 'group', 'aria-label': 'Carte. Les flèches vont d\'un nom à l\'autre, plus et moins changent le zoom.' }, lines, names);
  const nodes = new Map(); // id → { id, button, label, x, y (place dans la carte), at (place affichée), half, width, height }
  let strokes = [];
  let order = []; // du plus important au moins important
  let forced = new Set();
  let arrange = null;
  let look = { k: 1, x: 0, y: 0 };
  let aim = look; // regard où la carte arrive ; look : celui de l'instant
  let whole = 1; // zoom de la vue d'ensemble
  let moving = 0;
  let quiet = 0;
  let size = null;
  let bright = null; // { ids, links } mis en lumière par le choix courant
  let hovered = null;
  let current = null;

  const frame = () => ({ width: canvas.clientWidth, height: canvas.clientHeight });
  const swell = (k = look.k) => Math.min(1.7, Math.max(1, k / whole) ** 0.45); // les formes grossissent moins vite que la carte
  const shown = (node) => ({ x: node.at.x * look.k + look.x, y: node.at.y * look.k + look.y });

  function draw() {
    canvas.style.setProperty('--z', swell().toFixed(3));
    const points = new Map([...nodes.values()].map((node) => [node.id, shown(node)]));
    for (const node of nodes.values()) {
      const { x, y } = points.get(node.id);
      node.button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    const bend = BENDS[document.documentElement.dataset.style] ?? BENDS.cabinet;
    for (const { link, line, touch } of strokes) {
      const path = bend(points.get(link.a), points.get(link.b));
      line.setAttribute('d', path);
      touch.setAttribute('d', path);
    }
  }

  /** Quels noms s'écrivent, à l'endroit où la carte arrive. */
  function label() {
    const grown = swell(aim.k);
    const lit = hovered ? new Set([hovered]) : bright?.ids;
    const ranked = [...order].sort((a, b) => Number(forced.has(b)) - Number(forced.has(a)) || Number(lit?.has(b) ?? false) - Number(lit?.has(a) ?? false));
    const sides = placeLabels(ranked.map((id) => {
      const node = nodes.get(id);
      return { id, x: node.x * aim.k + aim.x - EDGE, y: node.y * aim.k + aim.y - EDGE, half: { x: node.half.x * grown, y: node.half.y * grown }, width: node.width, height: node.height, forced: forced.has(id) };
    }), { width: size.width - 2 * EDGE, height: size.height - 2 * EDGE });
    const { width, height } = frame();
    let hidden = 0;
    for (const node of nodes.values()) {
      const side = sides.get(node.id);
      node.button.dataset.side = side ?? 'bas';
      node.button.classList.toggle('is-quiet', !side);
      const [x, y] = [node.x * aim.k + aim.x, node.y * aim.k + aim.y];
      if (!side && x > 0 && y > 0 && x < width && y < height) hidden += 1;
    }
    onSettle({ hidden, closest: aim.k >= whole * CLOSER - 0.001, farthest: aim.k <= whole + 0.001 });
  }
  const settle = () => {
    clearTimeout(quiet);
    quiet = setTimeout(label, 90);
  };

  /** Va au regard voulu et amène chaque nom à sa place ; d'un coup si les animations sont réduites. */
  function travel(to, { still = false } = {}) {
    cancelAnimationFrame(moving);
    const from = { ...look };
    const starts = new Map([...nodes.values()].map((node) => [node.id, shown(node)]));
    const arrive = () => {
      moving = 0;
      look = to;
      for (const node of nodes.values()) node.at = { x: node.x, y: node.y };
      draw();
    };
    aim = to;
    label(); // les étiquettes sont choisies pour l'arrivée
    if (still || calm.matches || document.hidden) return arrive();
    const began = performance.now();
    const step = (now) => {
      const t = ease(Math.min(1, Math.max(0, (now - began) / TRAVEL)));
      if (t >= 1) return arrive();
      look = { k: mix(from.k, to.k, t), x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) };
      for (const node of nodes.values()) {
        const start = starts.get(node.id);
        const [endX, endY] = [node.x * to.k + to.x, node.y * to.k + to.y];
        node.at = { x: (mix(start.x, endX, t) - look.x) / look.k, y: (mix(start.y, endY, t) - look.y) / look.k };
      }
      draw();
      moving = requestAnimationFrame(step);
      return undefined;
    };
    step(began);
    return undefined;
  }
  /** Un geste reprend la main : la carte finit d'arriver tout de suite. */
  function halt() {
    if (!moving) return;
    cancelAnimationFrame(moving);
    moving = 0;
    for (const node of nodes.values()) node.at = { x: node.x, y: node.y };
  }

  const placed = () => [...nodes.values()].map(({ x, y, half }) => ({ x, y, half }));
  function fit(options) {
    const to = fitView(placed(), size, { margin: size.width < 640 ? 44 : 64 });
    whole = to.k;
    travel(to, options);
  }
  /** La carte ne sort jamais tout entière du cadre. */
  function hold({ k, x, y }) {
    const all = placed();
    const range = (axis, room) => [room * 0.35 - Math.max(...all.map((point) => point[axis])) * k, room * 0.65 - Math.min(...all.map((point) => point[axis])) * k];
    const [[left, right], [top, bottom]] = [range('x', size.width), range('y', size.height)];
    return { k, x: Math.min(right, Math.max(left, x)), y: Math.min(bottom, Math.max(top, y)) };
  }
  function zoomAt(wanted, px, py, { smooth = false } = {}) {
    if (!size) return undefined;
    halt();
    const k = Math.min(whole * CLOSER, Math.max(whole, wanted));
    const to = hold({ k, x: px - ((px - look.x) / look.k) * k, y: py - ((py - look.y) / look.k) * k });
    if (smooth) return travel(to);
    look = to;
    aim = to;
    draw();
    settle();
    return undefined;
  }
  function moveBy(dx, dy) {
    halt();
    look = hold({ k: look.k, x: look.x + dx, y: look.y + dy });
    aim = look;
    draw();
    settle();
  }

  /** Ce qui est en lumière : le nom survolé et ses voisins, sinon le choix courant. */
  function light() {
    const near = hovered ? { ids: new Set([hovered]), links: new Set() } : bright;
    if (hovered) {
      for (const { link } of strokes) {
        if (link.a !== hovered && link.b !== hovered) continue;
        near.links.add(link);
        near.ids.add(link.a).add(link.b);
      }
    }
    canvas.classList.toggle('has-choice', Boolean(near));
    for (const { id, button } of nodes.values()) button.classList.toggle('is-near', Boolean(near?.ids.has(id)));
    for (const { link, line } of strokes) line.classList.toggle('is-near', Boolean(near?.links.has(link)));
  }
  const hover = (id) => {
    if (hovered === id) return;
    hovered = id;
    light();
  };

  function setTabStop(id) {
    const stop = nodes.has(id) ? id : order[0];
    for (const node of nodes.values()) node.button.tabIndex = node.id === stop ? 0 : -1;
  }
  function focus(id) {
    const node = nodes.get(id);
    if (!node) return;
    setTabStop(id);
    node.button.focus({ preventScroll: true });
    if (!size) return; // pas encore mesurée : tout sera montré
    const [x, y] = [node.x * aim.k + aim.x, node.y * aim.k + aim.y];
    const [dx, dy] = [Math.max(0, 40 - x) - Math.max(0, x - size.width + 40), Math.max(0, 40 - y) - Math.max(0, y - size.height + 60)];
    if (dx || dy) travel({ k: aim.k, x: aim.x + dx, y: aim.y + dy });
  }

  /**
   * Montre une carte. entries : [{ id, className, name (nom lu), shape, caption, half: { x, y } }], les plus importants d'abord ;
   * links : [{ a, b, nombre, salle }] ; place(boxes, frame) : Map id → { x, y } ; options.forced : noms toujours écrits.
   */
  function show(entries, links, place, options = {}) {
    halt();
    arrange = place;
    forced = options.forced ?? new Set();
    hovered = null;
    bright = null;
    const seen = new Set(entries.map(({ id }) => id));
    for (const [id, node] of nodes) {
      if (seen.has(id)) continue;
      node.button.remove();
      nodes.delete(id);
    }
    const origin = nodes.get(options.from)?.at; // les nouveaux venus sortent du nom touché
    order = entries.map(({ id }) => id);
    for (const { id, className, name, shape, caption, half } of entries) {
      let node = nodes.get(id);
      if (!node) {
        const button = el('button', { type: 'button', onclick: () => onPick(id) });
        button.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') hover(id); });
        button.addEventListener('pointerleave', () => hover(null));
        button.addEventListener('focus', () => { if (button.matches(':focus-visible')) hover(id); });
        button.addEventListener('blur', () => hover(null));
        node = { id, button, at: origin ? { ...origin } : null };
        nodes.set(id, node);
      }
      node.button.className = `culture-node ${className}`;
      node.button.setAttribute('aria-label', name);
      if (id === options.centre) node.button.setAttribute('aria-current', 'true');
      else node.button.removeAttribute('aria-current');
      node.button.replaceChildren(shape, caption);
      node.caption = caption;
      node.half = half;
      node.button.style.setProperty('--size', `${Math.round(half.y * 2)}px`);
      node.button.style.setProperty('--wide', `${Math.round(half.x * 2)}px`);
      names.append(node.button); // l'ordre de lecture suit l'importance
    }
    strokes = links.map((link) => {
      const line = document.createElementNS(SVG, 'path');
      line.setAttribute('class', `culture-line${link.minor ? ' is-minor' : ''}`);
      line.setAttribute('stroke-width', String(Math.min(6, 1.5 + Math.log2(link.nombre) * 0.8)));
      if (link.salle) line.dataset.salle = link.salle;
      const touch = document.createElementNS(SVG, 'path');
      touch.setAttribute('class', 'culture-touch');
      touch.setAttribute('stroke-width', String(TOUCH));
      touch.addEventListener('click', () => onLink(link));
      return { link, line, touch };
    });
    lines.replaceChildren(...strokes.map(({ touch }) => touch), ...strokes.map(({ line }) => line));
    current = options.centre ?? null;
    setTabStop(current);
    canvas.classList.remove('has-choice');
    if (size) compose({ still: options.still });
  }

  /** Mesure, place, montre l'ensemble. */
  function compose(options) {
    for (const node of nodes.values()) {
      node.width = node.caption.offsetWidth;
      node.height = node.caption.offsetHeight;
    }
    const places = arrange(new Map([...nodes.values()].map(({ id, half, width, height }) => [id, { width: half.x * 2, height: half.y * 2, label: { width, height } }])), size);
    const fresh = [...nodes.values()].every(({ at }) => !at);
    for (const node of nodes.values()) {
      Object.assign(node, places.get(node.id));
      node.at ??= { x: node.x, y: node.y };
    }
    if (fresh) options = { still: true };
    fit(options);
    light();
  }

  // ——— Gestes ———
  const pointers = new Map();
  let start = null; // { x, y } du premier doigt, ou { distance, k } à deux
  let dragged = false;
  const middle = () => {
    const box = canvas.getBoundingClientRect();
    const all = [...pointers.values()];
    return { x: all.reduce((sum, { x }) => sum + x, 0) / all.length - box.left, y: all.reduce((sum, { y }) => sum + y, 0) / all.length - box.top };
  };
  const apart = () => {
    const [one, two] = [...pointers.values()];
    return Math.hypot(one.x - two.x, one.y - two.y) || 1;
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!pointers.size) dragged = false;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    start = pointers.size === 2 ? { distance: apart(), k: look.k, middle: middle() } : { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!last || !size) return;
    if (pointers.size === 1 && !dragged && Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG) return;
    if (!dragged) {
      dragged = true;
      hover(null);
      canvas.classList.add('is-moving');
      for (const id of pointers.keys()) canvas.setPointerCapture(id);
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && start.distance) {
      const now = middle();
      moveBy(now.x - start.middle.x, now.y - start.middle.y);
      start.middle = now;
      zoomAt(start.k * (apart() / start.distance), now.x, now.y);
    } else if (pointers.size === 1) moveBy(event.clientX - last.x, event.clientY - last.y);
  });
  const release = (event) => {
    pointers.delete(event.pointerId);
    if (pointers.size) start = { ...[...pointers.values()][0] };
    else canvas.classList.remove('is-moving');
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('click', (event) => { // la fin d'un glissement n'est pas un toucher
    if (!dragged) return;
    dragged = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);
  canvas.addEventListener('wheel', (event) => {
    if (!size || !(event.ctrlKey || event.metaKey || canvas.closest('.is-full'))) return; // sinon la page défile
    event.preventDefault();
    const box = canvas.getBoundingClientRect();
    zoomAt(look.k * Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : 0.0022)), event.clientX - box.left, event.clientY - box.top);
  }, { passive: false });
  const zoom = (way) => size && zoomAt(aim.k * STEP ** way, size.width / 2, size.height / 2, { smooth: true });
  canvas.addEventListener('keydown', (event) => {
    const id = [...nodes.values()].find(({ button }) => button === document.activeElement)?.id;
    if (event.ctrlKey || event.metaKey || event.altKey || !id) return;
    if (event.key.startsWith('Arrow')) {
      const next = nextToward([...nodes.values()], id, event.key);
      if (next) focus(next);
    } else if (event.key === 'Home') focus(current ?? order[0]);
    else if (['+', '='].includes(event.key)) zoom(1);
    else if (event.key === '-') zoom(-1);
    else return;
    event.preventDefault();
  });

  const watch = new ResizeObserver(() => {
    const now = frame();
    if (!now.width || !now.height || (size?.width === now.width && size.height === now.height)) return;
    size = now;
    if (arrange) compose({ still: true });
  });
  watch.observe(canvas);
  document.fonts?.ready.then(() => { if (size && nodes.size && !moving) compose({ still: true }); }); // étiquettes mesurées avec leurs vraies lettres

  return {
    node: canvas, show, focus, zoom,
    fit: () => size && nodes.size && fit(),
    has: (id) => nodes.has(id),
    /** Met en lumière ces noms et ces traits ; null pour tout rallumer. */
    lightUp(choice) {
      bright = choice;
      light();
      if (size && nodes.size && !moving) label();
    },
  };
}
