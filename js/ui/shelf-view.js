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

export function renderShelves(container, groups, ctx) {
  container.replaceChildren(...groups.map(({ name, items }) => el('section', { className: 'shelf' },
    el('div', { className: 'shelf-head' }, el('h2', {}, name), el('span', {}, plural(items.length, 'volume'))),
    el('ul', {}, ...items.map((item) => spine(item, ctx))))));
}
