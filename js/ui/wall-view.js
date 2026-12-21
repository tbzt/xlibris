// Vue mur : couvertures, une pile par série avec son compteur.

import { isMusicType } from '../catalog.js';
import { stackFamilies } from '../arrangement.js';
import { describeItem } from '../spine.js';
import { coverImage } from './cover.js';
import { el } from './dom.js';
import { byRayon, foldSection, foldTools, hasRayons, rayonCount, rayonJumps, repeatsRayon, syncFolds } from './fold-view.js';
import { pdfLink, plural, transitionName } from './view-helpers.js';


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

/**
 * Légende sous une couverture. S40 (revue design n° 3, D8) : sous une plaque générée, qui porte déjà le titre,
 * la légende donne l'auteur (l'artiste d'un disque) au lieu de répéter le titre ; rien si aucun n'est connu.
 */
function captionOf(item, hasImage) {
  if (!hasImage) return item.meta.auteurs?.filter(Boolean).slice(0, 2).join(', ') ?? '';
  return item.meta.tome ? `${coverTitle(item)}\u00a0— t.\u00a0${item.meta.tome}` : coverTitle(item); // S39 (D14) : insécables
}

function tile(item, ctx) {
  const cover = face(item, ctx);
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
  }, cover);
  button.style.viewTransitionName = transitionName(item.id, ctx.animate);
  const caption = captionOf(item, cover.tagName === 'IMG');
  return el('li', {}, button, pdfLink(item), caption ? el('span', { className: 'caption', 'aria-hidden': 'true' }, caption) : '');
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
  const caption = button.firstElementChild.tagName === 'IMG' ? name : captionOf(first, false); // D8
  return el('li', {}, button, caption ? el('span', { className: 'caption', 'aria-hidden': 'true' }, caption) : '');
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

/** Rangée d'une catégorie ; level : 3 sous un rayon, 2 sinon (avec le rayon en surtitre). */
function wallSection(group, ctx, level, bare = false) {
  const { name, rayon, items } = group;
  const tiles = stackFamilies(items).flatMap((family) => {
    if (family.items.length === 1) return [tile(family.items[0], ctx)];
    return ctx.expanded.has(family.family) ? openStack(family, ctx) : [stack(family, ctx)];
  });
  const label = level === 2 && rayon ? [el('span', { className: 'kicker' }, rayon), name] : [name];
  return foldSection({
    key: ctx.folding?.keyOf(group), className: 'wall', level, label, count: plural(items.length, 'volume'),
    content: [el('ul', {}, ...tiles)], fill: `${tiles.length * TILE_SPAN}px`, bare,
  }, ctx);
}

/**
 * Une rangée par groupe ; sur grand écran, les rangées courtes se partagent une ligne (S21, --fill).
 * Repliable comme l'étagère (S38) : rayon, puis catégorie.
 */
export function renderWall(container, groups, ctx) {
  const parts = hasRayons(groups)
    ? byRayon(groups).map(({ rayon, groups: members }) => foldSection({
      key: ctx.folding?.rayonKeyOf(rayon), className: 'rayon', level: 2, label: [rayon], count: rayonCount(members), rayon,
      content: [el('div', { className: 'groups' }, ...members.map((group) => wallSection(group, ctx, 3, repeatsRayon(members))))],
    }, ctx))
    : [el('div', { className: 'groups' }, ...groups.map((group) => wallSection(group, ctx, 2)))];
  const view = el('div', { className: 'folding-view' }, foldTools(groups, ctx), rayonJumps(groups), ...parts);
  if (ctx.folding) syncFolds(view, ctx.folding.folded);
  container.replaceChildren(view);
}
