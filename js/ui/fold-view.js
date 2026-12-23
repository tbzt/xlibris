// Repli des étagères et du mur (S37, étendu en S38) : deux niveaux, le rayon (Livres, Musique…) puis la catégorie.
//
// Rendu : chaque partie repliable est une section [data-fold-section=clé] dont le corps (.fold-body) se replie en
// hauteur (grille 1fr → 0fr, css/shelf.css) ; l'en-tête porte le bouton [data-fold=clé]. Replier ne redessine rien :
// syncFolds() change classes et attributs, la transition CSS fait le reste (aucune si l'utilisateur réduit les
// animations). En tablettes continues, une catégorie n'est qu'une étiquette et ses dos [data-in=clé] : ils
// s'amincissent jusqu'à disparaître, et les suivants glissent à leur place.
//
// ctx.folding (collection.js) : { keyOf(group), rayonKeyOf(rayon), folded: Set, onFold(key), onFoldAll(keys, fold) },
// absent pendant une recherche ou un filtre (tout déplié, aucun résultat caché).

import { byRayon, hasRayons as rayons, rayonCount, repeatsRayon } from '../folding.js';
import { longestWord } from '../words.js';
import { plural } from './view-helpers.js';
import { el } from './dom.js';

export { byRayon, repeatsRayon };

/** S68 : une salle s'annonce même seule (sa couleur dit où l'on est) ; un rayon du Classique, non. */
export const hasRayons = (groups) => rayons(groups) || Boolean(groups[0]?.salle);

/** Total d'un rayon : catégories et volumes ; hors du Classique, les volumes seulement (le nombre seul est écrit au Cabinet). */
export function rayonTotal(groups, ctx) {
  const total = groups.reduce((sum, { items }) => sum + items.length, 0);
  return (ctx.style ?? 'classique') === 'classique' ? rayonCount(groups) : bandTotal(total, ctx);
}

/** Total écrit à côté du titre d'une bande : au Cabinet, le nombre seul (« volumes » est lu, pas écrit). */
export const bandTotal = (total, ctx) => (ctx.style === 'cabinet'
  ? el('span', {}, total.toLocaleString('fr'), el('span', { className: 'visually-hidden' }, ` volume${total > 1 ? 's' : ''}`)) : plural(total, 'volume'));

const FOLDED_FILL = '220px'; // largeur réclamée par une partie repliée : elle partage une rangée avec d'autres
const LONG_NAME = 26; // caractères : au-delà, un titre géant prendrait l'écran
const FOLD_DURATION = 320; // ms, comme la transition de .fold-body

/** Identifiant de corps (aria-controls) tiré d'une clé : court, stable, sans caractère spécial. */
const bodyId = (key) => {
  let hash = 0;
  for (const char of key) hash = (Math.imul(hash, 31) + char.codePointAt(0)) | 0;
  return `fold-${(hash >>> 0).toString(36)}`;
};

/** Bouton d'en-tête : marque qui pivote, puis le libellé. */
function foldButton(key, label, ctx) {
  return el('button', {
    type: 'button',
    className: 'shelf-fold',
    'data-fold': key,
    'aria-expanded': 'true',
    'aria-controls': bodyId(key),
    onclick: () => ctx.folding.onFold(key),
  }, el('span', { className: 'fold-mark icon icon-chevron', 'aria-hidden': 'true' }), ...label);
}

/**
 * Section repliable : en-tête (titre de niveau level, compte à droite) et corps.
 * Sans ctx.folding (recherche), un simple titre et un corps fixe.
 */
export function foldSection({ key, className, level, label, count, content, fill, salle, bare = false }, ctx) {
  // Seule catégorie d'un rayon, au même nom (« Films › Films ») : pas de second titre, le rayon suffit.
  if (bare) return el('section', { className: `${className} fold-bare` }, ...content);
  const heading = el(`h${level}`, {}, ...(ctx.folding ? [foldButton(key, label, ctx)] : label));
  const name = String(label.at(-1));
  heading.style.setProperty('--long', longestWord(name)); // S70 : taille du titre au Cabinet
  if (name.length > LONG_NAME) heading.dataset.long = '';
  const body = el('div', { className: 'fold-body' }, el('div', { className: 'fold-inner' }, ...content));
  if (ctx.folding) body.id = bodyId(key);
  const section = el('section', { className: `${className} fold-section` },
    el('div', { className: `shelf-head${level === 2 && className.includes('rayon') ? ' rayon-head' : ''}` }, heading, el('span', { className: 'fold-total' }, count)),
    body);
  if (ctx.folding) section.dataset.foldSection = key;
  if (salle) section.dataset.salle = salle; // S68 : couleur de la salle (css/cabinet.css)
  if (fill) {
    section.dataset.fill = fill;
    section.style.setProperty('--fill', fill);
  }
  return section;
}

/** Étiquette d'une catégorie en tablettes continues (S48), sur le chant de la planche : bouton si le repli est permis. */
export function foldTag({ key, name, rayon, count }, ctx) {
  const label = [rayon ? el('span', { className: 'kicker' }, rayon) : '', rayon ? ' ' : '', name,
    el('span', { className: 'fold-count' }, el('span', { className: 'visually-hidden' }, ', '), count.toLocaleString('fr'), el('span', { className: 'visually-hidden' }, ` volume${count > 1 ? 's' : ''}`))];
  const tag = el('h3', { className: 'shelf-tag', title: rayon ? `${rayon} › ${name}` : name }, ...(ctx.folding ? [foldButton(key, label, ctx)] : label));
  if (ctx.folding) tag.dataset.foldPlate = key;
  return tag;
}

/**
 * « Tout replier », « Tout déplier ». Avec des rayons, replier tout replie les rayons (il reste leur liste, d'un coup
 * d'œil) ; déplier tout déplie rayons et catégories. Sans rayon, les catégories.
 */
// S40 (D9) : la barre d'accès aux rayons a été retirée le 2026-12-21 à la demande de l'utilisateur (filtres et
// repli suffisent).

export function foldTools(groups, ctx) {
  if (!ctx.folding || groups.length < 2) return '';
  const categories = groups.map(ctx.folding.keyOf);
  const rayons = hasRayons(groups) ? [...new Set(groups.map(({ rayon }) => rayon))].map(ctx.folding.rayonKeyOf) : [];
  const primary = rayons.length > 1 ? rayons : categories;
  const all = [...rayons, ...categories];
  const tool = (label, fold, keys) => el('button', {
    type: 'button', className: 'link', 'data-fold-all': fold ? 'replier' : 'deplier',
    onclick: () => ctx.folding.onFoldAll(keys, fold),
  }, label);
  const tools = el('div', { className: 'shelf-tools' }, tool('Tout replier', true, primary), tool('Tout déplier', false, all));
  tools.dataset.primary = JSON.stringify(primary);
  tools.dataset.all = JSON.stringify(all);
  return tools;
}

/**
 * Met la vue en accord avec les clés repliées, sans la redessiner. animate : false au premier rendu (rien n'est
 * encore affiché : pas de transition), true après un geste (la largeur --fill ne se réduit qu'une fois la hauteur
 * repliée, pour que les parties voisines ne sautent pas pendant le mouvement).
 */
export function syncFolds(root, folded, { animate = false } = {}) {
  for (const section of root.querySelectorAll('[data-fold-section]')) {
    const key = section.dataset.foldSection;
    const isFolded = folded.has(key);
    const was = section.classList.contains('is-folded');
    section.classList.toggle('is-folded', isFolded);
    const button = section.querySelector(`[data-fold="${CSS.escape(key)}"]`);
    button?.setAttribute('aria-expanded', String(!isFolded));
    if (button) button.title = isFolded ? 'Déplier' : 'Replier';
    const body = section.querySelector(':scope > .fold-body');
    if (body) body.inert = isFolded;
    const { fill } = section.dataset;
    if (!fill) continue;
    if (!isFolded) section.style.setProperty('--fill', fill);
    else if (!animate || was) section.style.setProperty('--fill', FOLDED_FILL);
    else setTimeout(() => section.classList.contains('is-folded') && section.style.setProperty('--fill', FOLDED_FILL), FOLD_DURATION);
  }
  for (const plate of root.querySelectorAll('[data-fold-plate]')) {
    const key = plate.dataset.foldPlate;
    const isFolded = folded.has(key);
    plate.classList.toggle('is-folded', isFolded);
    plate.querySelector('[data-fold]')?.setAttribute('aria-expanded', String(!isFolded));
    // Dos et étiquettes de série de la catégorie : ils s'amincissent jusqu'à disparaître (css/shelf.css, .folded-out).
    for (const member of root.querySelectorAll(`[data-in="${CSS.escape(key)}"]`)) {
      member.classList.toggle('folded-out', isFolded);
      member.inert = isFolded;
    }
  }
  for (const tools of root.querySelectorAll('.shelf-tools')) {
    const primary = JSON.parse(tools.dataset.primary ?? '[]');
    const all = JSON.parse(tools.dataset.all ?? '[]');
    tools.querySelector('[data-fold-all="replier"]').disabled = primary.every((key) => folded.has(key));
    tools.querySelector('[data-fold-all="deplier"]').disabled = !all.some((key) => folded.has(key));
  }
}
