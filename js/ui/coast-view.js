// La mer sous l'archipel et la côte qui avance (S111) : pose la couche de mer (js/sea.js) et joue, une fois, ce qui a changé
// depuis la dernière visite (js/coast.js) — les îles glissent de leur ancienne place, celles qui ont grandi poussent leur
// rivage, les nouveaux volumes apparaissent. Rien ne bouge si les animations sont réduites : la phrase suffit.

import { changesSince, changesText, keepVisit, readVisit } from '../coast.js';
import { islandShape } from '../drift.js';
import { seaLayer, waterMarkup, wavesOf } from '../sea.js';

const WAIT = 450; // le temps de voir la carte telle qu'on l'avait laissée
const SPREAD = 900;
const EASING = 'cubic-bezier(.2, .8, .2, 1)';

/** Pose la mer sous les îles ; margin : mer à dessiner au-delà de la carte, en unités de carte. */
export function paintSea(view, margin) {
  const layer = seaLayer(view.map);
  view.sea.insertAdjacentHTML('afterbegin', waterMarkup(layer, wavesOf(view.map, layer.rose, { margin })));
}

/**
 * Ce que cette carte a de neuf : { text, grown, fresh, moved, start } ou null. À n'appeler que pour la carte entière ;
 * retient la visite. returning : premier dessin depuis l'arrivée sur la Collection.
 */
export function newsOf(map, library, returning) {
  const changes = changesSince(readVisit(library), map);
  keepVisit(library, map);
  const { moved, recomputed } = map.arrangement;
  const text = changesText(changes, new Map(map.islands.map(({ id, cells }) => [id, cells.length])), { returning, recomputed });
  return text || moved.size ? { ...changes, text, moved, start: performance.now() } : null;
}

/** Joue news sur la carte dessinée ; un nouveau dessin en cours de route reprend où elle en était. */
export function playNews(view, news) {
  const spent = performance.now() - news.start;
  if (spent > WAIT + SPREAD || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const play = (node, frames, options = {}) => {
    if (!node) return;
    node.animate(frames, { delay: WAIT, duration: SPREAD, easing: EASING, fill: 'backwards', ...options }).currentTime = spent;
  };
  const { sea, map } = view;
  const grown = new Map(news.grown.map((entry) => [entry.id, entry]));
  const fresh = new Set(news.fresh.map(({ id }) => id));
  for (const island of map.islands) {
    const isle = sea.querySelector(`.isle[data-island="${CSS.escape(island.id)}"]`);
    const coasts = sea.querySelectorAll(`[data-coast="${CSS.escape(island.id)}"]`);
    if (fresh.has(island.id)) {
      for (const node of [isle, ...coasts]) play(node, [{ opacity: 0 }, { opacity: 1 }]);
      continue;
    }
    const growth = grown.get(island.id);
    const from = news.moved.get(island.id);
    if (!growth && !from) continue;
    const old = growth ? islandShape(growth.before) : island;
    const [cx, cy] = from ?? [island.x + island.width / 2, island.y + island.height / 2];
    const scale = `scale(${old.width / island.width}, ${old.height / island.height})`;
    if (from) play(isle, [{ translate: `${cx - island.x - island.width / 2}px ${cy - island.y - island.height / 2}px` }, { translate: '0 0' }]);
    if (growth) play(isle.querySelector('.isle-shore path'), [{ transform: `translate(${(island.width - old.width) / 2}px, ${(island.height - old.height) / 2}px) ${scale}` }, { transform: 'none' }]);
    for (const coast of coasts) {
      play(coast, [{ transform: `translate(${cx - old.width / 2}px, ${cy - old.height / 2}px) ${scale}` }, { transform: `translate(${island.x}px, ${island.y}px) scale(1)` }]);
    }
    for (const id of growth?.added ?? []) play(isle.querySelector(`.isle-cell[data-id="${CSS.escape(id)}"]`), [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }]);
  }
  if (news.moved.size) for (const node of sea.querySelectorAll('.isle-links, .isle-walk')) play(node, [{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }]);
}
