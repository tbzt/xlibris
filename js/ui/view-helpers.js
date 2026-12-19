// Outils partagés par les trois vues de la collection.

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
