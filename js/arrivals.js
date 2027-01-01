// Réponses de plusieurs sources, montrées à mesure qu'elles arrivent (S193). Sans accès à l'écran ni au réseau.
//
// Attendre la plus lente (douze secondes mesurées) cachait celles qui avaient déjà répondu. On patiente un instant, pour classer ensemble les plus
// rapides, puis on montre ; ensuite chaque nouvelle réponse s'ajoute.

const PATIENCE = 900; // ms

/**
 * asks : les demandes lancées (promesses). show({ values, failures, waiting }) : réponses reçues (une liste par source, dans l'ordre des
 * demandes), messages d'échec, nombre de demandes encore en route. Premier appel dès qu'il y a de quoi montrer, la patience passée ;
 * dernier appel avec waiting à 0. isCurrent() faux : une autre recherche a commencé, plus rien n'est montré.
 */
export async function asTheyCome(asks, show, { patience = PATIENCE, isCurrent = () => true } = {}) {
  const values = asks.map(() => null);
  const failures = asks.map(() => null);
  let waiting = asks.length;
  let patient = true;
  const tell = () => { if (isCurrent()) show({ values: values.filter(Boolean), failures: failures.filter(Boolean), waiting }); };
  const timer = setTimeout(() => {
    patient = false;
    if (waiting) tell();
  }, patience);
  await Promise.all(asks.map(async (ask, index) => {
    try {
      values[index] = await ask ?? [];
    } catch (error) {
      failures[index] = error.message;
    }
    waiting -= 1;
    if (waiting && !patient) tell();
  }));
  clearTimeout(timer);
  tell();
}
