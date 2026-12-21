// Vue étagère : une tablette par groupe, des dos générés.

import { shelfRuns } from '../arrangement.js';
import { describeItem, spineArtist, spineSize, spineTitle } from '../spine.js';
import { el } from './dom.js';
import { byRayon, foldPlate, foldSection, foldTools, hasRayons, rayonCount, rayonJumps, repeatsRayon, syncFolds } from './fold-view.js';
import { plural, transitionName } from './view-helpers.js';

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

/** Volumes d'un groupe : serre-livres et dos ; inKey marque chaque élément (tablettes continues, S38). */
const spinesOf = (items, ctx, inKey = null) => shelfRuns(items)
  .flatMap((run) => [run.name ? bookend(run.name) : '', ...run.items.map((item) => spine(item, ctx, { withArtist: !run.name }))])
  .filter(Boolean)
  .map((node) => {
    if (inKey) node.dataset.in = inKey;
    return node;
  });

/** Largeur que réclament les dos d'un groupe (S21, --fill). */
function fillOf(items) {
  const runs = shelfRuns(items);
  const bookends = runs.filter((run) => run.name).length;
  return `${items.reduce((sum, item) => sum + spineSize(item).width + SPINE_GAP, SHELF_PADDING + bookends * (BOOKEND_WIDTH + SPINE_GAP))}px`;
}

/**
 * Tablettes continues (S34, revue n° 2, R8) : les groupes se suivent sur une même étagère, chacun ouvert par une
 * plaque à son nom, plus haute que les serre-livres des séries. Repliable (S37) : la plaque replie sa catégorie,
 * qui n'est plus qu'elle, en pointillés, avec son nombre de volumes.
 */
function continuousShelf(groups, ctx, { withRayon }) {
  const total = groups.reduce((sum, { items }) => sum + items.length, 0);
  return el('section', { className: 'shelf shelf-continuous', 'aria-label': 'Étagère' },
    withRayon ? el('div', { className: 'shelf-head' }, el('span', {}, plural(total, 'volume'))) : '',
    el('ul', {}, ...groups.flatMap((group) => {
      const key = ctx.folding?.keyOf(group) ?? null;
      return [
        foldPlate({ key, name: group.name, rayon: withRayon ? group.rayon : null, count: group.items.length }, ctx),
        ...spinesOf(group.items, ctx, key),
      ];
    })));
}

/** Étagère d'une catégorie ; level : 3 sous un rayon, 2 sinon (avec le rayon en surtitre). */
function shelfSection(group, ctx, level, bare = false) {
  const { name, rayon, items } = group;
  const label = level === 2 && rayon ? [el('span', { className: 'kicker' }, rayon), name] : [name];
  return foldSection({
    key: ctx.folding?.keyOf(group), className: 'shelf', level, label, count: plural(items.length, 'volume'),
    content: [el('ul', {}, ...spinesOf(items, ctx))], fill: fillOf(items), bare,
  }, ctx);
}

/**
 * Une tablette par groupe. Sur grand écran, les tablettes peu remplies se partagent une rangée (S21) :
 * --fill donne la largeur que réclament les dos du groupe, la mise en page fait le reste (css/shelf.css).
 * Rangement par rayon (S38) : les catégories d'un rayon sous un en-tête qui les replie toutes.
 */
export function renderShelves(container, groups, ctx) {
  const continuous = ctx.continuous && groups.length > 1;
  const body = (members, { withRayon, level }) => (continuous
    ? el('div', { className: 'groups-continuous' }, continuousShelf(members, ctx, { withRayon }))
    : el('div', { className: 'groups' }, ...members.map((group) => shelfSection(group, ctx, level, level === 3 && repeatsRayon(members)))));
  const parts = hasRayons(groups)
    ? byRayon(groups).map(({ rayon, groups: members }) => foldSection({
      key: ctx.folding?.rayonKeyOf(rayon), className: 'rayon', level: 2, label: [rayon], count: rayonCount(members), rayon,
      content: [body(members, { withRayon: false, level: 3 })],
    }, ctx))
    : [body(groups, { withRayon: true, level: 2 })];
  const view = el('div', { className: 'folding-view' }, foldTools(groups, ctx), rayonJumps(groups), ...parts);
  if (ctx.folding) syncFolds(view, ctx.folding.folded);
  container.replaceChildren(view);
}
