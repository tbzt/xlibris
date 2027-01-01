// Textes gardés avec un volume (S172) : sommaire copié d'un site, ou page lue en photo. Du texte brut, corrigeable, fait pour être cherché :
// ni le gardien, ni les goûts, ni les univers, ni les suggestions n'en tirent rien. Fonctions pures.
//
// item.textes = { [id]: { texte, date, origine, url? } }. Rangés par identifiant et non en liste : corriger un texte n'écrit que lui (S129
// garde l'avant et l'après de chaque champ changé), et deux textes ajoutés sur deux appareils restent tous les deux.
//
// Jamais publiés : ni la vitrine (js/showcase.js), ni le cercle (js/circle.js) ne les recopient ; tests/s172.test.mjs y veille.

export const TEXT_MAX = 6000; // caractères : tous les volumes sont chargés en mémoire
export const TEXTS_MAX = 5; // par volume, à l'ajout ; deux appareils peuvent en réunir davantage, et rien n'est alors refusé
export const ORIGIN_LABELS = { ocr: 'lu en photo', colle: 'collé', saisi: 'saisi' };

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isId = (value) => /^[\w-]{1,60}$/.test(value); // se laisse écrire dans un chemin Firestore
/** Adresse web, ou null. */
export function webUrl(value) {
  try {
    const url = new URL(String(value ?? '').trim());
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** Erreurs de item.textes, pour validateItem. */
export function textErrors(textes) {
  if (textes == null) return [];
  const isText = ([id, entry]) => isId(id) && isObject(entry) && typeof entry.texte === 'string' && entry.texte.trim() !== '' && entry.texte.length <= TEXT_MAX
    && isDay(entry.date) && Object.hasOwn(ORIGIN_LABELS, entry.origine) && (entry.url == null || webUrl(entry.url) !== null);
  return isObject(textes) && Object.entries(textes).every(isText) ? [] : ['textes invalides'];
}

/** Les textes d'un volume, du plus ancien au plus récent : [{ id, texte, date, origine, url? }]. */
export const textsOf = ({ textes }) => Object.entries(textes ?? {}).map(([id, entry]) => ({ id, ...entry }))
  .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

/** Texte collé ou lu, tel qu'il se garde : sans espaces en fin de ligne ni longs vides ; ses lignes restent. */
export const tidy = (text) => String(text ?? '').replace(/\r\n?/g, '\n').replace(/\u00ad/g, '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

export const newTextId = (now = Date.now(), random = Math.random()) => `t${now.toString(36)}${random.toString(36).slice(2, 7)}`;

/** Le volume avec ce texte, ajouté ou corrigé (id connu). Lève une erreur lisible ; rien n'est coupé sans le dire. */
export function withText(item, { id = newTextId(), texte, origine = 'saisi', url = null }, date) {
  const clean = tidy(texte);
  const old = item.textes?.[id];
  if (!clean) throw new Error('Ce texte est vide.');
  if (clean.length > TEXT_MAX) throw new Error(`Texte trop long de ${(clean.length - TEXT_MAX).toLocaleString('fr')} caractères (${TEXT_MAX.toLocaleString('fr')} au plus) : gardez-le en deux fois.`);
  if (!old && Object.keys(item.textes ?? {}).length >= TEXTS_MAX) throw new Error(`Ce volume a déjà ${TEXTS_MAX} textes : effacez-en un.`);
  const address = String(url ?? '').trim();
  if (address && !webUrl(address)) throw new Error('Adresse illisible : elle commence par https://.');
  return { ...item, textes: { ...item.textes, [id]: { texte: clean, date: old?.date ?? date, origine: old?.origine ?? origine, ...(address ? { url: webUrl(address) } : {}) } } };
}

export function withoutText(item, id) {
  const { [id]: gone, ...rest } = item.textes ?? {};
  const { textes, ...others } = item;
  return Object.keys(rest).length ? { ...others, textes: rest } : others;
}

// --- Chercher ---

/** D'un seul tenant : un mot coupé en fin de ligne (« Sepul-\ntura ») est réuni. */
const flat = (texte) => texte.normalize('NFC').replace(/(\p{L})-[^\S\n]*\n\s*(?=\p{Ll})/gu, '$1').replace(/\s+/g, ' ');
const plains = new WeakMap(); // entrée → texte comparable ; une entrée n'est jamais modifiée, elle est remplacée
function plainOf(entry, normalize) {
  if (!plains.has(entry)) plains.set(entry, normalize(flat(entry.texte)));
  return plains.get(entry);
}

/** Place d'un mot (déjà normalisé), ou -1 : n'importe où dès cinq lettres, car la lecture colle parfois deux mots ; en début de mot sinon. */
function placeOf(plain, word) {
  const singular = word.length >= 4 && /[sx]$/.test(word) ? word.slice(0, -1) : word;
  if (singular.length >= 5) return plain.indexOf(singular);
  for (let at = plain.indexOf(singular); at >= 0; at = plain.indexOf(singular, at + 1)) if (!/[\p{L}\p{N}]/u.test(plain[at - 1] ?? ' ')) return at;
  return -1;
}

/** Le premier texte du volume qui contient ce mot, ou null. */
export const textWith = ({ textes }, word, normalize) => (textes ? Object.values(textes).find((entry) => placeOf(plainOf(entry, normalize), word) >= 0) ?? null : null);

const AROUND = 48; // caractères de part et d'autre
/** Le texte comparable, et la place de chacune de ses lettres dans le texte écrit (« œ » y compte pour deux). */
export function lettersOf(text, normalize) {
  let plain = '';
  const places = [];
  let index = 0;
  for (const char of text) {
    const same = normalize(char);
    for (let n = 0; n < same.length; n += 1) places.push(index);
    plain += same;
    index += char.length;
  }
  places.push(text.length);
  return { plain, places };
}
/** Ce qui entoure le mot dans ce texte, tel qu'il est écrit : { avant, mot, apres }. */
export function excerpt(entry, word, normalize) {
  const text = flat(entry.texte);
  const { plain, places } = lettersOf(text, normalize);
  const at = placeOf(plain, word);
  if (at < 0) return null;
  const isLetter = (char) => /[\p{L}\p{N}]/u.test(char ?? '');
  const start = places[at];
  let end = start + 1;
  while (end < places[Math.min(places.length - 1, at + word.length)] || isLetter(text[end])) end += 1; // jusqu'au bout du mot
  const from = start <= AROUND ? 0 : text.indexOf(' ', start - AROUND) + 1 || start - AROUND;
  const stop = text.length - end <= AROUND ? text.length : Math.max(end, text.lastIndexOf(' ', end + AROUND));
  const clip = (value, cut, side) => (cut ? (side ? `${value}…` : `…${value}`) : value);
  return { avant: clip(text.slice(Math.min(from, start), start), from > 0, 0), mot: text.slice(start, end), apres: clip(text.slice(end, stop), stop < text.length, 1) };
}
