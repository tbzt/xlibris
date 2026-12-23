// Entre deux versions de l'application (S77). Un document est réécrit en entier à chaque geste : un appareil en retard effaçait
// donc les champs qu'il ne connaissait pas, écrits par un appareil à jour. Il les garde maintenant tels quels. Fonctions pures.

/** Champs que cette version sait lire et écrire dans une lecture personnelle. Un champ connu et absent a été retiré exprès. */
export const KNOWN_READING = {
  '': ['bibliotheque', 'item', 'lecture', 'etats', 'parties', 'suivi', 'avis', 'ecoute', 'volume', 'maj', 'lecteur'],
  lecture: ['statut', 'debut', 'fin', 'passees'],
  suivi: ['page', 'pourcent', 'le', 'notes'],
  avis: ['note', 'texte'],
  ecoute: ['prefere', 'derniere', 'passees'],
};

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
/** Ce que known ne nomme pas. */
export const unknownOf = (value, known) => Object.fromEntries(Object.entries(isObject(value) ? value : {}).filter(([name]) => !known.includes(name)));

/**
 * Lecture à écrire, avec ce que l'ancienne portait d'inconnu. next : null quand il n'y a plus rien de connu à garder ; le document
 * reste alors s'il portait autre chose. emptied() : la lecture vide à écrire dans ce cas.
 */
export function carryReading(next, previous, emptied) {
  const extra = unknownOf(previous, KNOWN_READING['']);
  if (!next && !Object.keys(extra).length) return null;
  const record = { ...extra, ...(next ?? emptied()) };
  for (const part of Object.keys(KNOWN_READING).filter(Boolean)) {
    if (!isObject(record[part])) continue; // partie retirée : ce qu'elle portait d'inconnu part avec elle
    record[part] = { ...unknownOf(previous?.[part], KNOWN_READING[part]), ...record[part] };
  }
  return record;
}

/** Compare deux versions « 1.61.0 » : négatif si a est plus ancienne ; une version illisible vaut la plus ancienne. */
export function compareVersions(a, b) {
  const parts = (text) => (/^\d+\.\d+\.\d+$/.test(text ?? '') ? text.split('.').map(Number) : [0, 0, 0]);
  const [left, right] = [parts(a), parts(b)];
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}
