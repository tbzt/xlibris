// Jour de l'appareil (S86, revue d'expérience n° 4, G2) : une lecture finie à 0 h 45 est datée du jour même, pas de la veille,
// comme le ferait l'heure universelle de toISOString(). Fonction pure.

const two = (number) => String(number).padStart(2, '0');

/** Jour AAAA-MM-JJ d'un instant (Date ou texte ISO), à l'heure de l'appareil ; sans argument, aujourd'hui. Un jour seul reste tel quel. */
export function localDay(instant = new Date()) {
  if (typeof instant === 'string' && !instant.includes('T')) return instant.slice(0, 10);
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
