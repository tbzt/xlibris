// Jeux (S35) : nombre de joueurs, durée d'une partie, âge minimum. Fonctions pures.
//
// Modèle : meta.joueursMin, meta.joueursMax, meta.dureeMin, meta.dureeMax (minutes), meta.ageMin, meta.mecanismes.
// Une borne peut manquer : Philibert donne des tranches (« moins de 30mn » : 30 au plus, sans minimum).

/** Nombre écrit à la française (« 1,5 ») ; NaN si illisible. */
const toNumber = (text) => Number(String(text).replace(',', '.'));

/** Minutes d'une durée écrite « 30mn », « 1h », « 1 h 30 », « 90 min » ; null si illisible. */
export function minutesOf(text) {
  const value = String(text ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const hours = value.match(/^(\d+(?:[.,]\d+)?)\s*h(?:eures?)?\s*(\d+)?\s*(?:mn|min)?$/);
  if (hours) return Math.round(toNumber(hours[1]) * 60 + Number(hours[2] ?? 0));
  const minutes = value.match(/^(\d+)\s*(?:mn|min|minutes?)?$/);
  return minutes ? Number(minutes[1]) : null;
}

/**
 * Intervalle saisi ou lu : « 2 à 4 », « 2-4 », « 3 », « jusqu'à 30 », « moins de 30 », « dès 10 », « plus de 2h », « 10+ ».
 * unit : 'nombre' ou 'minutes' (accepte alors « 30mn », « 1h »). Retour [min, max] (null pour une borne absente),
 * [null, null] pour un texte vide ; lève une erreur si le texte est illisible.
 */
export function parseRange(text, unit = 'nombre') {
  const value = String(text ?? '').toLowerCase().replace(/joueu(?:reuses?|rs?|ses?)|ans?\b|\s+/g, ' ').trim();
  if (!value) return [null, null];
  const read = (part) => {
    const number = unit === 'minutes' ? minutesOf(part) : (/^\d+$/.test(part.trim()) ? Number(part) : null);
    if (number == null || !Number.isFinite(number)) throw new Error(`« ${text} » : valeur illisible (ex. 2 à 4).`);
    return number;
  };
  const upTo = value.match(/^(?:jusqu'à|jusqu’à|moins de|≤|<)\s*(.+)$/);
  if (upTo) return [null, read(upTo[1])];
  const from = value.match(/^(?:dès|des|à partir de|a partir de|plus de|≥|>)\s*(.+)$/) ?? value.match(/^(.+?)\s*\+$/);
  if (from) return [read(from[1]), null];
  const both = value.split(/\s+à\s+|\s+a\s+|\s*-\s*|\s*–\s*/);
  if (both.length === 2) {
    const [min, max] = both.map(read);
    if (max < min) throw new Error(`« ${text} » : le maximum est plus petit que le minimum.`);
    return [min, max];
  }
  const single = read(value);
  return [single, single];
}

/** « 2 à 4 », « 2 », « jusqu'à 30 », « dès 120 » ; '' sans valeur. format : écriture d'une valeur. */
export function rangeText(min, max, format = String) {
  if (min == null && max == null) return '';
  if (min == null) return `jusqu'à ${format(max)}`;
  if (max == null) return `dès ${format(min)}`;
  return min === max ? format(min) : `${format(min)} à ${format(max)}`;
}

/** Minutes → « 45 min », « 1 h », « 1 h 30 ». */
export const minutesText = (minutes) => {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
};

/** Ligne de la fiche : « 2 à 4 joueureuses », « 1 joueureuse ». */
export function playersText({ joueursMin, joueursMax }) {
  const text = rangeText(joueursMin, joueursMax);
  if (!text) return null;
  const one = (joueursMax ?? joueursMin) === 1;
  return `${text} ${one ? 'joueureuse' : 'joueureuses'}`;
}

export const durationText = ({ dureeMin, dureeMax }) => rangeText(dureeMin, dureeMax, minutesText) || null;
export const ageText = ({ ageMin }) => (ageMin != null ? `dès ${ageMin} ans` : null);

/**
 * Bandeau de Philibert (« product-top-features », relevé le 2026-12-20 sur quatre jeux) :
 * « à partir de 10 ans », « moins de 30mn », « 30mn à 1h », « 2 à 4 joueurs », « 1 joueur », et la langue.
 * Retour : champs meta reconnus.
 */
export function philibertTopFeatures(labels) {
  const fields = {};
  for (const label of labels) {
    const text = label.toLowerCase().trim();
    try {
      if (/joueurs?$/.test(text)) [fields.joueursMin, fields.joueursMax] = parseRange(text);
      else if (/\bans$/.test(text)) [fields.ageMin] = parseRange(text);
      else if (/\d\s*(mn|min|h)\b/.test(text)) [fields.dureeMin, fields.dureeMax] = parseRange(text, 'minutes');
    } catch { /* libellé inattendu : ignoré */ }
  }
  return fields;
}
