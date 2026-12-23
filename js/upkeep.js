// Entretien, une chose à la fois (S76) : quelle tâche montrer maintenant. Fonctions pures.

/**
 * Sortes de tâches, la plus utile d'abord : ce que la bibliothèque sait déjà remplir seule, les fiches fausses, ce que les sources
 * peuvent remplir, puis ce qui se tranche. Dix rubriques et des centaines de lignes ne disent pas par où commencer.
 */
export const TASK_ORDER = ['local', 'autre', 'code', 'titre', 'tome', 'serie', 'genre', 'champs', 'doublon', 'desaccord', 'incomplet'];
/** Au-delà, on passe à une autre sorte : cent codes faux ne doivent pas cacher tout le reste. */
export const IN_A_ROW = 5;

/**
 * queues : { sorte: [{ cle, … }] } ; skipped : clés passées pendant cette visite ; done : { sorte: nombre de tâches vues }.
 * → { sorte, tache, reste } ou null s'il n'y a plus rien à montrer.
 */
export function pickTask(queues, { skipped = new Set(), done = {} } = {}) {
  let best = null;
  for (const sorte of TASK_ORDER) {
    const waiting = (queues[sorte] ?? []).filter(({ cle }) => !skipped.has(cle));
    if (!waiting.length) continue;
    const round = Math.floor((done[sorte] ?? 0) / IN_A_ROW);
    if (!best || round < best.round) best = { sorte, tache: waiting[0], reste: waiting.length, round };
  }
  if (!best) return null;
  const { round, ...task } = best;
  return task;
}
