// Vue Catalogue (S137), au Classique seulement : le catalogue imprimé de la collection. Des feuillets ; à gauche une planche, à droite les
// notices en deux colonnes, au nom des auteurs. La planche et les vignettes sont des doubles : elles portent data-hero, jamais data-id.

import { describeItem, spineTitle } from '../spine.js';
import { trueRatio } from '../cover-ratio.js';
import { detailsOf, leavesOf, orderText, signedBy, whereabouts } from '../notice.js';
import { countOf } from '../words.js';
import { coverImage } from './cover.js';
import { el } from './dom.js';
import { foreEdge, lensEntry, lensOver } from './loupe.js';
import { byRayon, foldSection, foldTools, hasRayons, rayonTotal, repeatsRayon, syncFolds } from './fold-view.js';

const THUMBS_MIN = 60; // notices : en deçà, une catégorie se parcourt sans onglets de lettres
const wideScreen = window.matchMedia('(min-width: 64rem)');

/** « LE GUIN (Ursula K.) », en petites capitales. */
export const headNode = ({ famille, prenom }) => [el('span', { className: 'notice-head' }, famille), prenom ? ` (${prenom})` : ''];

function notice({ item, rang, lettre, tete }, ctx) {
  const where = whereabouts(item);
  const details = [signedBy(item).join(' et '), ...detailsOf(item)].filter(Boolean);
  return el('li', {},
    lettre ? el('span', { className: 'notice-letter', 'data-letter': lettre, 'aria-hidden': 'true' }, lettre) : '',
    el('button', {
      type: 'button', className: 'notice', 'aria-label': [describeItem(item), item.meta.auteurs?.join(', ')].filter(Boolean).join(', '), 'aria-expanded': String(item.id === ctx.selectedId), 'aria-controls': 'record',
      'data-id': item.id, onclick: () => ctx.onPick(item.id),
    }, el('span', { className: 'notice-number' }, rang.toLocaleString('fr')), ' ',
    ...(tete ? [...headNode(tete), ', '] : []), el('cite', {}, spineTitle(item)), details.length ? `, ${details.join(', ')}` : '', '.',
    where ? el('span', { className: 'notice-where' }, ` ${where.length < 16 ? where.replaceAll(' ', '\u00a0') : where}.`) : ''));
}

function figure(item, className, ctx) {
  const button = el('button', { type: 'button', className, 'aria-label': describeItem(item), 'aria-controls': 'record', 'aria-expanded': String(item.id === ctx.selectedId), 'data-hero': item.id, onclick: () => ctx.onHero(item.id) }, coverImage(item, { loading: 'lazy' }));
  button.style.setProperty('--ratio', trueRatio(item));
  return button;
}

function leaf({ notices, planche, vignettes, de, a }, name, ctx) {
  const { meta } = planche ?? {};
  return el('div', { className: `leaf${planche ? '' : ' no-plate'}${notices.length < 6 ? ' is-short' : ''}` },
    planche ? el('div', { className: 'leaf-plate' },
      el('p', { className: 'running-head', 'aria-hidden': 'true' }, 'Planche'),
      el('figure', {}, figure(planche, 'plate-cover', ctx),
        el('figcaption', {}, el('cite', {}, spineTitle(planche)), meta.auteurs?.length ? `, ${meta.auteurs.slice(0, 2).join(' et ')}` : '', '.',
          el('small', {}, [`Numéro ${notices.find(({ item }) => item === planche).rang.toLocaleString('fr')}`, meta.hauteur && `${meta.hauteur.toLocaleString('fr')} cm`].filter(Boolean).join(' · ')))),
      vignettes.length ? el('div', { className: 'leaf-strip' }, ...vignettes.map((item) => figure(item, 'strip-plate', ctx))) : '') : '',
    el('div', { className: 'leaf-text' },
      el('p', { className: 'running-head', 'aria-hidden': 'true' }, el('span', {}, name), el('span', {}, de === a ? de : `${de} – ${a}`)),
      el('ul', { className: 'notices' }, ...notices.map((entry) => notice(entry, ctx)))));
}

/** Onglets de lettres au bord de la page : grand écran, longues catégories seulement. */
function thumbs(leaves, name, section) {
  const letters = leaves.flatMap(({ notices }) => notices.filter(({ lettre }) => lettre).map(({ lettre }) => lettre));
  return el('div', { className: 'thumbs', role: 'group', 'aria-label': `${name}, par lettre` }, ...letters.map((letter) => el('button', {
    type: 'button', 'aria-label': letter === '#' ? 'Chiffres et signes' : `Lettre ${letter}`,
    onclick: () => {
      const target = section().querySelector(`[data-letter="${letter}"]`);
      target.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      target.parentElement.querySelector('.notice').focus({ preventScroll: true });
    },
  }, letter)));
}

/** Les onglets des lettres de la page qu'on lit sont noircis, comme dans un dictionnaire. */
function followLetters(tabs, nodes, leaves) {
  const of = new Map(nodes.map((node, index) => [node, leaves[index].lettres]));
  const watcher = new IntersectionObserver((entries) => {
    const entry = entries.find(({ isIntersecting }) => isIntersecting);
    if (entry) for (const tab of tabs.children) tab.toggleAttribute('data-here', of.get(entry.target).has(tab.textContent));
  }, { rootMargin: '-30% 0px -69% 0px' });
  for (const node of nodes) watcher.observe(node);
}

function category(group, ctx, level, bare) {
  const { name, rayon, items } = group;
  const leaves = leavesOf(items);
  ctx.entries.push(...leaves.flatMap(({ notices }) => notices.map((entry) => lensEntry(entry, name))));
  const tabs = wideScreen.matches && items.length >= THUMBS_MIN ? thumbs(leaves, name, () => section) : '';
  const nodes = leaves.map((entry) => leaf(entry, name, ctx));
  if (tabs) followLetters(tabs, nodes, leaves);
  const section = foldSection({
    key: ctx.folding?.keyOf(group), className: 'catalogue', level, label: level === 2 && rayon ? [el('span', { className: 'kicker' }, rayon), name] : [name], bare,
    count: `${countOf(items.length, 'volume')}, ${orderText(items)}`,
    content: [tabs, el('div', { className: 'leaves' }, ...nodes)],
  }, ctx);
  section.style.setProperty('--chars', name.length); // le titre tient sur une ligne de la page de droite
  return section;
}

/** Mêmes groupes et mêmes replis que l'étagère et le mur. */
export function renderCatalogue(container, groups, options) {
  const ctx = { ...options, entries: [] };
  const parts = hasRayons(groups)
    ? byRayon(groups).map(({ rayon, groups: members }) => foldSection({
      key: ctx.folding?.rayonKeyOf(rayon), className: 'rayon', level: 2, label: [rayon], count: rayonTotal(members, ctx),
      content: members.map((group) => category(group, ctx, 3, repeatsRayon(members))),
    }, ctx))
    : groups.map((group) => category(group, ctx, 2, false));
  const view = el('div', { className: 'folding-view catalogue-view' }, foldTools(groups, ctx), ...parts);
  if (ctx.folding) syncFolds(view, ctx.folding.folded);
  lensOver(view);
  const goTo = (id) => {
    const target = view.querySelector(`.notice[data-id="${CSS.escape(id)}"]`);
    view.querySelector('.notice.is-found')?.classList.remove('is-found');
    target?.classList.add('is-found');
    target?.scrollIntoView({ block: 'center' });
    target?.focus({ preventScroll: true });
  };
  container.replaceChildren(view, foreEdge(view, ctx.entries, { goTo }) ?? '');
}
