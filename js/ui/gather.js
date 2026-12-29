// Disposer (S157, Cabinet) : le mur se recompose autour du volume. Sa couverture vient au centre, ses voisins la rejoignent, les autres
// s'écartent. Même geste que « Prendre » (take.js) et « Lire » (read.js) : 0 accroché au mur, 1 au centre, réversible en chemin.

import { calm, clamp, lerp } from './gesture.js';
import { el } from './dom.js';

const AWAY = 150; // px : ce que parcourent, en s'effaçant, les couvertures qui s'écartent
const onScreen = ({ top, bottom, left, right, width }) => width > 0 && bottom > 0 && right > 0 && top < innerHeight && left < innerWidth;
const coverOf = (node) => node.querySelector(':scope > img, :scope > .plate') ?? node;

/** Une copie qui va de from à to (rectangles) : à sa taille d'arrivée, réduite au départ, donc nette une fois posée. */
function flyer(source, from, to) {
  const node = source.cloneNode(true);
  node.className = `${source.classList.contains('plate') ? 'plate tile-plate ' : ''}gather-cover`;
  node.removeAttribute('id');
  node.loading = 'eager';
  // Les mots d'une plaque ne se remettent pas en page en vol : elle garde sa mise en page de départ, agrandie
  const plate = source.classList.contains('plate');
  const [width, height] = plate ? [source.offsetWidth, source.offsetHeight] : [to.width, to.height];
  Object.assign(node.style, { width: `${width}px`, height: `${height}px` });
  return {
    node,
    pose(p) {
      const [w, h] = [lerp(from.width, to.width, p), lerp(from.height, to.height, p)];
      node.style.transform = `translate(${lerp(from.left, to.left, p)}px, ${lerp(from.top, to.top, p)}px) scale(${w / width}, ${h / height})`;
    },
  };
}

/** Du mur (marker, la couverture touchée) à la fiche (record), déjà dessinée : { pose(p), end() }, comme un volume. */
export function gather(marker, record) {
  const wall = marker.closest('.folding-view') ?? marker.parentElement;
  const centre = marker.getBoundingClientRect();
  const cover = record.querySelector('.record-cover');
  // Tout mesurer avant d'écrire
  const tiles = [...wall.querySelectorAll('.tile')].filter((tile) => tile !== marker).map((tile) => ({ tile, rect: tile.getBoundingClientRect() })).filter(({ rect }) => onScreen(rect));
  const places = new Map([...record.querySelectorAll('.scene [data-near]')].map((node) => [node.dataset.near, { node, rect: coverOf(node).getBoundingClientRect() }]).filter(([, { rect }]) => onScreen(rect)));
  const main = flyer(coverOf(marker), centre, cover.getBoundingClientRect());
  const flying = [];
  const away = [];
  for (const { tile, rect } of tiles) {
    const place = places.get(tile.dataset.id);
    if (place && !flying.some(({ to }) => to === place.node)) flying.push({ ...flyer(coverOf(tile), rect, place.rect), tile, to: place.node });
    else {
      const [dx, dy] = [rect.left + rect.width / 2 - centre.left - centre.width / 2, rect.top + rect.height / 2 - centre.top - centre.height / 2];
      const far = Math.hypot(dx, dy) || 1;
      away.push({ tile, x: dx / far * AWAY, y: dy / far * AWAY });
    }
  }
  const layer = el('div', { className: 'gather-layer', 'aria-hidden': 'true', inert: true }, ...flying.map(({ node }) => node), main.node);
  document.body.append(layer);
  for (const { tile, to } of flying) { tile.style.opacity = '0'; to.style.opacity = '0'; }
  for (const { tile } of away) tile.style.transition = 'none';
  return {
    pose(p) {
      main.pose(p);
      for (const one of flying) one.pose(p);
      const gone = clamp(p / .6);
      for (const { tile, x, y } of away) {
        tile.style.transform = `translate(${x * p}px, ${y * p}px)`;
        tile.style.opacity = String(1 - gone);
      }
    },
    end() {
      layer.remove();
      for (const { tile, to } of flying) { tile.style.opacity = ''; to.style.opacity = ''; }
      for (const { tile } of away) Object.assign(tile.style, { transform: '', opacity: '', transition: '' });
    },
  };
}

/** D'un volume à son voisin, fiche ouverte : ceux qui restent vont à leur nouvelle place, les autres paraissent. draw() dessine la nouvelle fiche. */
export function regroup(record, draw) {
  const covers = () => new Map([
    [record.dataset.volume, record.querySelector('.record-cover')],
    ...[...record.querySelectorAll('.scene [data-near]')].map((node) => [node.dataset.near, coverOf(node)]),
  ].filter(([id, node]) => id && node));
  const before = new Map([...covers()].map(([id, node]) => [id, node.getBoundingClientRect()]));
  draw();
  if (calm()) return;
  const now = [...covers()].map(([id, node]) => ({ node, from: before.get(id), to: node.getBoundingClientRect() }));
  for (const { node, from, to } of now) {
    if (!to.width) continue;
    const start = from?.width ? { transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` } : { opacity: 0 };
    const end = from?.width ? { transformOrigin: '0 0', transform: 'none' } : { opacity: 1 };
    node.animate([start, end], { duration: 340, easing: 'cubic-bezier(.2, .7, .2, 1)' });
  }
  record.querySelector('.record-text')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
}
