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
const FOLDED_FILL = 220; // px : largeur réclamée par une étagère repliée (S37)

/** Serre-livres (S23) : plaque au nom de la série ou de la gamme, avant ses volumes. */
const bookend = (name) => el('li', { className: 'bookend' }, el('span', { title: name }, name));

/** Volumes d'un groupe : serre-livres et dos. */
const spinesOf = (items, ctx) => shelfRuns(items)
  .flatMap((run) => [run.name ? bookend(run.name) : '', ...run.items.map((item) => spine(item, ctx, { withArtist: !run.name }))]);

/**
 * Étagères repliables (S37) : sans recherche ni filtre, le titre d'une étagère (ou la plaque d'un groupe, en
 * tablettes continues) est un bouton qui la replie ou la déplie. ctx.folding : { keyOf, folded, onFold, onFoldAll },
 * absent pendant une recherche (tout est déplié, aucun résultat caché).
 */
const isFolded = (group, ctx) => Boolean(ctx.folding?.folded.has(ctx.folding.keyOf(group)));

function foldButton(group, ctx, content) {
  const key = ctx.folding.keyOf(group);
  const folded = isFolded(group, ctx);
  return el('button', {
    type: 'button',
    className: 'shelf-fold',
    'aria-expanded': String(!folded),
    'data-fold': key,
    title: folded ? 'Déplier cette étagère' : 'Replier cette étagère',
    onclick: () => ctx.folding.onFold(key),
  }, el('span', { className: 'fold-mark', 'aria-hidden': 'true' }, folded ? '▸' : '▾'), ...content);
}

/** « Tout replier », « Tout déplier » : au-dessus des étagères, s'il y en a plusieurs. */
function foldTools(groups, ctx) {
  if (!ctx.folding || groups.length < 2) return '';
  const keys = groups.map(ctx.folding.keyOf);
  const folded = keys.filter((key) => ctx.folding.folded.has(key)).length;
  const tool = (label, fold, disabled) => el('button', {
    type: 'button', className: 'link', disabled, 'data-fold-all': fold ? 'replier' : 'deplier',
    onclick: () => ctx.folding.onFoldAll(keys, fold),
  }, label);
  return el('div', { className: 'shelf-tools' },
    tool('Tout replier', true, folded === keys.length), tool('Tout déplier', false, folded === 0));
}

/**
 * Tablettes continues (S34, revue n° 2, R8) : les groupes se suivent sur une même étagère, chacun ouvert par une
 * plaque à son nom (rayon › catégorie), plus haute que les serre-livres des séries. Replié (S37), un groupe se
 * réduit à sa plaque, qui dit son nombre de volumes.
 */
function continuousShelf(groups, ctx) {
  const total = groups.reduce((sum, { items }) => sum + items.length, 0);
  const divider = (group) => {
    const { name, rayon, items } = group;
    const folded = isFolded(group, ctx);
    const label = [rayon ? el('span', { className: 'kicker' }, rayon) : '', rayon ? ' ' : '', name,
      folded ? el('span', { className: 'fold-count' }, ` (${items.length})`) : ''];
    return el('li', { className: `shelf-divider${folded ? ' is-folded' : ''}` },
      el('h2', { title: `${rayon ? `${rayon} › ${name}` : name}${folded ? `, ${plural(items.length, 'volume')}, replié` : ''}` },
        ...(ctx.folding ? [foldButton(group, ctx, label)] : label)));
  };
  return el('section', { className: 'shelf shelf-continuous', 'aria-label': 'Étagère' },
    el('div', { className: 'shelf-head' }, el('span', {}, plural(total, 'volume'))),
    el('ul', {}, ...groups.flatMap((group) => [divider(group), ...(isFolded(group, ctx) ? [] : spinesOf(group.items, ctx))])));
}

/**
 * Une tablette par groupe. Sur grand écran, les tablettes peu remplies se partagent une rangée (S21) :
 * --fill donne la largeur que réclament les dos du groupe, la mise en page fait le reste (css/shelf.css).
 */
export function renderShelves(container, groups, ctx) {
  if (ctx.continuous && groups.length > 1) {
    container.replaceChildren(foldTools(groups, ctx), el('div', { className: 'groups groups-continuous' }, continuousShelf(groups, ctx)));
    return;
  }
  container.replaceChildren(foldTools(groups, ctx), el('div', { className: 'groups' }, ...groups.map((group) => {
    const { name, rayon, items } = group;
    const folded = isFolded(group, ctx);
    const runs = shelfRuns(items);
    const bookends = runs.filter((run) => run.name).length;
    // Repliée, une étagère n'est plus qu'un titre : elle partage volontiers une rangée avec d'autres.
    const fill = folded ? FOLDED_FILL
      : items.reduce((sum, item) => sum + spineSize(item).width + SPINE_GAP, SHELF_PADDING + bookends * (BOOKEND_WIDTH + SPINE_GAP));
    const title = ctx.folding
      ? el('h2', {}, foldButton(group, ctx, [rayon ? el('span', { className: 'kicker' }, rayon) : '', name]))
      : groupTitle(name, rayon);
    const section = el('section', { className: `shelf${folded ? ' shelf-folded' : ''}` },
      el('div', { className: 'shelf-head' }, title, el('span', {}, plural(items.length, 'volume'))),
      folded ? '' : el('ul', {}, ...spinesOf(items, ctx)));
    section.style.setProperty('--fill', `${fill}px`);
    return section;
  })));
}
