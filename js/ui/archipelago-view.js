// Vue « Archipel » de la Collection (S93, docs/proposition-ressenti.md § 3 E). Une île par genre (par style pour un disque) ;
// les îles qui partagent un style ou un auteur se rapprochent et un trait les relie. Chaque volume a la même case, vrai bouton
// qui ouvre sa fiche comme au mur ; un volume lu, vu, joué ou écouté au moins une fois (S90) porte un liseré, les autres ne
// pâlissent pas. La même carte existe en liste, plus bas. Le dessin est toujours le même pour les mêmes volumes.

import { SHORE, archipelago } from '../drift.js';
import { stampsOf } from '../stamps.js';
import { describeItem } from '../spine.js';
import { countOf } from '../words.js';
import { coverImage, plate } from './cover.js';
import { el } from './dom.js';
import { toCloth } from '../style.js';

const SVG = 'http://www.w3.org/2000/svg';
const SIZES = ['petite', 'moyenne', 'grande'];
const PINCH = 1.3; // écart des doigts pour changer de taille d'un cran
const watchers = new WeakMap(); // conteneur → ResizeObserver (redessin quand la largeur change vraiment)

const cellFace = (item, ctx) => coverImage(item, { loading: 'lazy' })
  ?? plate('tile-plate', ctx.style === 'classique' ? ctx.colorOf(item) : toCloth(ctx.colorOf(item)), item.meta.titre, '');

function cell({ item, x, y }, size, ctx) {
  const lit = stampsOf(item).length > 0;
  const button = el('button', {
    type: 'button',
    className: `tile isle-cell${lit ? ' is-lit' : ''}`,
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

function linksLayer(map, byId) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'isle-links');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', String(map.width));
  svg.setAttribute('height', String(map.height));
  for (const { a, b, poids } of map.links) {
    const [one, two] = [byId.get(a), byId.get(b)];
    if (!one || !two) continue;
    const line = document.createElementNS(SVG, 'line');
    line.setAttribute('x1', String(one.x + one.width / 2));
    line.setAttribute('y1', String(one.y + one.height / 2));
    line.setAttribute('x2', String(two.x + two.width / 2));
    line.setAttribute('y2', String(two.y + two.height / 2));
    line.setAttribute('stroke-width', String(Math.min(4, 1 + Math.log2(poids))));
    svg.append(line);
  }
  return svg;
}

/** Zoom au doigt : deux doigts qui s'écartent agrandissent les cases d'un cran, qui se rapprochent les réduisent. */
function pinchable(node, ctx) {
  const pointers = new Map();
  let start = 0;
  const spread = () => {
    const [one, two] = [...pointers.values()];
    return Math.hypot(one.x - two.x, one.y - two.y);
  };
  node.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) start = spread();
  });
  node.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size !== 2 || !start) return;
    const ratio = spread() / start;
    if (ratio > PINCH || ratio < 1 / PINCH) {
      start = 0; // un cran par geste
      ctx.onZoom(ratio > 1 ? 1 : -1);
    }
  });
  const lift = (event) => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) start = 0;
  };
  node.addEventListener('pointerup', lift);
  node.addEventListener('pointercancel', lift);
}

function listing(map, ctx) {
  return el('details', { className: 'isle-list' },
    el('summary', {}, 'La carte en liste'),
    ...map.islands.map(({ nom, cells }) => el('section', {},
      el('h3', {}, `${nom} `, el('span', { className: 'note' }, countOf(cells.length, 'volume'))),
      el('ul', {}, ...cells.map(({ item }) => el('li', {}, el('button', {
        type: 'button', className: 'isle-entry', onclick: () => ctx.onPick(item.id),
      }, describeItem(item))))))));
}

/** Dessine l'archipel des volumes trouvés dans container. ctx : celui des autres vues, plus size et onZoom(pas). */
export function renderArchipelago(container, items, ctx) {
  const width = Math.max(280, Math.floor(container.clientWidth || container.parentElement?.clientWidth || 360));
  const map = archipelago(items, { width, size: ctx.size });
  const byId = new Map(map.islands.map((island) => [island.id, island]));
  const rank = SIZES.indexOf(ctx.size);
  const zoomButton = (step, label, sign) => el('button', {
    type: 'button', className: 'isle-zoom', 'aria-label': label, title: label,
    disabled: !SIZES[rank + step], onclick: () => ctx.onZoom(step),
  }, sign);
  const shore = map.islands.find(({ nom }) => nom === SHORE);
  const named = map.islands.length - (shore ? 1 : 0);
  const head = el('div', { className: 'isle-head' },
    el('p', { className: 'note' }, named
      ? `${countOf(named, 'île')}${shore ? `, et ${countOf(shore.cells.length, 'volume')} sans genre sur le rivage` : ''}. Les îles proches partagent un style ou un auteur.`
      : 'Aucun genre renseigné : tout est sur le rivage.'),
    el('span', { className: 'isle-zooms', role: 'group', 'aria-label': 'Taille des cases' },
      zoomButton(-1, 'Éloigner', '−'), zoomButton(1, 'Rapprocher', '+')));
  const sea = el('div', { className: 'isle-sea', role: 'group', 'aria-label': 'Archipel' },
    linksLayer(map, byId),
    ...map.islands.map((island) => {
      const node = el('section', { className: `isle${island.nom === SHORE ? ' is-shore' : ''}`, 'aria-label': `${island.nom}, ${countOf(island.cells.length, 'volume')}` },
        el('h3', { className: 'isle-name', title: island.nom }, island.nom),
        ...island.cells.map((entry) => cell(entry, map.cell, ctx)));
      node.style.cssText = `left:${island.x}px;top:${island.y}px;width:${island.width}px;height:${island.height}px`;
      return node;
    }));
  sea.style.height = `${map.height}px`;
  pinchable(sea, ctx);
  container.replaceChildren(el('div', { className: 'archipelago' }, head, sea, listing(map, ctx)));

  watchers.get(container)?.disconnect();
  if (typeof ResizeObserver === 'function') {
    const watcher = new ResizeObserver(([entry]) => {
      if (Math.abs(entry.contentRect.width - width) > 40 && container.querySelector('.archipelago')) {
        watcher.disconnect();
        renderArchipelago(container, items, ctx);
      }
    });
    watcher.observe(container);
    watchers.set(container, watcher);
  }
}

/** La vue a changé : plus d'observation de largeur. */
export const leaveArchipelago = (container) => {
  watchers.get(container)?.disconnect();
  watchers.delete(container);
};
