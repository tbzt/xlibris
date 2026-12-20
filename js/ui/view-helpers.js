// Outils partagés par les trois vues de la collection.

import { el } from './dom.js';

export const plural = (count, word) => `${count.toLocaleString('fr')} ${word}${count > 1 ? 's' : ''}`;

const names = new Map();

/**
 * Nom de transition stable pour un volume : il permet au navigateur d'animer son déplacement
 * d'un rangement ou d'une vue à l'autre. Vide quand l'animation est désactivée (grandes collections).
 */
export function transitionName(id, animate) {
  if (!animate) return '';
  if (!names.has(id)) names.set(id, `vol-${names.size}`);
  return names.get(id);
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Exécute change() dans une transition animée si le navigateur la propose et que l'utilisateur l'accepte. */
export function withTransition(change) {
  if (!document.startViewTransition || reducedMotion.matches) {
    change();
    return;
  }
  document.startViewTransition(change);
}

/** '2026-12-19' → « 19 décembre 2026 ». */
export const formatDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('fr', { day: 'numeric', month: 'long', year: 'numeric' });

/** Lien direct vers le PDF d'un volume (S26 : liste et mur), ou '' ; s'ouvre dans un nouvel onglet. */
export function pdfLink(item) {
  if (!item.pdf?.lien) return '';
  return el('a', {
    className: 'pdf-link',
    href: item.pdf.lien,
    target: '_blank',
    rel: 'noopener noreferrer',
    'aria-label': `Ouvrir le PDF de ${item.meta.titre}${item.pdf.service ? ` (${item.pdf.service})` : ''}`,
  }, 'PDF');
}

/** Titre d'un groupe de l'étagère ou du mur ; rangement par rayon (S27) : le rayon en surtitre (« Livres », puis « Romans »). */
export const groupTitle = (name, rayon) => el('h2', {}, rayon ? el('span', { className: 'kicker' }, rayon) : '', rayon ? ' ' : '', name);
