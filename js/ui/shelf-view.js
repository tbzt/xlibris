// Vue étagère : une tablette par groupe, des dos générés.

import { shelfRuns } from '../arrangement.js';
import { describeItem, spineArtist, spineSize, spineTitle } from '../spine.js';
import { el } from './dom.js';
import { groupTitle, plural, transitionName } from './view-helpers.js';

function spine(item, ctx, { withArtist = true } = {}) {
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
  // Disque : l'artiste est sur la plaque de sa suite ; seul, il précède le titre, en plus petit (S33, R6).
  el('span', { className: 'spine-title' },
    ...(withArtist && spineArtist(item) ? [el('span', { className: 'spine-artist' }, spineArtist(item)), ' — '] : []), spineTitle(item)),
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
const BOOKEND_WIDTH = 28; // px : plaque de 22 et marge de 6, comme .bookend dans css/shelf.css

/** Serre-livres (S23) : plaque au nom de la série ou de la gamme, avant ses volumes. */
const bookend = (name) => el('li', { className: 'bookend' }, el('span', { title: name }, name));

/**
 * Tablettes continues (S34, revue n° 2, R8) : les groupes se suivent sur une même étagère, chacun ouvert par une
 * plaque à son nom (rayon › catégorie), plus haute que les serre-livres des séries.
 */
function continuousShelf(groups, ctx) {
  const total = groups.reduce((sum, { items }) => sum + items.length, 0);
  const divider = (name, rayon) => el('li', { className: 'shelf-divider' },
    el('h2', { title: rayon ? `${rayon} › ${name}` : name }, rayon ? el('span', { className: 'kicker' }, rayon) : '', rayon ? ' ' : '', name));
  return el('section', { className: 'shelf shelf-continuous', 'aria-label': 'Étagère' },
    el('div', { className: 'shelf-head' }, el('span', {}, plural(total, 'volume'))),
    el('ul', {}, ...groups.flatMap(({ name, rayon, items }) => [
      divider(name, rayon),
      ...shelfRuns(items).flatMap((run) => [run.name ? bookend(run.name) : '', ...run.items.map((item) => spine(item, ctx, { withArtist: !run.name }))]),
    ])));
}

/**
 * Une tablette par groupe. Sur grand écran, les tablettes peu remplies se partagent une rangée (S21) :
 * --fill donne la largeur que réclament les dos du groupe, la mise en page fait le reste (css/shelf.css).
 */
export function renderShelves(container, groups, ctx) {
  if (ctx.continuous && groups.length > 1) {
    container.replaceChildren(el('div', { className: 'groups groups-continuous' }, continuousShelf(groups, ctx)));
    return;
  }
  container.replaceChildren(el('div', { className: 'groups' }, ...groups.map(({ name, rayon, items }) => {
    const runs = shelfRuns(items);
    const bookends = runs.filter((run) => run.name).length;
    const fill = items.reduce((sum, item) => sum + spineSize(item).width + SPINE_GAP, SHELF_PADDING + bookends * (BOOKEND_WIDTH + SPINE_GAP));
    const section = el('section', { className: 'shelf' },
      el('div', { className: 'shelf-head' }, groupTitle(name, rayon), el('span', {}, plural(items.length, 'volume'))),
      el('ul', {}, ...runs.flatMap((run) => [run.name ? bookend(run.name) : '', ...run.items.map((item) => spine(item, ctx, { withArtist: !run.name }))])));
    section.style.setProperty('--fill', `${fill}px`);
    return section;
  })));
}
