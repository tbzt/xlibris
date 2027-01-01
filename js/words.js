// Accords et élisions dans les textes d'interface. Nombres (S42, revue design n° 4, D25) : « aucun volume », « 1 volume »,
// « 3 volumes » plutôt que « volume(s) ». Module pur, partagé par les vues et les modules sans navigateur.

/**
 * « 1 volume », « 3 volumes », « 1 245 volumes » ; `many` pour un pluriel irrégulier (« 2 cotes relevées » s'écrit
 * avec des mots déjà accordés : countOf(n, 'cote relevée', 'cotes relevées')). Avec `none`, zéro s'écrit en toutes
 * lettres (« aucun volume », « aucune photo »).
 */
export function countOf(count, one, many = `${one}s`, { none } = {}) {
  if (count === 0 && none) return none;
  return `${count.toLocaleString('fr')} ${count > 1 ? many : one}`;
}

/** Accord d'un mot ou d'un participe seul : agree(2, 'estimé') → « estimés ». */
export const agree = (count, one, many = `${one}s`) => (count > 1 ? many : one);

/**
 * « de » ou « d' » devant un nom (S43, revue design n° 5, D33) : « d'Artiste fictif », « d'Hergé », « de Moebius ».
 * Le h est traité comme muet (cas le plus courant pour les noms propres).
 */
export const ofName = (name) => (/^[aeiouyhàâäéèêëîïôöùûüœæ]/i.test(name) ? `d'${name}` : `de ${name}`);

/** Majuscule initiale : « emprunté » → « Emprunté ». */
export const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

const EDITION_AT_END = /[\s,:(–-]*\b((?:\d+\s*(?:e|è|ème|eme|ère|re|nd|rd|th)|nouvelle|seconde|deuxième|troisième|quatrième|cinquième)\s+[ée]dition)\b\)?\s*$/i;

/**
 * Nom et mention d'édition qui le termine : « Shadowrun deuxième édition » → { name: 'Shadowrun', edition: 'deuxième
 * édition' } ; edition null si le nom n'en porte pas. Sans nom restant, rien n'est séparé.
 */
export function splitEdition(text) {
  const match = text.match(EDITION_AT_END);
  const name = match ? text.slice(0, match.index).trim() : '';
  return name ? { name, edition: match[1] } : { name: text.trim(), edition: null };
}

/** Longueur du mot le plus long (S70) : un titre géant rétrécit pour lui plutôt que de le couper n'importe où. */
export const longestWord = (text) => Math.max(1, ...String(text ?? '').split(/[\s\-–—/]+/).map((word) => word.length));

/** Une longue liste de noms (S157) : les premiers, puis le reste ; jamais « et 1 autre », qui prendrait la place du nom. */
export const firstNames = (list, shown = 3) => (list.length > shown + 1 ? [list.slice(0, shown), list.slice(shown)] : [list, []]);

/**
 * Texte long (S157) : [début, suite], où début + suite est exactement le texte. Coupé entre deux paragraphes, sinon à la fin d'une
 * phrase, à défaut entre deux mots ; suite vide si le texte tient, ou s'il resterait trop peu à lire.
 */
export function splitLong(text, { min = 140, max = 420, left = 120 } = {}) {
  if (text.length <= max) return [text, ''];
  const paragraph = text.lastIndexOf('\n\n', max);
  const ends = [...text.slice(0, max + 1).matchAll(/[.!?…]["»”)]*(?=\s)/g)].map((found) => found.index + found[0].length);
  const cut = paragraph >= min ? paragraph : ends.at(-1) >= min ? ends.at(-1) : text.slice(0, max).search(/\s+\S*$/);
  return cut > 0 && text.length - cut >= left ? [text.slice(0, cut), text.slice(cut)] : [text, ''];
}

/**
 * S185 : « auteurice », « auteur·ice », « joueureuses » → « auteur », « auteurs », « joueurs », pour comparer deux écritures d'un même mot,
 * jamais pour l'afficher. text : déjà en minuscules et sans accents, signes changés en espaces.
 */
export const withoutGender = (text) => text.replace(/eur(?: ?(?:r?ice|trice|r?euse))?(?: ?s)?(?![\p{L}\p{N}])/gu, (found) => (/s$/.test(found) ? 'eurs' : 'eur'));
