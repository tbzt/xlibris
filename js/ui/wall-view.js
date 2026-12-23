// Vue mur (S48, « le meuble ») : les couvertures à leur format, à hauteur commune, posées sur une cimaise ; une pile par
// série. La hauteur est choisie dans « Affichage » (petite, moyenne, grande : --tile-h, css/shelf.css).

import { isMusicType } from '../catalog.js';
import { stackFamilies } from '../arrangement.js';
import { dueText, daysBetween, isAtHome } from '../borrow.js';
import { isAwaited, isLate, monthText } from '../orders.js';
import { coverRatio, describeItem, familyOf, spineSize } from '../spine.js';
import { capitalize, countOf } from '../words.js';
import { coverImage, plate } from './cover.js';
import { el } from './dom.js';
import { bandTotal, byRayon, foldSection, foldTools, hasRayons, rayonTotal, repeatsRayon, syncFolds } from './fold-view.js';
import { learnRatio, trueRatio } from '../cover-ratio.js';
import { missingTomes, seriesId, withReserved } from '../series.js';
import { heroOf, toCloth } from '../style.js';
import { heroLabel, statusWord, tableTop } from './showpiece.js';
import { pdfLink, plural, transitionName } from './view-helpers.js';

const TILE_GAP = 14; // px, comme column-gap de .wall ul
const THICK = 4; // volumes : à partir de là, la pile montre une épaisseur de plus

/** Couverture, ou plaque de cuir titrée quand aucune image n'est connue. */
const face = (item, ctx, title = item.meta.titre, detail = item.meta.tome || item.meta.sousTitre) => (
  coverImage(item, { loading: 'lazy' }) ?? plate('tile-plate', ctx.style === 'classique' ? ctx.colorOf(item) : toCloth(ctx.colorOf(item)), title, detail));

const LIVRE = 160; // hauteur d'un livre dans spine.js : les autres formats s'y rapportent

/** Hors du Classique (S68) : chaque couverture à ses vraies proportions, et à la taille de son format parmi les autres. */
function fit(li, item, ctx) {
  if (ctx.style === 'classique') return;
  li.style.setProperty('--ratio', trueRatio(item));
  li.style.setProperty('--scale', spineSize(item).height / LIVRE);
  const image = li.querySelector('.tile > img');
  image?.addEventListener('measured', () => li.style.setProperty('--ratio', trueRatio(item))); // marges blanches retirées
  image?.addEventListener('load', () => {
    learnRatio(item, image);
    li.style.setProperty('--ratio', trueRatio(item)); // même déjà connu : la vue a pu être redessinée entre-temps
  });
}

/**
 * Légende : ce que la couverture ne dit pas. Un emprunt à rendre, sinon le tome sous une vraie image (qui porte déjà son
 * titre), l'auteur ou l'artiste sous une plaque générée (S40, D8). Souvent rien.
 */
function captionOf(item, hasImage) {
  if (isAtHome(item) && item.emprunt.retour) return capitalize(dueText(daysBetween(new Date().toISOString().slice(0, 10), item.emprunt.retour))).replace('aujourd\'hui', 'ce jour'); // plus court : la légende a la largeur de la couverture
  if (isAwaited(item) && item.commande?.livraison) return isLate(item, new Date().toISOString().slice(0, 10)) ? 'En retard' : capitalize(monthText(item.commande.livraison)); // S57
  if (hasImage) return item.meta.tome ? `t.\u00a0${item.meta.tome}` : '';
  return item.meta.auteurs?.filter(Boolean).slice(0, 2).join(', ') ?? '';
}

/** Place d'une couverture sur la cimaise : sa largeur vient du format, connue avant l'image. */
function place(item, button, caption, ctx, ...others) {
  const word = ctx.style === 'cabinet' && button.dataset.id ? statusWord(item) : ''; // le statut pend sous la couverture, jamais dessus
  const li = el('li', {}, button, ...others, word && el('span', { className: 'status-word', 'aria-hidden': 'true' }, word),
    el('span', { className: 'caption', 'aria-hidden': 'true', title: caption }, caption));
  li.style.setProperty('--ratio', coverRatio(item));
  fit(li, item, ctx);
  return li;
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
    'data-music': String(isMusicType(item.type)),
    onclick: () => ctx.onPick(item.id),
  }, cover);
  button.style.viewTransitionName = transitionName(item.id, ctx.animate, 'mur');
  return place(item, button, captionOf(item, cover.tagName === 'IMG'), ctx, pdfLink(item));
}

/** « 3 tomes sur 4 » quand la suite a des trous, sinon « 3 tomes » ou « 5 volumes ». */
function stackCount(items, missing) {
  const known = missing.get(seriesId(items[0]));
  if (items[0].meta.serie && known) return `${countOf(known.possedes.length, 'tome')} sur ${known.possedes.length + known.wishlist.length + known.attendus.length + known.manquants.length}`;
  return items[0].meta.serie ? countOf(items.length, 'tome') : plural(items.length, 'volume');
}

function stack({ family, items }, ctx) {
  const [first] = items;
  const name = first.meta.serie || first.meta.gamme;
  const count = stackCount(items, ctx.missing);
  const button = el('button', {
    type: 'button',
    className: `tile stack${items.length >= THICK ? ' is-thick' : ''}`,
    'aria-label': `${name}, ${count}, déplier`,
    title: name,
    'aria-expanded': 'false',
    'data-family': family,
    onclick: () => ctx.onToggle(family),
  }, face(first, ctx, name, null));
  button.style.viewTransitionName = transitionName(first.id, ctx.animate, 'mur');
  return place(first, button, count, ctx);
}

function openStack({ family, items }, ctx) {
  const name = items[0].meta.serie || items[0].meta.gamme;
  const fold = el('li', { className: 'fold' }, el('button', {
    type: 'button',
    'aria-expanded': 'true',
    'data-family': family,
    onclick: () => ctx.onToggle(family),
  }, `Replier ${name}`));
  if (ctx.style === 'classique') return [fold, ...items.map((item) => tile(item, ctx))];
  // S68 : pile dépliée, le tome manquant garde sa place, comme sur l'étagère.
  return [fold, ...withReserved(items, ctx.reserved?.get(seriesId(items[0]))).map((entry) => (entry.manquant ? gap(entry, ctx) : tile(entry, ctx)))];
}

function gap({ manquant, modele }, ctx) {
  const label = `${modele.meta.serie.trim()}, tome ${manquant}, manquant`;
  const li = el('li', { className: 'gap' }, ctx.onMissing
    ? el('button', { type: 'button', className: 'tile-missing', 'aria-label': `${label} : ajouter en wishlist`, title: 'Manquant : ajouter en wishlist', onclick: () => ctx.onMissing(modele, manquant) }, String(manquant))
    : el('span', { className: 'tile-missing', role: 'img', 'aria-label': label }, String(manquant)), el('span', { className: 'caption', 'aria-hidden': 'true' }, 'manque'));
  li.style.setProperty('--ratio', trueRatio(modele));
  li.style.setProperty('--scale', spineSize(modele).height / LIVRE);
  return li;
}

/**
 * Salle du style Cabinet (S68) : une grande couverture, puis le reste. Un volume isolé est déplacé ; celui d'une série reste
 * aussi à sa place si la pile est dépliée (il est alors en double : data-hero, showpiece.js). Rien pendant une recherche.
 */
function salleContent(members, ctx) {
  const items = members.flatMap((group) => group.items);
  const hero = ctx.style === 'cabinet' && ctx.folding ? heroOf(items) : null;
  if (!hero) return { hero: '', groups: members };
  const alone = items.filter((item) => familyOf(item) === familyOf(hero)).length === 1;
  const li = tile(hero, ctx);
  const button = li.querySelector('.tile');
  if (!alone && ctx.expanded.has(familyOf(hero))) {
    delete button.dataset.id;
    button.dataset.hero = hero.id;
    button.style.viewTransitionName = '';
    button.onclick = () => ctx.onHero(hero.id);
  }
  const node = el('ul', { className: 'hero' }, li);
  li.append(heroLabel(hero));
  return {
    hero: node,
    groups: alone ? members.map((group) => ({ ...group, items: group.items.filter((item) => item !== hero), total: group.items.length })).filter((group) => group.items.length) : members,
  };
}

/** Rangée d'une catégorie ; level : 3 sous un rayon, 2 sinon (avec le rayon en surtitre). */
function wallSection(group, ctx, level, bare = false) {
  const { name, rayon, items } = group;
  const families = stackFamilies(items);
  const tiles = families.flatMap((family) => {
    if (family.items.length === 1) return [tile(family.items[0], ctx)];
    return ctx.expanded.has(family.family) ? openStack(family, ctx) : [stack(family, ctx)];
  });
  const shown = families.flatMap((family) => (ctx.expanded.has(family.family) ? family.items : family.items.slice(0, 1)));
  const ratios = shown.reduce((sum, item) => sum + coverRatio(item), 0);
  const label = level === 2 && rayon ? [el('span', { className: 'kicker' }, rayon), name] : [name];
  const list = el('ul', {}, ...tiles);
  list.style.setProperty('--tall', Math.max(...shown.map((item) => spineSize(item).height)) / LIVRE); // S68 : niche haute comme son plus grand volume
  return foldSection({
    key: ctx.folding?.keyOf(group), className: 'wall', level, label, count: level === 2 ? bandTotal(items.length, ctx) : plural(group.total ?? items.length, 'volume'),
    content: [list], fill: `calc(var(--tile-h) * ${ratios.toFixed(2)} + ${tiles.length * TILE_GAP}px)`, bare,
  }, ctx);
}

/**
 * Une rangée par groupe ; sur grand écran, les rangées courtes se partagent une ligne (S21, --fill).
 * Repliable comme l'étagère (S38) : rayon, puis catégorie.
 */
export function renderWall(container, groups, options) {
  const ctx = { ...options, missing: new Map(options.reserved ? missingTomes(options.all).map((series) => [series.key, series]) : []) };
  const parts = hasRayons(groups)
    ? byRayon(groups).map(({ rayon, groups: members }) => {
      const { hero, groups: rest } = salleContent(members, ctx);
      return foldSection({
        key: ctx.folding?.rayonKeyOf(rayon), className: 'rayon', level: 2, label: [rayon], count: rayonTotal(members, ctx), salle: members[0].salle,
        content: [hero, el('div', { className: 'groups' }, ...rest.map((group) => wallSection(group, ctx, 3, repeatsRayon(members))))],
      }, ctx);
    })
    : [el('div', { className: 'groups' }, ...groups.map((group) => wallSection(group, ctx, 2)))];
  const view = el('div', { className: 'folding-view' }, foldTools(groups, ctx), ...parts);
  const table = ctx.style === 'rayonnage' && ctx.folding ? tableTop(groups.flatMap(({ items }) => items), ctx) : '';
  if (ctx.folding) syncFolds(view, ctx.folding.folded);
  container.replaceChildren(...[table, view].filter(Boolean));
}
