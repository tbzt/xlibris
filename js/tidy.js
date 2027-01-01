// Remise en ordre d'une notice (S181) : ce que boutiques et catalogues écrivent à côté. Rayon de boutique donné pour une gamme, collection qui répète
// l'éditeur ou la série, sous-titre qui répète le titre, article rejeté en fin de titre, édition précédée du nom du jeu. Fonctions pures.

import { normalize } from './search.js';

const plain = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Rayons de Black Book et de Philibert, qui ne sont pas des gammes (relevés sur de vraies pages, S181). */
const SHELVES = new Set(['campagnes', 'scenarios', 'accessoires', 'livres de base', 'supplements', 'les jdrs stand alone', 'initiation au jeu de role', 'de cape et d epee', 'jeux de role', 'aides de jeu']);
export const isShelf = (name) => SHELVES.has(plain(name));
/** La gamme d'après le fil d'Ariane : « … › Lanternes 2e édition › Campagnes » → { gamme: « Lanternes », edition: « 2e édition » } ; sans rayon, la dernière rubrique telle quelle. */
export function rangeOfPath(path) {
  const last = path.at(-1) ?? null;
  if (!isShelf(last)) return { gamme: last };
  const before = path.slice(0, -1).filter((name) => !isShelf(name));
  if (before.length < 3) return { gamme: null }; // « Accueil › Éditeur » : aucune gamme
  const [, gamme, edition] = before.at(-1).match(/^(.+?)\s+((?:\S+ )?[ée]dition)$/iu) ?? [null, before.at(-1)];
  return { gamme, ...(edition ? { edition: cleanEdition(edition) } : {}) };
}

const ORDINALS = { premiere: '1re', seconde: '2e', deuxieme: '2e', troisieme: '3e', quatrieme: '4e', cinquieme: '5e', sixieme: '6e', septieme: '7e' };
/** « Lanternes - 1ère Edition » → « 1re édition » ; « 2e » → « 2e édition ». Ce qui n'est pas un simple numéro garde le reste de son texte. */
export function cleanEdition(edition, gamme = null) {
  let text = edition.trim();
  const cut = text.indexOf(' - ');
  const head = plain(text.slice(0, cut));
  if (cut > 0 && head && gamme && (plain(gamme) === head || plain(gamme).startsWith(`${head} `))) text = text.slice(cut + 3).trim();
  if (gamme && plain(text) === plain(gamme)) return null;
  const [, rank, rest] = text.match(/^(\d+|\p{L}+)\s*(?:re|[èe]re|[èe]me|e|è|nde?)?(?:\s+[ée]dition)?(\s*\(.*\))?$/iu) ?? [];
  const number = !rank ? null : /^\d+$/.test(rank) ? (Number(rank) > 20 ? null : rank === '1' ? '1re' : `${rank}e`) : /[ée]dition/i.test(text) ? ORDINALS[plain(rank)] : null;
  return number ? `${number} édition${rest ? ` ${rest.trim()}` : ''}` : text;
}

/** « Collection Lune, ISSN 1234-5678 » → « Lune » ; null si elle ne fait que répéter la série ou l'éditeur. */
export function cleanCollection(collection, { serie, editeur } = {}) {
  const text = collection.replace(/,?\s*ISSN[\s\d-]+X?$/i, '').replace(/\s*\{[^}]*\}$/, '').replace(/\.$/, '').replace(/^Collection\s+(?=\S)/i, '').replace(/^\[([^[\]]+)\]$/, '$1').trim();
  return !text || [serie, editeur].some((name) => plain(name) && plain(name) === plain(text)) ? null : text;
}

const CORE = /^(?:le )?(?:livre de base|jeu de role|jeu de role livre de base|jeu d aventures?)$/;
/** Ce que ces mots nomment n'a pas d'autre titre que celui de sa gamme. */
const GENERIC = /^(?:le |l )?(?:livres?|jeu|ecran|livrets?|kit|pack|coffret|boite|aides?|supplement|recueil|accessoires?|regles|edition|premiere|deuxieme|seconde|troisieme|quatrieme|cinquieme|sixieme|\d+(?:e|re|eme)?)\b/;

/** « Cargo (Le) – Suite » → « Le Cargo – Suite ». */
export function articleFirst(title) {
  const [, name, article, rest] = title.match(/^([^()]+?)\s+\((Les?|La|L['’]|Une?|Des|The|À|En|Au|Aux)\)(.*)$/u) ?? [];
  return name ? `${article}${/['’]$/.test(article) ? '' : ' '}${name}${rest}` : title;
}

/**
 * Titre et sous-titre d'une notice, article en tête : le sous-titre qui répète le titre, la série et son tome, ou le mot « roman » s'en va ; un volume
 * nommé comme sa gamme prend pour titre son sous-titre (« Lanternes », « La Nuit des phares »), sauf « Livre de base », « Écran »…
 */
function cleanHeading({ titre, sousTitre, serie, tome, gamme }) {
  const title = typeof titre === 'string' ? articleFirst(titre) : titre;
  const sub = plain(sousTitre);
  if (!sub) return { titre: title, sousTitre };
  if (sub === plain(title) || sub === 'roman' || (plain(serie) && (sub === plain(serie) || (tome && sub === `${plain(serie)} ${tome}`)))) return { titre: title, sousTitre: null };
  if (gamme && plain(title) === plain(gamme) && !CORE.test(sub) && !GENERIC.test(sub)) return { titre: sousTitre.trim().replace(/^./u, (letter) => letter.toUpperCase()), sousTitre: null };
  return { titre: title, sousTitre };
}

/** Les champs d'une notice remis en ordre ; null : à vider. Seuls ceux qui changent. */
export function tidied(meta) {
  const next = { ...cleanHeading(meta) };
  if (typeof meta.collection === 'string') next.collection = cleanCollection(meta.collection, meta);
  if (isShelf(meta.gamme)) next.gamme = null;
  if (typeof meta.edition === 'string') next.edition = cleanEdition(meta.edition, meta.gamme);
  return Object.fromEntries(Object.entries(next).filter(([field, value]) => (value ?? null) !== (meta[field] ?? null)));
}

// --- Éditeurs : une seule écriture ---

export const houseKey = (name) => plain(name).split(' ').filter((word) => !['editions', 'edition', 'editeur', 'ed', 'les', 'le', 'la', 'l', 'du', 'comics'].includes(word)).join(' ') || plain(name);
const shouted = (name) => name === name.toUpperCase();
const accents = (name) => (name.match(/[\u00C0-\u017F]/g) ?? []).length;
const capitals = (name) => (name.match(/(?<!\p{L})\p{Lu}/gu) ?? []).length;
/** Écriture retenue d'un éditeur écrit de plusieurs façons : le nom le plus fréquent, puis, aux accents et aux capitales près, sa meilleure écriture. → Map(écriture → écriture retenue). */
export function publisherSpellings(items) {
  const houses = new Map();
  for (const { meta } of items) {
    const name = meta.editeur?.trim();
    if (!name) continue;
    const key = houseKey(name);
    if (!houses.has(key)) houses.set(key, new Map());
    houses.get(key).set(name, (houses.get(key).get(name) ?? 0) + 1);
  }
  const chosen = new Map();
  for (const names of houses.values()) {
    if (names.size < 2) continue;
    const forms = new Map(); // « Lune Éditions », « LUNE EDITIONS » : un même nom
    for (const [name, count] of names) forms.set(plain(name), (forms.get(plain(name)) ?? 0) + count);
    const [[best]] = [...names].sort(([a, one], [b, two]) => forms.get(plain(b)) - forms.get(plain(a)) || shouted(a) - shouted(b) || accents(b) - accents(a) || capitals(b) - capitals(a) || two - one || a.localeCompare(b, 'fr'));
    for (const name of names.keys()) if (name !== best) chosen.set(name, best);
  }
  return chosen;
}
/** S182 : « Lune Editions » → « Lune Éditions », « Éd. du Phare » → « Éditions du Phare », « le Phare » → « Le Phare ». */
export const neatPublisher = (name) => name.trim().replace(/\bEditions\b/g, 'Éditions').replace(/^[ÉéEe]d\.\s+(?=\S)/u, 'Éditions ').replace(/\s[ée]d\.$/u, ' Éditions')
  .replace(/^(?:l(?:e|a|es)|[ée]ditions)(?=\s)/u, (word) => word.charAt(0).toUpperCase() + word.slice(1));
/** L'écriture que la bibliothèque a déjà pour cet éditeur ; la sienne sinon. */
export function knownPublisher(name, items) {
  const key = houseKey(name);
  const known = items.filter(({ meta }) => meta.editeur && houseKey(meta.editeur) === key);
  if (!known.length) return name;
  const spelling = known[0].meta.editeur.trim();
  return publisherSpellings(known).get(spelling) ?? spelling;
}
