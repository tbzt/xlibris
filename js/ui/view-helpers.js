// Outils partagés par les trois vues de la collection.

import { countOf } from '../words.js';
import { el } from './dom.js';

export const plural = (count, word) => countOf(count, word);

const names = new Map();

/**
 * Nom de transition stable pour un volume : il permet au navigateur d'animer son déplacement
 * d'un rangement à l'autre. view le limite à une même vue (S46, D41) : sinon un dos s'étirait en couverture en passant
 * de l'étagère au mur. Vide quand l'animation est désactivée (grandes collections).
 */
export function transitionName(id, animate, view) {
  if (!animate) return '';
  if (!names.has(id)) names.set(id, `vol-${names.size}`);
  return `${view}-${names.get(id)}`;
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Les transitions animées sont-elles possibles (navigateur) et acceptées (réglage du système) ? */
export const canTransition = () => Boolean(document.startViewTransition) && !reducedMotion.matches;

/**
 * Exécute change() dans une transition animée si le navigateur la propose et que l'utilisateur l'accepte.
 * Retourne la transition (S39 : pour défaire ce qui n'a servi qu'à elle), ou null.
 */
export function withTransition(change) {
  if (!canTransition()) {
    change();
    return null;
  }
  return document.startViewTransition(change);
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

