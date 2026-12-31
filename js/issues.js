// Le numéro d'un magazine (S170, docs/brief-magazines.md § 3). Fonctions pures, sans import : la recherche, les séries et le tri s'en servent.
//
// Un magazine est rangé sous son titre (meta.serie) et porte un numéro en texte (meta.tome) : « 58 », « 4001-4002 », « HS 3 ». tomeNumber
// (js/series.js) s'arrête à 300, pour protéger les séries de livres ; un magazine va plus loin, et il ne lui manque jamais de numéro :
// personne n'attend les 3 999 Spirou d'avant le 4000.

const MAX_ISSUE = 9999;
const fold = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();

export const isMagazine = (item) => item?.type === 'magazine';

const SIGN = '(?:n\\s*[°º]|nos?\\.?(?=\\s*\\d)|numero|#)';
const EXTRA = '(?:hs|h\\.\\s?s\\.?|hors[\\s-]?serie)';
const NUMBERS = '\\d{1,4}(?:\\s*[-–/]\\s*\\d{1,4})?';

/** Numéro comme il s'écrit dans la fiche : « n° 58 » → « 58 », « 4001/4002 » → « 4001-4002 », « hors-série 3 » → « HS 3 » ; le reste, tel quel. */
export function cleanIssue(text) {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim();
  const plain = fold(raw);
  const extra = plain.match(new RegExp(`^${EXTRA}\\s*${SIGN}?\\s*(${NUMBERS})?$`));
  const issue = extra ?? plain.match(new RegExp(`^${SIGN}?\\s*(${NUMBERS})$`));
  if (!issue) return raw;
  const number = (issue[1] ?? '').replace(/\s*[-–/]\s*/, '-').replace(/\d+/g, (digits) => String(Number(digits)));
  return extra ? `HS ${number}`.trim() : number;
}

/** [premier, dernier] d'un numéro ordinaire, [n, n] pour un numéro simple ; null pour un hors-série ou un texte. */
function span(tome) {
  const match = cleanIssue(tome).match(/^(\d{1,4})(?:-(\d{1,4}))?$/);
  if (!match) return null;
  const first = Number(match[1]);
  const last = Number(match[2] ?? match[1]);
  return first <= MAX_ISSUE ? [first, last >= first ? last : first] : null;
}

/** Numéro d'un magazine, le premier d'un numéro double ; null pour un hors-série. Le n° 0 existe : comparer à null, jamais à « faux ». */
export const issueNumber = (tome) => span(tome)?.[0] ?? null;

/** Ce magazine est-il le numéro n ? Un numéro double répond aux deux ; un hors-série, à aucun. */
export function holdsIssue(item, n) {
  const found = isMagazine(item) ? span(item.meta.tome) : null;
  return Boolean(found) && n >= found[0] && n <= found[1];
}

/** Même titre, même numéro : le même magazine, quels que soient l'accroche et le code (il est commun à tous les numéros). */
export const sameIssue = (a, b) => isMagazine(a) && isMagazine(b) && Boolean(a.meta.tome && b.meta.tome)
  && fold(a.meta.serie) === fold(b.meta.serie) && fold(cleanIssue(a.meta.tome)) === fold(cleanIssue(b.meta.tome));

/** Le numéro proposé après celui-ci : « 58 » → « 59 », « 4001-4002 » → « 4003 », « HS 3 » → « HS 4 » ; '' si rien ne se suit. */
export function nextIssue(tome) {
  const extra = cleanIssue(tome).match(/^HS (?:\d+-)?(\d+)$/);
  if (extra) return `HS ${Number(extra[1]) + 1}`;
  const found = span(tome);
  return found && found[1] < MAX_ISSUE ? String(found[1] + 1) : '';
}

/** « n° 58 », « HS 3 » : le numéro, avec ce qui l'annonce. */
export const issueText = (tome) => { const text = cleanIssue(tome); return /^\d/.test(text) ? `n° ${text}` : text; };
/** Titre d'un numéro sans accroche : « Casus Belli n° 58 ». */
export const issueTitle = (serie, tome) => [serie?.trim(), issueText(tome)].filter(Boolean).join(' ');

/**
 * Ce qui suit un titre pour dire lequel : « tome 3 » ; pour un magazine « Casus Belli n° 58 », ou rien quand le titre le dit déjà.
 * type absent (catalogue d'un ami, réponse gardée) : le titre suffit à reconnaître le cas ordinaire.
 */
export function tomeText({ titre, serie, tome } = {}, type = null) {
  if (!tome) return '';
  const text = issueText(tome);
  if (type === 'magazine' || (type == null && /^(?:n°|HS )/.test(text))) {
    const said = new RegExp(`${fold(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d-])`).test(fold(titre));
    if (said) return '';
    if (type === 'magazine') return serie && fold(serie) !== fold(titre) ? issueTitle(serie, tome) : text;
  }
  return `tome ${tome}`;
}
/** « Titre, tome 3 ». */
export const titleWithTome = (meta, type = null) => [meta?.titre, tomeText(meta, type)].filter(Boolean).join(', ');

/** « casus 58 », « Spirou n° 4001-4002 », « casus belli hs 3 » → { nom, numero } ; null sans nom ou sans numéro au bout. */
export function parseIssue(text) {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim();
  const match = raw.match(/^(.*?\p{L}.*?)[\s,]+((?:hors[\s-]?s[ée]rie|hs|h\.\s?s\.?)\s*(?:n\s*[°º])?\s*\d{0,4}|(?:n\s*[°º]|n[o°]s?\.?|num[ée]ro|#)?\s*\d{1,4}(?:\s*[-–/]\s*\d{1,4})?)$/iu);
  return match ? { nom: match[1].trim(), numero: cleanIssue(match[2]) } : null;
}

const PERIOD = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/;
/** Parution : « 2019-06 », « 2019 », ou deux bouts « 2025-01/2025-02 ». */
export const isPeriod = (value) => typeof value === 'string' && value.split('/').length <= 2 && value.split('/').every((part) => PERIOD.test(part));
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « juin 2019 », « 06/2019 », « 2019-06 », « janvier-février 2025 » → la forme gardée ; '' sans saisie ; null si l'on ne comprend pas. */
export function parsePeriod(text) {
  const raw = fold(text);
  if (!raw) return '';
  if (isPeriod(raw)) return raw;
  const month = (word) => {
    if (/^\d{1,2}$/.test(word)) return Number(word) >= 1 && Number(word) <= 12 ? Number(word) : null;
    const at = MONTHS.findIndex((name) => fold(name) === word);
    return at < 0 ? null : at + 1;
  };
  const write = (n, year) => `${year}-${String(n).padStart(2, '0')}`;
  const match = raw.match(/^([a-z]+|\d{1,2})(?:\s*[-–/]\s*([a-z]+|\d{1,2}))?[\s/-]+(\d{4})$/);
  if (!match) return null;
  const [first, second, year] = [month(match[1]), match[2] ? month(match[2]) : null, Number(match[3])];
  if (first == null || (match[2] && second == null)) return null;
  if (second == null) return write(first, year);
  return `${write(first, first > second ? year - 1 : year)}/${write(second, year)}`; // « décembre-janvier 2025 » commence en 2024
}
/** « juin 2019 », « janvier 2025 – février 2025 » abrégé en « janvier-février 2025 ». */
export function periodText(value) {
  if (!isPeriod(value)) return '';
  const parts = value.split('/').map((part) => { const [, year, month] = part.match(PERIOD); return { year, month: month && MONTHS[month - 1] }; });
  const say = ({ year, month }) => [month, year].filter(Boolean).join(' ');
  if (parts.length < 2) return say(parts[0]);
  return parts[0].year === parts[1].year && parts[0].month && parts[1].month ? `${parts[0].month}-${say(parts[1])}` : `${say(parts[0])} – ${say(parts[1])}`;
}
/** Année d'une parution, celle de la fin quand elle en couvre deux. */
export const periodYear = (value) => (isPeriod(value) ? Number(value.split('/').at(-1).slice(0, 4)) : null);

// --- Le poids d'une lecture (demande de l'utilisateur, 2026-12-31) ---
//
// Un magazine compte partout : totaux, goûts, gardien, trophées. Mais vingt numéros lus dans le mois ne doivent pas changer l'ordre du
// reste : quand il s'agit de classer ou de franchir un seuil, quatre numéros pèsent un volume. Les nombres montrés restent les vrais.

export const MAGAZINE_WEIGHT = 0.25;
export const weightOf = (item) => (isMagazine(item) ? MAGAZINE_WEIGHT : 1);
export const weigh = (items) => items.reduce((sum, item) => sum + weightOf(item), 0);
/** Volumes pesés, pour un seuil : dix romans et sept numéros font onze. */
export const weighed = (items) => Math.floor(weigh(items));
