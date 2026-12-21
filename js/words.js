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
