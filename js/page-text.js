// Une page en photo (S172) : la zone à lire, les passages du lecteur, et ce que le texte lu contient de sûr. Fonctions pures ; le lecteur
// lui-même est dans js/ocr.js.

import { parseCode } from './isbn.js';

// --- La zone entourée : fractions de l'image, telle qu'on la voit ({ x, y, l, h } entre 0 et 1) ---

const within = (value) => Math.min(1, Math.max(0, value));
const MIN_SIDE = 0.03; // en deçà, un simple toucher : pas une zone
/** Zone entre deux points, dans n'importe quel sens ; null si elle est trop petite pour en être une. */
export function zoneBetween(a, b) {
  const [x, y, right, bottom] = [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)].map(within);
  return right - x < MIN_SIDE || bottom - y < MIN_SIDE ? null : { x, y, l: right - x, h: bottom - y };
}
/** La même zone une fois la photo tournée d'un quart de tour à droite. */
export const turnZone = (zone) => zone && { x: 1 - zone.y - zone.h, y: zone.x, l: zone.h, h: zone.l };

/** Mises en page, dans l'ordre proposé ; psm : le mode du lecteur (mesures : docs/brief-magazines.md § 5). */
export const LAYOUTS = { bloc: { label: 'Un bloc', psm: '6' }, page: { label: 'Une page à colonnes', psm: '3' }, epars: { label: 'Des mots épars', psm: '11' } };
/** Sans choix de votre part. Même entourée, une zone de sommaire a des colonnes et des images (mesuré : 25 titres sur 27, contre 22 en « bloc »). */
export const DEFAULT_LAYOUT = 'page';

const SIDE_MAX = 2400; // px : au-delà, plus lent sans mieux lire
/** Le rectangle à découper dans la photo tournée (width × height), et sa taille pour le lecteur. */
export function cropOf(zone, width, height) {
  const { x, y, l, h } = zone ?? { x: 0, y: 0, l: 1, h: 1 };
  const [sw, sh] = [Math.max(1, Math.round(l * width)), Math.max(1, Math.round(h * height))];
  const scale = Math.min(1, SIDE_MAX / Math.max(sw, sh));
  return { sx: Math.round(x * width), sy: Math.round(y * height), sw, sh, width: Math.max(1, Math.round(sw * scale)), height: Math.max(1, Math.round(sh * scale)) };
}

/**
 * Demi-largeur du plus gros trait pris pour du texte, en points de l'image à lire : 9 pour une page photographiée en 1666 de large, où la mesure
 * a été faite. Au-delà, c'est une image ou une ombre.
 */
export const strokeOf = (side, scale) => Math.max(3, Math.round((9 * side * scale) / 1666));

// --- Les passages de secours, sur la photo telle quelle : gris, puis les canaux où le texte se détache le mieux ---

export const CHANNELS = ['gris', 'rouge', 'vert', 'bleu'];
export const greyOf = (r, g, b) => Math.round(0.299 * r + 0.587 * g + 0.114 * b);
export const GOOD_ENOUGH = 85; // confiance moyenne (sur 100) : inutile de recommencer
export const POOR = 50; // en deçà, l'encre seule n'a pas suffi : la photo telle quelle

/**
 * Répartition des valeurs d'un canal (256 cases) → { noir, blanc, sombre, ecart } : ses bornes, si le fond est sombre, et de combien l'encre s'en
 * détache. Un pour mille à chaque bout, pas davantage : quelques lignes sur une page claire en couvrent à peine un centième.
 */
export function spreadOf(counts) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  const at = (share) => {
    let seen = 0;
    for (let value = 0; value < 256; value += 1) {
      seen += counts[value];
      if (seen > 0 && seen >= share * total) return value;
    }
    return 255;
  };
  const [noir, milieu, blanc] = [at(0.001), at(0.5), at(0.999)];
  const sombre = milieu < (noir + blanc) / 2;
  return { noir, blanc, sombre, ecart: sombre ? blanc - milieu : milieu - noir };
}

/** spreads : { gris, rouge, vert, bleu } → [{ canal, noir, blanc, inverse }] ; le texte est toujours rendu sombre sur clair. */
export function passesFor(spreads) {
  const pass = (canal) => ({ canal, noir: spreads[canal].noir, blanc: spreads[canal].blanc, inverse: spreads[canal].sombre });
  return ['gris', ...CHANNELS.slice(1).sort((a, b) => spreads[b].ecart - spreads[a].ecart).slice(0, 2)].map(pass);
}
/** Valeur d'un point pour ce passage, contraste étiré. */
export const stretched = (value, { noir, blanc, inverse }) => {
  const share = within((value - noir) / Math.max(1, blanc - noir));
  return Math.round(255 * (inverse ? 1 - share : share));
};

/** Ce que vaut une lecture : les lettres des mots lus avec assurance. Une moyenne seule préférerait trois mots sûrs à une page entière. */
export const scoreOf = (words) => words.reduce((sum, { text, confidence }) => sum + (confidence >= 60 ? (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) * (confidence / 100) : 0), 0);

const lettersIn = (text) => text.match(/\p{L}/gu)?.length ?? 0;
/**
 * Lignes du lecteur ([[{ text, confidence }]]) → texte à relire. Une image ou un coin de table donne des miettes de deux lettres : une ligne reste si
 * elle a un mot de trois lettres, ou un nombre de quatre chiffres, lu avec assurance ; ses mots très douteux tombent.
 */
export function sureLines(lines) {
  const solid = ({ text, confidence }) => confidence >= 60 && (lettersIn(text) >= 3 || /\d{4}/.test(text));
  const kept = lines.filter((words) => words.some(solid)).map((words) => words.filter(({ confidence }) => confidence >= 10).map(({ text }) => text).join(' '));
  return cleanRead(kept.join('\n'));
}

const LARGE_LINE = 0.03; // part de la hauteur : plus petit, c'est du texte ordinaire, déjà lu en mieux
/** Les grandes lettres lues à part, ajoutées en tête si la première lecture ne les a pas. */
export function withTitles(read, large) {
  const plain = (text) => text.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const known = plain(read.texte);
  const more = large.lignes.filter(({ texte, taille }) => taille >= LARGE_LINE && !known.includes(plain(texte)));
  return more.length ? { ...read, texte: [...more.map(({ texte }) => texte), read.texte].filter(Boolean).join('\n'), lignes: [...more, ...read.lignes] } : read;
}

/** Texte rendu par le lecteur, sans les lignes où il n'a vu que des signes. */
export const cleanRead = (text) => String(text ?? '').split('\n').map((line) => line.trim().replace(/^(?:[.,;:|£*‘’'_~=]+\s+)+/, '')).filter((line, index, all) => (line ? /[\p{L}\p{N}]{2}|\d/u.test(line) : all[index - 1])).join('\n').replace(/\n{3,}/g, '\n\n').trim();

export const linesOf = (text) => String(text ?? '').split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);

// --- Ce qui se vérifie dans un texte lu ---

export function isValidIssn(input) {
  const code = String(input).toUpperCase().replace(/[^0-9X]/g, '');
  if (!/^\d{7}[\dX]$/.test(code)) return false;
  const rest = [...code.slice(0, 7)].reduce((sum, digit, index) => sum + Number(digit) * (8 - index), 0) % 11;
  return code[7] === (rest === 0 ? '0' : rest === 1 ? 'X' : String(11 - rest));
}

/**
 * ISBN et ISSN dont la clé de contrôle est juste. Un ISBN à 10 chiffres et un ISSN doivent aussi être annoncés par leur nom : un numéro de
 * téléphone ou « 1980-1998 » aurait une chance sur onze de passer.
 */
export function findCodes(text) {
  const found = { isbn: [], issn: [] };
  const plain = String(text ?? '').replace(/[‐‑–—]/g, '-');
  const named = (index, name) => new RegExp(name, 'i').test(plain.slice(Math.max(0, index - 24), index));
  for (const match of plain.matchAll(/(?<!\d)(?:97[89][\s-]?(?:\d[\s-]?){9}\d|(?:\d[ -]?){9}[\dXx])(?!\d)/g)) {
    const parsed = parseCode(match[0]);
    if (parsed?.kind === 'isbn' && (parsed.code.length === 13 || named(match.index, 'ISBN')) && !found.isbn.includes(parsed.isbn13)) found.isbn.push(parsed.isbn13);
  }
  for (const match of plain.matchAll(/(?<!\d)(\d{4})\s?-\s?(\d{3}[\dXx])(?![\dXx])/g)) {
    const issn = `${match[1]}-${match[2].toUpperCase()}`;
    if (named(match.index, 'ISSN') && isValidIssn(issn) && !found.issn.includes(issn)) found.issn.push(issn);
  }
  return found;
}

/**
 * La ligne imprimée près d'un code de presse, quand le code-barres ne se lit pas : « M 03868 - 246 - F: 6,50 € » → { titre: '03868', numero: 246 }.
 * Titre et numéro y ont été lus justes deux fois sur deux, le prix jamais (brief § 5) : il n'est pas rendu.
 */
export function pressLine(text) {
  const match = String(text ?? '').match(/(?<![\p{L}\d])\p{Lu}\s?(\d{5})\s*[-–—]\s*(\d{1,4})(?!\d)\s*\p{Lu}{0,2}\s*(?:[-–—]|$)/mu);
  return match ? { titre: match[1], numero: Number(match[2]) } : null;
}

/** Une ligne de page de titre versée dans un champ : { valeur }, ou { erreur }. */
export function valueFor(field, line) {
  const text = line.replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}«"(]+|[^\p{L}\p{N}»"!?).…]+$/gu, '').trim();
  if (!text) return { erreur: 'Cette ligne est vide.' };
  if (field !== 'annee') return { valeur: text };
  const annee = text.match(/(?<!\d)(1[4-9]\d\d|20\d\d)(?!\d)/)?.[1];
  return annee ? { valeur: annee } : { erreur: 'Pas d\'année dans cette ligne.' };
}
/** « William Gibson et Bruce Sterling » → deux auteurs. */
export const splitAuthors = (text) => text.split(/\s*(?:[,;&]|\bet\b)\s*/u).map((name) => name.trim()).filter(Boolean);

/** Ce que la photo a donné à une fiche saisie à la main : provenance, champ par champ. lu : ce qui en vient ; saisi : les champs tels qu'ils sont. */
export function photoSources(lu, saisi, date) {
  const names = Object.keys(saisi).filter((name) => saisi[name]);
  const photo = names.filter((name) => lu[name] === saisi[name]);
  const mine = names.filter((name) => lu[name] !== undefined && lu[name] !== saisi[name]); // versé, puis corrigé
  for (const name of ['auteurs', 'editeur', 'annee', 'serie', 'tome']) if (saisi[name] && lu[name] === undefined) mine.push(name); // S187 : écrit à la main
  return [...(photo.length ? [{ nom: 'photo', date, champs: photo }] : []), ...(mine.length ? [{ nom: 'manuel', date, champs: mine }] : [])];
}
