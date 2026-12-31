// En main (S159) : les volumes pris se tiennent au pied de l'écran. Chacun quitte sa place, vide jusqu'à ce qu'il y revienne ; on les pose
// ensemble quelque part (bulk-bar.js : à lire, un florilège, chez quelqu'un), du doigt ou d'un bouton. Au Cabinet, des couvertures qui se
// recouvrent ; au Rayonnage, des dos debout ; au Classique, leurs titres.

import { coverRatio, spineTitle, tileScale } from '../spine.js';
import { salleOf } from '../style.js';
import { coverImage, plate } from './cover.js';
import { el } from './dom.js';
import { calm, clamp, lerp, spring } from './gesture.js';
import { spine } from './shelf-view.js';

const SHOWN = { cabinet: 6, rayonnage: 6, classique: 2 }; // sur téléphone ; le double sur grand écran, les autres se comptent
const CARRIED = 4; // volumes visibles sous le doigt
const OUT = { force: 270, damping: 32 };

const inSight = (rect) => rect && rect.width > 0 && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
export const heldLimit = (style, wide) => (SHOWN[style] ?? SHOWN.cabinet) * (wide ? 2 : 1);

/** placeOf(id) → le volume à sa place dans la page, ou null ; onReturn(id) : reposé d'un toucher. */
export function createHand({ styleOf, colorOf, placeOf, onReturn }) {
  const node = el('ul', { className: 'held', 'aria-label': 'Volumes en main' });
  const lines = new Map(); // id → { li, move }
  let carried = null; // volumes sous le doigt

  function face(item, style) {
    const props = { type: 'button', 'aria-label': `Reposer : ${item.meta.titre}`, title: item.meta.titre, onclick: () => onReturn(item.id) };
    if (style === 'rayonnage') {
      const dos = spine({ ...item, prets: [] }, { style, scale: .74, colorOf }).node;
      for (const name of ['data-id', 'aria-expanded', 'aria-controls', 'data-morph']) dos.removeAttribute(name);
      for (const [name, value] of Object.entries(props)) if (name !== 'onclick' && name !== 'type') dos.setAttribute(name, value);
      dos.onclick = props.onclick;
      return dos;
    }
    if (style === 'classique') return el('button', { ...props, className: 'held-title' }, spineTitle(item), item.type !== 'magazine' && item.meta.tome ? `, t. ${item.meta.tome}` : '');
    const cover = coverImage(item, { className: 'held-cover' }) ?? plate('held-cover', colorOf(item), spineTitle(item));
    const button = el('button', { ...props, className: 'held-volume' }, cover);
    button.style.setProperty('--ratio', coverRatio(item));
    button.style.setProperty('--scale', tileScale(item));
    return button;
  }

  /** Du volume à sa place (from) jusqu'à la main : même objet, il ne fait que se déplacer. */
  function arrive(line, from) {
    const to = line.li.getBoundingClientRect();
    if (calm() || !inSight(from) || !to.height) return;
    const ratio = clamp(from.height / to.height, .5, 8);
    const [dx, dy] = [from.left - to.left, from.top - to.top];
    line.li.classList.add('is-moving');
    const pose = (p) => { line.li.style.transform = `translate3d(${lerp(dx, 0, p)}px, ${lerp(dy, 0, p)}px, 0) scale(${lerp(ratio, 1, p)})`; };
    line.move = spring(0, pose, OUT);
    pose(0);
    line.move.go(1, () => settle(line));
  }
  function settle(line) {
    line.move?.stop();
    line.move = null;
    line.li.style.transform = '';
    line.li.classList.remove('is-moving');
  }

  /** Copies posées au-dessus de la page, là où sont les volumes ; elles volent pendant que l'écran change dessous. */
  function ghosts(list) {
    return list.map((line) => {
      const rect = line.li.getBoundingClientRect(); // en chemin, on repart d'où il est
      settle(line);
      const { width, height } = line.li.getBoundingClientRect();
      const copy = line.li.firstElementChild.cloneNode(true);
      copy.removeAttribute('id');
      const [image, shown] = [copy, line.li].map((root) => root.querySelector('img'));
      if (image && !shown.naturalWidth) image.replaceWith(plate('held-cover', colorOf(line.item), spineTitle(line.item))); // couverture pas encore venue
      const ghost = el('div', { className: 'held-ghost', 'aria-hidden': 'true', inert: true, 'data-salle': line.li.dataset.salle }, copy);
      Object.assign(ghost.style, { width: `${width}px`, height: `${height}px` });
      const one = { id: line.id, node: ghost, x: rect.left, y: rect.top, s: height ? rect.height / height : 1, height };
      paint(one);
      return one;
    });
  }
  const paint = (one, opacity = 1) => {
    one.node.style.transform = `translate3d(${one.x}px, ${one.y}px, 0) scale(${one.s})`;
    one.node.style.opacity = String(opacity);
  };
  /** goalOf(ghost) → { x, y, s, fade } ; done une fois tous arrivés. */
  function fly(list, goalOf, done = () => {}) {
    const from = list.map((one) => ({ x: one.x, y: one.y, s: one.s }));
    const goals = list.map(goalOf);
    const move = spring(0, (p) => list.forEach((one, index) => {
      const [a, b] = [from[index], goals[index]];
      Object.assign(one, { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), s: Math.max(.02, lerp(a.s, b.s, p)) });
      paint(one, b.fade ? clamp(1.4 - 1.4 * p) : 1);
    }), OUT);
    move.go(1, () => {
      for (const one of list) one.node.remove();
      done();
    });
  }
  const homeOf = (one) => {
    const rect = placeOf(one.id)?.getBoundingClientRect();
    if (!inSight(rect)) return { x: one.x, y: one.y + 90, s: one.s, fade: true }; // sa place n'est pas à l'écran
    return { x: rect.left, y: rect.top, s: rect.height / one.height };
  };

  return {
    node,
    /** Les volumes tenus, dans l'ordre où on les a pris ; from : d'où vient le dernier, s'il ne vient pas de sa place. */
    show(items, from = null) {
      const style = styleOf();
      const kept = items.slice(-heldLimit(style, innerWidth >= 1024));
      const ids = new Set(kept.map(({ id }) => id));
      const all = new Set(items.map(({ id }) => id));
      const gone = [...lines.values()].filter(({ id }) => !ids.has(id));
      const back = calm() || !gone.length ? [] : ghosts(gone.filter(({ id }) => !all.has(id)));
      for (const line of gone) { settle(line); line.li.remove(); lines.delete(line.id); }
      document.body.append(...back.map((one) => one.node));
      if (back.length) requestAnimationFrame(() => fly(back, homeOf));
      const fresh = [];
      for (const item of kept) {
        if (lines.has(item.id)) continue;
        const line = { id: item.id, item, li: el('li', { 'data-salle': salleOf(item.type) }, face(item, style)), move: null };
        lines.set(item.id, line);
        fresh.push(line);
      }
      kept.forEach(({ id }, index) => { if (node.children[index] !== lines.get(id).li) node.insertBefore(lines.get(id).li, node.children[index] ?? null); });
      node.dataset.style = style;
      const sources = fresh.map(({ id }, index) => (from && index === fresh.length - 1 ? from : placeOf(id)?.getBoundingClientRect()));
      fresh.forEach((line, index) => arrive(line, sources[index]));
    },
    /** Sous le doigt : les volumes suivent, un peu décalés ; carry(x, y) puis release() ou lift(). */
    isCarried: () => Boolean(carried),
    carry(x, y) {
      if (!carried) {
        carried = ghosts([...lines.values()].slice(-CARRIED));
        document.body.append(...carried.map((one) => one.node));
        node.classList.add('is-carried');
      }
      carried.forEach((one, index) => {
        // Au-dessus du doigt : le lieu visé reste lisible. Des titres se suivent, des volumes se recouvrent
        const [right, down] = node.dataset.style === 'classique' ? [0, one.height] : [9, 6];
        Object.assign(one, { s: 1, x: x - 18 + index * right, y: y - one.height - 28 - (carried.length - 1 - index) * down });
        paint(one);
      });
    },
    /** Lâché ailleurs que sur un lieu : ils restent en main. */
    release() {
      if (!carried) return;
      const list = carried;
      carried = null;
      const end = () => { if (!carried) node.classList.remove('is-carried'); };
      if (calm()) { for (const one of list) one.node.remove(); end(); return; }
      fly(list, (one) => {
        const rect = lines.get(one.id)?.li.getBoundingClientRect();
        return rect ? { x: rect.left, y: rect.top, s: 1 } : homeOf(one);
      }, end);
    },
    /** Vide la main. Rend go(rect) : ils volent vers ce lieu, ou, sans lui, retournent à leur place ; à appeler une fois la page redessinée. */
    lift() {
      const list = carried ?? (calm() || !node.getClientRects().length ? [] : ghosts([...lines.values()]));
      if (!carried) document.body.append(...list.map((one) => one.node));
      carried = null;
      for (const line of lines.values()) settle(line);
      lines.clear();
      node.replaceChildren();
      node.classList.remove('is-carried');
      return (rect = null) => {
        if (calm()) { for (const one of list) one.node.remove(); return; }
        if (list.length) fly(list, rect ? () => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, s: .08, fade: true }) : homeOf);
      };
    },
  };
}
