// Vue étagère : une tablette par groupe, des dos générés.

import { describeItem, spineSize, spineTitle } from '../spine.js';
import { el } from './dom.js';
import { plural, transitionName } from './view-helpers.js';

function spine(item, ctx) {
  const { width, height } = spineSize(item);
  const button = el('button', {
    type: 'button',
    className: 'spine',
    'aria-label': describeItem(item),
    'aria-expanded': String(item.id === ctx.selectedId),
    'aria-controls': 'record',
    'data-id': item.id,
    'data-status': item.lecture?.statut ?? '',
    'data-possession': item.possession,
    onclick: () => ctx.onPick(item.id),
  },
  el('span', { className: 'spine-title' }, spineTitle(item)),
  el('span', { className: 'spine-volume' }, item.meta.tome));
  Object.assign(button.style, {
    width: `${width}px`,
    height: `${height}px`,
    backgroundColor: ctx.colorOf(item),
    viewTransitionName: transitionName(item.id, ctx.animate),
  });
  return el('li', {}, button);
}

const SPINE_GAP = 3; // px, comme column-gap de .shelf ul
const SHELF_PADDING = 8;

/**
 * Une tablette par groupe. Sur grand écran, les tablettes peu remplies se partagent une rangée (S21) :
 * --fill donne la largeur que réclament les dos du groupe, la mise en page fait le reste (css/shelf.css).
 */
export function renderShelves(container, groups, ctx) {
  container.replaceChildren(el('div', { className: 'groups' }, ...groups.map(({ name, items }) => {
    const fill = items.reduce((sum, item) => sum + spineSize(item).width + SPINE_GAP, SHELF_PADDING);
    const section = el('section', { className: 'shelf' },
      el('div', { className: 'shelf-head' }, el('h2', {}, name), el('span', {}, plural(items.length, 'volume'))),
      el('ul', {}, ...items.map((item) => spine(item, ctx))));
    section.style.setProperty('--fill', `${fill}px`);
    return section;
  })));
}
