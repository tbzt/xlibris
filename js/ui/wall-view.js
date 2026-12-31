// Vue mur (S48, « le meuble ») : les couvertures à leur format, à hauteur commune, posées sur une cimaise ; une pile par
// série. La hauteur est choisie dans « Affichage » (petite, moyenne, grande : --tile-h, css/shelf.css).

import { localDay } from '../day.js';
import { isMusicType } from '../catalog.js';
import { stackFamilies } from '../arrangement.js';
import { dueText, daysBetween, isAtHome } from '../borrow.js';
import { isAwaited, isLate, monthText } from '../orders.js';
import { coverRatio, describeItem, formatsText, stackOf, tileScale } from '../spine.js';
import { capitalize, countOf } from '../words.js';
import { coverImage, plate } from './cover.js';
import { el } from './dom.js';
import { bandTotal, byRayon, foldSection, foldTools, hasRayons, rayonTotal, repeatsRayon, syncFolds } from './fold-view.js';
import { learnRatio, trueRatio } from '../cover-ratio.js';
import { missingTomes, seriesId, withReserved } from '../series.js';
import { hungOf, toCloth } from '../style.js';
import { RESERVE_MIN } from '../reserve.js';
import { reserveStrip } from './reserve.js';
import { heroLabel, statusWord, tableTop } from './showpiece.js';
import { pdfLink, plural } from './view-helpers.js';

const TILE_GAP = 14; // px, comme column-gap de .wall ul
const HUNG = 4; // couvertures accrochées en tête d'une salle, sur grand écran
const wideScreen = window.matchMedia('(min-width: 64rem)');
const THICK = 4; // volumes : à partir de là, la pile montre une épaisseur de plus

/** Couverture, ou plaque de cuir titrée quand aucune image n'est connue. */
const face = (item, ctx, title = item.meta.titre, detail = item.meta.tome || item.meta.sousTitre) => (
  coverImage(item, { loading: 'lazy' }) ?? plate('tile-plate', ctx.style === 'classique' ? ctx.colorOf(item) : toCloth(ctx.colorOf(item)), title, detail));

/** Hors du Classique (S68) : chaque couverture à ses vraies proportions, et à la taille de son format parmi les autres. */
function fit(li, item, ctx) {
  if (ctx.style === 'classique') return;
  li.style.setProperty('--ratio', trueRatio(item));
  li.style.setProperty('--scale', tileScale(item));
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
  if (isAtHome(item) && item.emprunt.retour) return capitalize(dueText(daysBetween(localDay(), item.emprunt.retour))).replace('aujourd\'hui', 'ce jour'); // plus court : la légende a la largeur de la couverture
  if (isAwaited(item) && item.commande?.livraison) return isLate(item, localDay()) ? 'En retard' : capitalize(monthText(item.commande.livraison)); // S57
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
  button.dataset.morph = `mur:${item.id}`;
  return place(item, button, captionOf(item, cover.tagName === 'IMG'), ctx, pdfLink(item));
}

/** Pile de plusieurs formats d'un même album (S157), et non d'une série. */
const isAlbum = ({ meta }) => !meta.serie && !meta.gamme;
const stackName = ({ meta }) => meta.serie || meta.gamme || meta.titre;
/** « 3 tomes sur 4 » quand la suite a des trous, sinon « 3 tomes » ou « 5 volumes ». */
function stackCount(items, missing) {
  if (isAlbum(items[0])) return formatsText(items);
  const known = missing.get(seriesId(items[0]));
  if (items[0].meta.serie && known) return `${countOf(known.possedes.length, 'tome')} sur ${known.possedes.length + known.wishlist.length + known.attendus.length + known.manquants.length}`;
  if (items[0].type === 'magazine') return countOf(items.length, 'numéro'); // S170
  return items[0].meta.serie ? countOf(items.length, 'tome') : plural(items.length, 'volume');
}

function stack({ family, items }, ctx) {
  const [first] = items;
  const name = stackName(first);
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
  button.dataset.morph = `mur:${first.id}`;
  return place(first, button, count, ctx);
}

function openStack({ family, items }, ctx) {
  const name = stackName(items[0]);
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
  li.style.setProperty('--scale', tileScale(modele));
  return li;
}

/**
 * Salle du style Cabinet (S68) : une grande couverture (plusieurs sur grand écran, S135), puis le reste. Un volume isolé est déplacé ; celui d'une série reste
 * aussi à sa place si la pile est dépliée (il est alors en double : data-hero, showpiece.js). Rien pendant une recherche.
 */
function salleContent(members, ctx) {
  const items = members.flatMap((group) => group.items);
  // S135 : sur grand écran, plusieurs couvertures à la même échelle ; il en reste toujours autant sur le mur.
  const hung = ctx.style === 'cabinet' && ctx.folding ? hungOf(items, wideScreen.matches ? Math.min(HUNG, Math.max(1, Math.floor(items.length / 3))) : 1) : [];
  if (!hung.length) return { hero: '', groups: members };
  const alone = new Set(hung.filter((hero) => items.filter((item) => stackOf(item) === stackOf(hero)).length === 1));
  const places = hung.map((hero) => {
    const li = tile(hero, ctx);
    const button = li.querySelector('.tile');
    if (!alone.has(hero)) delete button.dataset.morph; // sa pile, dépliée ou non, peut porter le même nom : l'animation avorterait
    if (!alone.has(hero) && ctx.expanded.has(stackOf(hero))) {
      delete button.dataset.id;
      button.dataset.hero = hero.id;
      button.onclick = () => ctx.onHero(hero.id);
    }
    return li;
  });
  places[0].append(heroLabel(hung[0]));
  return {
    hero: el('ul', { className: `hero${hung.length > 1 ? ' is-hanging' : ''}` }, ...places),
    groups: alone.size ? members.map((group) => ({ ...group, items: group.items.filter((item) => !alone.has(item)), total: group.items.length })).filter((group) => group.items.length) : members,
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
  list.style.setProperty('--tall', Math.max(...shown.map(tileScale))); // S68 : niche haute comme son plus grand volume
  return foldSection({
    key: ctx.folding?.keyOf(group), className: 'wall', level, label, count: level === 2 ? bandTotal(items.length, ctx) : plural(group.total ?? items.length, 'volume'),
    content: [list], fill: `calc(var(--tile-h) * ${ratios.toFixed(2)} + ${tiles.length * TILE_GAP}px)`, bare,
  }, ctx);
}

const UNFOLD_MS = 360; // le temps qu'une salle s'ouvre (0,32 s, S38) : avant, le volume bouge encore
const REACH_MS = 1500;
let reserveAt = 0; // place du curseur, gardée d'un dessin à l'autre
let reachedOn = -Infinity; // quand on y est allé : un redessin en plein défilement l'arrête, il reprend
let reachedItem = null; // volume montré par la réserve : son repère aussi survit à un redessin (couvertures mesurées à leur arrivée)
const tileOf = (container, item) => container.querySelector(`.tile[data-id="${CSS.escape(item.id)}"]`) ?? container.querySelector(`.tile[data-family="${CSS.escape(stackOf(item))}"]`);
/** Mène à un volume du mur, ou à sa pile ; déplie sa salle et sa catégorie s'il le faut. */
function reach(container, item, ctx) {
  const target = tileOf(container, item);
  if (!target) return;
  const folded = Boolean(target.closest('.is-folded'));
  for (let section = target.closest('.is-folded'); section; section = section.parentElement?.closest('.is-folded')) ctx.folding.onFold(section.dataset.foldSection);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => {
    reachedItem = item;
    reachedOn = performance.now();
    const reached = tileOf(container, item); // le mur a pu être redessiné entre-temps
    reached?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    container.querySelector('.is-reached')?.classList.remove('is-reached');
    reached?.classList.add('is-reached');
  }, folded && !calm ? UNFOLD_MS : 0);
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
  const flat = groups.flatMap(({ items }) => items);
  const reserve = ctx.style === 'cabinet' && ctx.folding && wideScreen.matches && groups[0]?.salle && flat.length >= RESERVE_MIN ? reserveStrip(groups, {
    start: reserveAt,
    onReach: (item, at) => { reserveAt = at; reach(container, item, ctx); },
  }) : '';
  if (reserve) {
    view.prepend(reserve);
    if (reachedItem) tileOf(view, reachedItem)?.classList.add('is-reached');
  }
  const table = ctx.style === 'rayonnage' && ctx.folding ? tableTop(groups.flatMap(({ items }) => items), ctx) : '';
  if (ctx.folding) syncFolds(view, ctx.folding.folded);
  container.replaceChildren(...[table, view].filter(Boolean));
  if (reserve && performance.now() - reachedOn < REACH_MS) requestAnimationFrame(() => tileOf(container, reachedItem)?.scrollIntoView({ block: 'center' }));
}
