// Codes-barres et ISBN : nettoyage, contrôle, conversion entre ISBN-10 et ISBN-13.

/** Garde les chiffres (et un X final d'ISBN-10). */
export const cleanCode = (input) => String(input).toUpperCase().replace(/[^0-9X]/g, '').replace(/X(?=.)/g, '');

function isbn10CheckDigit(nine) {
  const sum = [...nine].reduce((total, digit, index) => total + (10 - index) * Number(digit), 0);
  const check = (11 - (sum % 11)) % 11;
  return check === 10 ? 'X' : String(check);
}

function ean13CheckDigit(twelve) {
  const sum = [...twelve].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return String((10 - (sum % 10)) % 10);
}

export const isValidIsbn10 = (code) => /^\d{9}[\dX]$/.test(code) && isbn10CheckDigit(code.slice(0, 9)) === code[9];
export const isValidEan13 = (code) => /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === code[12];
/** EAN-8 (petits emballages) : même clé que l'EAN-13, sur des chiffres alignés à droite. */
export const isValidEan8 = (code) => /^\d{8}$/.test(code) && isValidEan13(code.padStart(13, '0'));

/** UPC-E (UPC abrégé, 8 chiffres imprimés) → UPC-A à 12 chiffres ; null si la clé ne correspond pas. */
export function expandUpcE(code) {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [system, a, b, c, d, e, last, check] = code;
  const body = '012'.includes(last) ? `${a}${b}${last}0000${c}${d}${e}`
    : last === '3' ? `${a}${b}${c}00000${d}${e}`
      : last === '4' ? `${a}${b}${c}${d}00000${e}` : `${a}${b}${c}${d}${e}0000${last}`;
  const upc = `${system}${body}${check}`;
  return isValidEan13(`0${upc}`) ? upc : null;
}

/**
 * Code d'un périodique : 977 (tiré de l'ISSN), ou 378 et 379 pour la presse française (S171). Il désigne le titre, pas le
 * numéro : deux numéros d'un même magazine le partagent (S50). Ce qu'il porte : js/press-code.js.
 */
export const isPeriodical = (input) => /^(?:37[89]|977)\d{10}$/.test(cleanCode(input ?? ''));

export const isbn10To13 = (isbn10) => {
  const twelve = `978${isbn10.slice(0, 9)}`;
  return twelve + ean13CheckDigit(twelve);
};

/** Seuls les ISBN-13 en 978 ont un équivalent ISBN-10. */
export const isbn13To10 = (isbn13) => (isbn13.startsWith('978')
  ? isbn13.slice(3, 12) + isbn10CheckDigit(isbn13.slice(3, 12))
  : null);

/**
 * Identifie un code saisi ou scanné.
 * Retourne { kind: 'isbn' | 'ean' | 'upc', code, isbn13?, isbn10? } ou null si le code est invalide.
 */
export function parseCode(input) {
  const code = cleanCode(input);
  if (code.length === 10 && isValidIsbn10(code)) {
    return { kind: 'isbn', code, isbn13: isbn10To13(code), isbn10: code };
  }
  if (code.length === 13 && isValidEan13(code)) {
    if (/^97[89]/.test(code)) return { kind: 'isbn', code, isbn13: code, isbn10: isbn13To10(code) };
    return { kind: 'ean', code };
  }
  if (code.length === 12 && isValidEan13(`0${code}`)) return { kind: 'upc', code };
  if (isValidEan8(code)) return { kind: 'ean', code };
  return null;
}

/** Les formes d'un code-barres hors ISBN : [EAN-13, UPC-A] (l'UPC n'existe que si l'EAN commence par 0) ; null pour un ISBN. */
export function barcodeForms(input) {
  const parsed = parseCode(input);
  if (!parsed || parsed.kind === 'isbn') return null;
  const ean = parsed.kind === 'upc' ? `0${parsed.code}` : parsed.code;
  return ean.length === 13 && ean.startsWith('0') ? [ean, ean.slice(1)] : [ean];
}
