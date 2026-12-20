// Vue mur : couvertures, une pile par série avec son compteur.

import { isMusicType } from '../catalog.js';
import { stackFamilies } from '../arrangement.js';
import { describeItem } from '../spine.js';
import { coverImage } from './cover.js';
import { el } from './dom.js';
import { groupTitle, pdfLink, plural, transitionName } from './view-helpers.js';


/** Titre complet d'un volume, tel qu'imprimé sur sa couverture. */
const coverTitle = ({ meta }) => [meta.titre, meta.sousTitre].filter(Boolean).join(' — ');

/** Couverture, ou plaque de cuir titrée quand aucune image n'est connue. */
function face(item, ctx, title = item.meta.titre, detail = item.meta.tome || item.meta.sousTitre) {
  const image = coverImage(item, { loading: 'lazy' });
  if (image) return image;
  const plate = el('span', { className: 'plate' },
    el('span', {}, title),
    detail && el('small', {}, detail));
  plate.style.backgroundColor = ctx.colorOf(item);
  return plate;
}

function tile(item, ctx) {
  const button = el('button', {
    type: 'button',
    className: 'tile',
    'aria-label': describeItem(item),
    'aria-expanded': String(item.id === ctx.selectedId),
    'aria-controls': 'record',
    'data-id': item.id,
    'data-status': item.lecture?.statut ?? '',
    'data-possession': item.possession,
    'data-music': String(isMusicType(item.type)), // couverture carrée
    onclick: () => ctx.onPick(item.id),
  }, face(item, ctx));
  button.style.viewTransitionName = transitionName(item.id, ctx.animate);
  const caption = item.meta.tome ? `${coverTitle(item)} — t. ${item.meta.tome}` : coverTitle(item);
  return el('li', {}, button, pdfLink(item), el('span', { className: 'caption', 'aria-hidden': 'true' }, caption));
}

function stack({ family, items }, ctx) {
  const [first] = items;
  const name = first.meta.serie || first.meta.gamme;
  const button = el('button', {
    type: 'button',
    className: 'tile stack',
    'aria-label': `${name}, ${plural(items.length, 'volume')}, déplier`,
    'aria-expanded': 'false',
    'data-family': family,
    'data-music': String(isMusicType(first.type)),
    onclick: () => ctx.onToggle(family),
  }, face(first, ctx, name, null), el('span', { className: 'count', 'aria-hidden': 'true' }, String(items.length)));
  button.style.viewTransitionName = transitionName(first.id, ctx.animate);
  return el('li', {}, button, el('span', { className: 'caption', 'aria-hidden': 'true' }, name));
}

function openStack({ family, items }, ctx) {
  const name = items[0].meta.serie || items[0].meta.gamme;
  const fold = el('li', { className: 'fold' }, el('button', {
    type: 'button',
    'aria-expanded': 'true',
    'data-family': family,
    onclick: () => ctx.onToggle(family),
  }, `Replier ${name}`));
  return [fold, ...items.map((item) => tile(item, ctx))];
}

const TILE_SPAN = 110; // px : tuile minimale (96) et son écart, comme .wall ul

/** Une rangée par groupe ; sur grand écran, les rangées courtes se partagent une ligne (S21, --fill). */
export function renderWall(container, groups, ctx) {
  container.replaceChildren(el('div', { className: 'groups' }, ...groups.map(({ name, rayon, items }) => {
    const tiles = stackFamilies(items).flatMap((group) => {
      if (group.items.length === 1) return [tile(group.items[0], ctx)];
      return ctx.expanded.has(group.family) ? openStack(group, ctx) : [stack(group, ctx)];
    });
    const section = el('section', { className: 'wall' },
      el('div', { className: 'shelf-head' }, groupTitle(name, rayon), el('span', {}, plural(items.length, 'volume'))),
      el('ul', {}, ...tiles));
    section.style.setProperty('--fill', `${tiles.length * TILE_SPAN}px`);
    return section;
  })));
}
