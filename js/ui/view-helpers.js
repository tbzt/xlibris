// Outils partagés par les trois vues de la collection.

import { countOf } from '../words.js';
import { el } from './dom.js';

export const plural = (count, word) => countOf(count, word);

const names = new Map();

const NAMED_MAX = 160; // volumes animés un à un, au plus : ce que montre un écran

/**
 * Nom de transition stable pour un volume : il permet au navigateur d'animer son déplacement d'un rangement à l'autre. La vue le
 * limite à elle-même (S46, D41) : sinon un dos s'étirait en couverture en passant de l'étagère au mur.
 * S154 : posé le temps d'une transition, aux seuls volumes visibles (data-morph="vue:id"). Tous l'étaient d'avance, et plus aucun
 * au-delà de 300 volumes : les grandes collections n'avaient pas de mouvement. first : le volume touché, nommé avant les autres.
 * Retourne de quoi les retirer.
 */
export function nameVisible(root, first = null) {
  const named = new Map();
  for (const node of [first, ...root.querySelectorAll('[data-morph]')]) {
    const key = node?.dataset?.morph;
    if (!key || named.has(key)) continue; // un même nom deux fois : la transition avorterait
    const { width, top, bottom, left, right } = node.getBoundingClientRect();
    if (!width || bottom < 0 || right < 0 || top > window.innerHeight || left > window.innerWidth) continue;
    if (!names.has(key)) names.set(key, `vol-${names.size}`);
    node.style.viewTransitionName = names.get(key);
    named.set(key, node);
    if (named.size >= NAMED_MAX) break;
  }
  return () => { for (const node of named.values()) node.style.viewTransitionName = ''; };
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Les transitions animées sont-elles possibles (navigateur) et acceptées (réglage du système) ? */
export const canTransition = () => Boolean(document.startViewTransition) && !reducedMotion.matches;

/**
 * Exécute change() dans une transition animée si le navigateur la propose et que l'utilisateur l'accepte.
 * Retourne la transition (S39 : pour défaire ce qui n'a servi qu'à elle), ou null. root : ses volumes visibles glissent un à un.
 */
export function withTransition(change, root = null) {
  if (!canTransition()) {
    change();
    return null;
  }
  if (!root) return document.startViewTransition(change);
  let clear = nameVisible(root);
  const transition = document.startViewTransition(() => {
    change();
    clear();
    clear = nameVisible(root);
  });
  transition.finished.finally(() => clear());
  return transition;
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

