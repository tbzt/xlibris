// Série et numéro de tome, tels que les catalogues les écrivent (S54). Fonctions pures.

const ROMAN = { i: 1, v: 5, x: 10, l: 50 };
function fromRoman(text) {
  const digits = [...text.toLowerCase()].map((letter) => ROMAN[letter]);
  return digits.reduce((sum, value, index) => sum + (value < (digits[index + 1] ?? 0) ? -value : value), 0);
}

/** « Tome 3 », « n°3 », « [86] », « T03 », « vol. 2 », « tome IV », « 10 » → '3', '3', '86'… ; null si ce n'est pas un numéro. */
export function volumeNumber(text) {
  const clean = String(text ?? '').trim().replace(/^\[|\]$/g, '').trim();
  const match = clean.match(/^(?:(?:tome|t\.?|volume|vol\.?|n[°o]\.?|livre|partie)\s*)?\[?0*(\d{1,4})\]?$/i);
  if (match) return match[1] || '0';
  const roman = clean.match(/^(?:tome|volume|vol\.?|livre)\s+([ivxl]+)$/i);
  return roman ? String(fromRoman(roman[1])) : null;
}

// « X - Tome 61 », « X, tome 3 : Sous-titre », « X T03 », « X (vol. 2) ». Un nombre seul n'est jamais pris pour un tome
// (« 1984 », « Marie #3 », « Les 4 filles… »).
const VOLUME_IN_TITLE = /^(.+?)[\s,:;.(\[–—-]+(?:tome|volume|vol\.?|t\.?(?=\s?\d))\s*0*(\d{1,3}|[IVXL]+(?![a-z]))\s*[)\]]?(?:\s*[:;,.–—-]+\s*(\S.*))?$/i;

/** Titre qui porte son numéro → { base, tome, rest } ; null sinon. */
export function splitVolume(title) {
  const match = String(title ?? '').match(VOLUME_IN_TITLE);
  if (!match) return null;
  const tome = /^\d/.test(match[2]) ? match[2] : String(fromRoman(match[2]));
  return { base: match[1].trim(), tome, rest: match[3]?.trim() || null };
}

/**
 * Champs d'une notice dont le titre porte le tome : série et tome en sont tirés s'ils manquent, et le titre en est
 * débarrassé (« James Cook - Tome 01 » → « James Cook », tome 1). Le titre propre du tome, s'il suit, devient le titre.
 */
export function withVolume(meta) {
  const found = splitVolume(meta?.titre);
  if (!found && meta?.titre && meta.tome == null) { // S173 : « Tome 1 », « Tome ll » (deux L pour deux I) en guise de sous-titre
    const said = String(meta.sousTitre ?? '').trim().replace(/^((?:tome|volume)\s+)([il]{1,3})$/i, (_, word, digits) => `${word}${'I'.repeat(digits.length)}`);
    const tome = /^(?:tome|volume|vol\.|t\.)/i.test(said) ? volumeNumber(said) : null;
    if (!tome) return meta;
    const { sousTitre, ...rest } = meta;
    return { ...rest, serie: meta.serie ?? meta.titre, tome };
  }
  if (!found) return meta;
  if (meta.tome != null && volumeNumber(meta.tome) !== found.tome) return meta; // la notice dit autre chose : on n'y touche pas
  return { ...meta, titre: found.rest ?? found.base, serie: meta.serie ?? found.base, tome: meta.tome ?? found.tome };
}
