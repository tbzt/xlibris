// Vue mur : couvertures, une pile par série avec son compteur.

import { stackFamilies } from '../arrangement.js';
import { describeItem } from '../spine.js';
import { el } from './dom.js';
import { plural, transitionName } from './view-helpers.js';

const MUSIC = ['cd', 'vinyle'];

/** Titre complet d'un volume, tel qu'imprimé sur sa couverture. */
const coverTitle = ({ meta }) => [meta.titre, meta.sousTitre].filter(Boolean).join(' — ');

/** Couverture, ou plaque de cuir titrée quand aucune image n'est connue. */
function face(item, ctx, title = item.meta.titre, detail = item.meta.tome || item.meta.sousTitre) {
  if (item.meta.couvertureUrl) {
    return el('img', { src: item.meta.couvertureUrl, alt: '', loading: 'lazy', decoding: 'async' });
  }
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
    'data-music': String(MUSIC.includes(item.type)),
    onclick: () => ctx.onPick(item.id),
  }, face(item, ctx));
  button.style.viewTransitionName = transitionName(item.id, ctx.animate);
  const caption = item.meta.tome ? `${coverTitle(item)} — t. ${item.meta.tome}` : coverTitle(item);
  return el('li', {}, button, el('span', { className: 'caption', 'aria-hidden': 'true' }, caption));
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
    'data-music': String(MUSIC.includes(first.type)),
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

export function renderWall(container, groups, ctx) {
  container.replaceChildren(...groups.map(({ name, items }) => el('section', { className: 'wall' },
    el('div', { className: 'shelf-head' }, el('h2', {}, name), el('span', {}, plural(items.length, 'volume'))),
    el('ul', {}, ...stackFamilies(items).flatMap((group) => {
      if (group.items.length === 1) return [tile(group.items[0], ctx)];
      return ctx.expanded.has(group.family) ? openStack(group, ctx) : [stack(group, ctx)];
    })))));
}
