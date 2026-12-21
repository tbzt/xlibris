// Repli des étagères et du mur (S37, étendu en S38) : deux niveaux, le rayon (Livres, Musique…) puis la catégorie.
//
// Rendu : chaque partie repliable est une section [data-fold-section=clé] dont le corps (.fold-body) se replie en
// hauteur (grille 1fr → 0fr, css/shelf.css) ; l'en-tête porte le bouton [data-fold=clé]. Replier ne redessine rien :
// syncFolds() change classes et attributs, la transition CSS fait le reste (aucune si l'utilisateur réduit les
// animations). En tablettes continues, une catégorie n'est qu'une plaque suivie de ses dos [data-in=clé] : ils
// s'amincissent jusqu'à disparaître, et les suivants glissent à leur place.
//
// ctx.folding (collection.js) : { keyOf(group), rayonKeyOf(rayon), folded: Set, onFold(key), onFoldAll(keys, fold) },
// absent pendant une recherche ou un filtre (tout déplié, aucun résultat caché).

import { byRayon, hasRayons, rayonCount, repeatsRayon } from '../folding.js';
import { el } from './dom.js';

export { byRayon, hasRayons, rayonCount, repeatsRayon };

const FOLDED_FILL = '220px'; // largeur réclamée par une partie repliée : elle partage une rangée avec d'autres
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
  }, el('span', { className: 'fold-mark', 'aria-hidden': 'true' }, '▾'), ...label);
}

/**
 * Section repliable : en-tête (titre de niveau level, compte à droite) et corps.
 * Sans ctx.folding (recherche), un simple titre et un corps fixe.
 */
export function foldSection({ key, className, level, label, count, content, fill, bare = false, rayon = null }, ctx) {
  // Seule catégorie d'un rayon, au même nom (« Films › Films ») : pas de second titre, le rayon suffit.
  if (bare) return el('section', { className: `${className} fold-bare` }, ...content);
  const heading = el(`h${level}`, {}, ...(ctx.folding ? [foldButton(key, label, ctx)] : label));
  const body = el('div', { className: 'fold-body' }, el('div', { className: 'fold-inner' }, ...content));
  if (ctx.folding) body.id = bodyId(key);
  const section = el('section', { className: `${className} fold-section` },
    el('div', { className: `shelf-head${level === 2 && className.includes('rayon') ? ' rayon-head' : ''}` }, heading, el('span', { className: 'fold-total' }, count)),
    body);
  if (ctx.folding) section.dataset.foldSection = key;
  if (rayon) section.dataset.rayon = rayon; // cible de la barre des rayons (S40)
  if (fill) {
    section.dataset.fill = fill;
    section.style.setProperty('--fill', fill);
  }
  return section;
}

/** Plaque d'une catégorie en tablettes continues (bouton si le repli est permis). */
export function foldPlate({ key, name, rayon, count }, ctx) {
  const label = [rayon ? el('span', { className: 'kicker' }, rayon) : '', rayon ? ' ' : '', name,
    el('span', { className: 'fold-count' }, ` (${count})`)];
  const li = el('li', { className: 'shelf-divider' },
    el('h3', { title: rayon ? `${rayon} › ${name}` : name }, ...(ctx.folding ? [foldButton(key, label, ctx)] : label)));
  if (ctx.folding) li.dataset.foldPlate = key;
  return li;
}

/**
 * « Tout replier », « Tout déplier ». Avec des rayons, replier tout replie les rayons (il reste leur liste, d'un coup
 * d'œil) ; déplier tout déplie rayons et catégories. Sans rayon, les catégories.
 */
/**
 * S40 (revue design n° 3, D9) : accès direct aux rayons, à partir de trois : « Livres · Musique · Films… ».
 * Des boutons, pas des ancres : l'adresse (#/…) sert à la navigation entre écrans.
 */
export function rayonJumps(groups) {
  if (!hasRayons(groups)) return '';
  const rayons = byRayon(groups).map(({ rayon }) => rayon);
  if (rayons.length < 3) return '';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return el('div', { className: 'rayon-jumps', role: 'navigation', 'aria-label': 'Aller au rayon' },
    ...rayons.map((rayon) => el('button', {
      type: 'button',
      onclick: (event) => {
        const target = event.currentTarget.closest('.folding-view')?.querySelector(`[data-rayon="${CSS.escape(rayon)}"]`);
        target?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
        target?.querySelector('[data-fold]')?.focus({ preventScroll: true });
      },
    }, rayon)));
}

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
    // Dos et serre-livres de la catégorie : ils s'amincissent jusqu'à disparaître (css/shelf.css, .folded-out).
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
