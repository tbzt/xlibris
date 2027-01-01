// Recherche plein texte et filtres de la collection.

import { localDay } from './day.js';
import { cleanCode, parseCode } from './isbn.js';
import { SUPPORT_LABELS, categoryOf, rayonOf } from './catalog.js';
import { dueBorrows } from './borrow.js';
import { listenedRecently } from './reading.js';
import { holdsIssue, isMagazine } from './issues.js';
import { tomesOf } from './series.js';
import { othersOf } from './roles.js';
import { passageOf } from './passages.js';
import { excerpt, textWith } from './texts.js';
import { ownNotes, resumeOf } from './summary.js';

/** Minuscules, sans accents, ligatures ni apostrophes (« Cœur » = « coeur », S44) : base de toute comparaison de textes. */
const plainText = (text) => text
  .normalize('NFD')
  .replace(/\p{M}/gu, '')
  .replace(/[’']/g, ' ')
  .toLowerCase()
  .replace(/œ/g, 'oe')
  .replace(/æ/g, 'ae');
const known = new Map(); // S198 : les mêmes noms et titres se comparent des milliers de fois par calcul ; les longs textes ne sont pas gardés
export function normalize(text) {
  if (text.length > 120) return plainText(text);
  let plain = known.get(text);
  if (plain === undefined) {
    plain = plainText(text);
    if (known.size >= 20000) known.clear();
    known.set(text, plain);
  }
  return plain;
}

const texts = new WeakMap(); // volume → texte cherché (S86) : un volume n'est jamais modifié, il est remplacé

function searchableText(item) {
  let text = texts.get(item);
  if (text === undefined) {
    text = buildText(item);
    texts.set(item, text);
  }
  return text;
}

function buildText(item) {
  const { meta, univers, etiquettes, manuel, supports } = item;
  return normalize([
    meta.titre, meta.sousTitre, meta.titreOriginal, meta.serie, meta.gamme, meta.edition, meta.collection, meta.editeur, meta.genre, ...(meta.styles ?? []),
    ...(meta.auteurs ?? []), univers?.valeur, ...(etiquettes ?? []), manuel?.emplacement, item.emprunt?.lieu,
    // S27 : « manga », « vinyle », « blu-ray » trouvent la catégorie et le support.
    isMagazine(item) && meta.tome, // S170 : « spirou 4000 », « casus hs »
    categoryOf(item).label, ...(supports ?? []).map((support) => SUPPORT_LABELS[support]),
  ].filter(Boolean).join(' '));
}

const PIECE = /[\p{L}\p{N}]+/gu;
const gluedTitles = new WeakMap(); // volume → titres sans ponctuation ni espaces, avec les débuts et fins de mots

/**
 * S187 : « spiderman » pour « Spider-Man », « xmen » pour « X-Men » : le mot cherché est fait de mots entiers du titre, de la série ou de la
 * gamme, écrits à la suite. Jamais un morceau de mot. Cherché seul, un petit mot élidé
 * ne compte pas (« lune » n'est pas « l'une ») ; avec d'autres mots, oui (« lile au tresor »).
 */
function isGlued(item, word, alone) {
  if (word.length < (alone ? 4 : 3) || !/^[\p{L}\p{N}]+$/u.test(word)) return false;
  let titles = gluedTitles.get(item);
  if (!titles) {
    titles = [item.meta.titre, item.meta.serie, item.meta.gamme].filter(Boolean).map((title) => normalize(title).match(PIECE) ?? []);
    gluedTitles.set(item, titles);
  }
  return titles.some((pieces) => pieces.some((first, start) => {
    if (!word.startsWith(first) || (alone && word.length < 6 && /^[ldjmnstc]$/.test(first) && /[aeiouyh]/.test(pieces[start + 1]?.[0] ?? ''))) return false;
    let text = first;
    for (let next = start + 1; next < pieces.length && text.length < word.length; next += 1) text += pieces[next];
    return text === word && text !== first;
  }));
}

const matchers = {
  // S27 : rayon, et catégorie par clé (« bd ») ou par nom affiché (« Roman », forme d'un livre).
  rayon: (item, value) => rayonOf(item) === value,
  type: (item, value) => item.type === value || categoryOf(item).label === value,
  // « Chez moi » (S33, revue n° 2, R1) : possédés et emprunts encore à la maison ; vue par défaut de la Collection.
  possession: (item, value) => (value === 'chez_moi' ? item.possession === 'possede' || (item.possession === 'emprunte' && Boolean(item.emprunt) && !item.emprunt.rendu) : item.possession === value),
  support: (item, value) => item.supports.includes(value),
  statut: (item, value) => item.lecture?.statut === value,
  // S72 : « jamais » — un jeu de rôle ni mené ni joué.
  jdr: (item, value) => (value === 'jamais' ? item.type === 'jdr' && !item.jdr?.etats?.some((etat) => ['mene', 'joue'].includes(etat))
    : item.jdr?.etats?.includes(value) ?? false),
  // Emprunts à la médiathèque (S29) : chez moi (pas encore rendus), rendus, ou à rendre bientôt et en retard (S49).
  emprunt: (item, value) => (value === 'a_rendre' ? dueBorrows([item], localDay()).length > 0 : item.possession === 'emprunte' && Boolean(item.emprunt) && (value === 'rendu') === Boolean(item.emprunt.rendu)),
  pret: (item, value) => (item.prets?.some(({ rendu }) => !rendu) ?? false) === (value === 'oui'),
  // Étiquette et emplacement comparés sans casse ni accents ; « (aucun) » : volumes sans emplacement.
  etiquette: (item, value) => (item.etiquettes ?? []).some((tag) => normalize(tag) === normalize(value)),
  emplacement: (item, value) => (value === NO_PLACE ? !item.manuel?.emplacement?.trim()
    : normalize(item.manuel?.emplacement ?? '').trim() === normalize(value).trim()),
  // Genre (S22) et éditeur ou label : comparés sans casse ni accents ; NO_GENRE : volumes sans genre.
  genre: (item, value) => (value === NO_GENRE ? !item.meta.genre?.trim() : [item.meta.genre, ...(item.meta.styles ?? [])].some((name) => normalize(name ?? '').trim() === normalize(value).trim())), // S119 : ou un de ses styles
  style: (item, value) => (item.meta.styles ?? []).some((style) => normalize(style).trim() === normalize(value).trim()), // S118
  editeur: (item, value) => normalize(item.meta.editeur ?? '').trim() === normalize(value).trim(),
  // Édition (2026-12-21) : « 6e édition », « Anarchy »… ; comparée sans casse ni accents.
  edition: (item, value) => normalize(item.meta.edition ?? '').trim() === normalize(value).trim(),
  // Écoute d'un disque (S26) : préférés, ou écoutés depuis 30 jours.
  ecoute: (item, value) => (value === 'prefere' ? item.ecoute?.prefere === true : listenedRecently(item, localDay())),
  // Note : « au moins n étoiles », ou « sans » note.
  note: (item, value) => (value === 'sans' ? !item.avis?.note : (item.avis?.note ?? 0) >= Number(value)),
};

export const NO_PLACE = '(aucun)';
export const NO_GENRE = '(sans genre)';

/** Valeurs distinctes (casse et accents ignorés), triées : étiquettes ou emplacements utilisés. */
export function distinctValues(values) {
  const names = new Map();
  for (const value of values) {
    const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
    if (clean && !names.has(normalize(clean))) names.set(normalize(clean), clean);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'fr'));
}
export const knownTags = (items) => distinctValues(items.flatMap(({ etiquettes }) => etiquettes ?? []));
export const knownPlaces = (items) => distinctValues(items.map(({ manuel }) => manuel?.emplacement));
export const knownGenres = (items) => distinctValues(items.map(({ meta }) => meta?.genre));
export const knownStyles = (items) => distinctValues(items.flatMap(({ meta }) => meta?.styles ?? []));
export const knownPublishers = (items) => distinctValues(items.map(({ meta }) => meta?.editeur));
export const knownEditions = (items) => distinctValues(items.map(({ meta }) => meta?.edition));

// --- Mots cherchés (S44, revue UX n° 6) ---

const SHORT_NUMBER = /^(?:t(?:ome)?\.?)?0*(\d{1,3})$/; // « 3 », « 03 », « t3 »
const CODE_PART = /^\d{6,13}x?$/; // assez long pour être un bout d'ISBN ou d'EAN

/**
 * Texte cherché, découpé : « Spider-Man » donne deux mots, « 978-2-07-061275-8 » un seul, « tome 3 » devient « t3 ».
 */
export function queryWords(query) {
  return normalize(query)
    .replace(/\b(?:tome|t)\.?\s+(?=\d{1,3}\b)/g, 't')
    .replace(/(?<![\p{L}\p{N}])(?:n\s*[°º]|numero\s)\s*(?=\d)/gu, '') // S170 : « n° 58 »
    .split(/\s+/)
    .flatMap((word) => (/^\d[\d-]{8,}x?$/.test(word) ? [word.replace(/-/g, '')] : word.split(/[-–—]/)))
    .filter(Boolean);
}

/** Le nombre figure-t-il en entier dans le texte normalisé ? « 3 » : oui dans « 3e édition », non dans « 1933 ». */
export const hasNumber = (text, number) => new RegExp(`(?<!\\d)0*${number}(?!\\d)`).test(text);

/**
 * Un mot → (item, texte) → trouvé ? Un petit nombre est un numéro de tome, ou un nombre entier du texte : cherché dans
 * l'ISBN, il s'y trouvait presque toujours (« cartographe 9 » donnait toute la série). Les codes ne sont comparés
 * qu'à une suite d'au moins six chiffres.
 */
function wordMatcher(word, alone = true) {
  const number = word.match(SHORT_NUMBER)?.[1];
  if (number != null) {
    return (item, text) => (isMagazine(item) ? holdsIssue(item, Number(number)) : tomesOf(item).includes(Number(number))) || hasNumber(text, Number(number));
  }
  // S170 : un numéro de magazine à quatre chiffres ; le second d'un numéro double (« 4001-4002 ») s'y trouve aussi.
  if (/^\d{4}$/.test(word)) return (item, text) => text.includes(word) || holdsIssue(item, Number(word));
  if (CODE_PART.test(word)) return ({ ids }, text) => text.includes(word) || [ids?.isbn, ids?.ean].some((code) => code && cleanCode(code).toLowerCase().includes(word));
  return (item, text) => text.includes(word) || isGlued(item, word, alone);
}

/** Fautes entre deux mots (ajout, oubli, remplacement, inversion de deux lettres voisines) ; Infinity au-delà de max. */
export function typoDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return Infinity;
  let before = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = previous;
    previous = row;
  }
  return previous[b.length] <= max ? previous[b.length] : Infinity;
}

/**
 * Recherche sans résultat : la même, avec les mots inconnus de la collection remplacés par le plus proche
 * (« cartografe 2 » → « Cartographe 2 »), ou null. Une faute admise dès quatre lettres, deux dès huit. Rien n'est
 * remplacé d'office : l'interface propose. Les numéros sont ignorés pour juger du résultat (le tome peut manquer).
 */
export function suggestQuery(items, query) {
  const words = queryWords(query);
  const isText = (word) => !/\d/.test(word);
  const texts = items.map(searchableText);
  const unknown = words.filter((word) => word.length >= 4 && isText(word) && !texts.some((text) => text.includes(word)));
  if (!unknown.length) return null;
  const vocabulary = new Map(); // mot normalisé → mot tel qu'écrit
  for (const { meta, univers } of items) {
    for (const source of [meta.titre, meta.serie, meta.gamme, univers?.valeur, ...(meta.auteurs ?? [])]) {
      for (const written of String(source ?? '').split(/[^\p{L}\p{M}]+/u)) {
        if (written.length >= 3 && !vocabulary.has(normalize(written))) vocabulary.set(normalize(written), written);
      }
    }
  }
  const nearest = new Map();
  for (const word of unknown) {
    const max = word.length >= 8 ? 2 : 1;
    let best = null;
    for (const [known, written] of vocabulary) {
      const distance = typoDistance(word, known, max);
      if (distance < (best?.distance ?? Infinity)) best = { distance, written };
    }
    if (!best) return null;
    nearest.set(word, best.written);
  }
  const corrected = words.map((word) => nearest.get(word) ?? word);
  const textOnly = corrected.filter(isText).join(' ');
  return filterItems(items, { query: textOnly }).length ? corrected.join(' ') : null;
}

// --- Recherche de la Collection (S72) : les mots de l'utilisateur plutôt que ceux des fiches ---

/** Abréviations écrites partout, jamais dans une fiche : cherchées comme catégorie ou genre, ou telles quelles en mot entier. */
const ALIASES = {
  jdr: ({ type }) => type === 'jdr',
  bd: ({ type }) => type === 'bd',
  sf: ({ meta }) => /science fiction|\bsf\b/.test(plainWords([meta.genre, ...(meta.styles ?? [])].join(' '))),
  polar: ({ meta }) => /policier|thriller|\bpolar\b/.test(plainWords([meta.genre, ...(meta.styles ?? [])].join(' '))),
};
const LANGUAGE_WORDS = {
  francais: 'fr', anglais: 'en', allemand: 'de', espagnol: 'es', italien: 'it', japonais: 'ja', neerlandais: 'nl', portugais: 'pt',
};
const plainWords = (text) => normalize(String(text ?? '')).replace(/-/g, ' ');
const hasWord = (text, word) => text.split(/[^\p{L}\p{N}]+/u).includes(word);

/** Comme wordMatcher, en plus large : abréviation, pluriel, langue, année, type d'ouvrage, système de jeu. */
function wideMatcher(word, alone = true) {
  const same = wordMatcher(word, alone);
  if (Object.hasOwn(ALIASES, word)) return (item, text) => ALIASES[word](item) || hasWord(text, word);
  if (/^\d{4}$/.test(word)) return (item, text) => same(item, text) || String(item.meta.annee ?? '') === word;
  if (!/^\p{L}+$/u.test(word)) return same;
  const singular = word.length >= 4 && /[sx]$/.test(word) ? word.slice(0, -1) : word;
  const language = LANGUAGE_WORDS[word];
  return (item, text) => same(item, text) || text.includes(singular) || normalize(`${item.meta.typeOuvrage ?? ''} ${item.meta.systeme ?? ''}`).includes(singular)
    || Boolean(language && normalize(item.meta.langue ?? '').startsWith(language));
}

/** Jeu jouable à ce nombre ; une borne inconnue n'exclut pas, aucune borne ne répond pas. */
export const playableBy = ({ meta }, count) => (meta.joueursMin != null || meta.joueursMax != null)
  && count >= (meta.joueursMin ?? 1) && count <= (meta.joueursMax ?? Infinity);

/** « shadowrun -scénario » → { kept: 'shadowrun', excluded: ['scenario'] } ; un trait d'union dans un mot n'exclut rien. */
function splitExclusions(query) {
  const words = query.split(/\s+/).filter((word) => word && word !== '-');
  return {
    kept: words.filter((word) => !/^-\p{L}/u.test(word)).join(' '),
    excluded: words.filter((word) => /^-\p{L}/u.test(word)).flatMap((word) => queryWords(word.slice(1))),
  };
}

/**
 * S84 (revue n° 3, F2) : à qui un volume a été prêté, de quelle campagne il vient. Cherchés par la Collection seulement :
 * Vérifier (filterItems) n'y lit pas, « Julien » n'y ferait pas croire qu'un livre est possédé.
 */
const dealWords = ({ prets, commande }) => normalize([...(prets ?? []).map(({ a }) => a), commande?.campagne].filter(Boolean).join(' '));

/** S131 : traducteur, préfacier… Comme dealWords, hors de Vérifier. */
const otherNames = (item) => (item.meta.contributions?.length ? normalize(othersOf(item).flatMap(({ noms }) => noms).join(' ')) : '');

const ownTexts = (item) => [ownNotes(item), item.avis?.texte, ...(item.suivi?.notes ?? []).map(({ texte }) => texte), ...(item.jdr?.parties ?? []).flatMap(({ avec, souvenir }) => [avec, souvenir])].filter(Boolean);
const ownWords = (item) => normalize(ownTexts(item).join(' '));

const resumeTexts = new WeakMap(); // volume → résumé normalisé
function resumeText(item) {
  if (!resumeTexts.has(item)) resumeTexts.set(item, normalize(resumeOf(item)));
  return resumeTexts.get(item);
}
/** Le même test, élargi au résumé : mot entier, singulier ou pluriel. Un nombre ne s'y cherche pas. */
function inResume(word, matches, resumes) {
  if (!resumes || !/^\p{L}{3,}$/u.test(word)) return matches;
  const whole = new RegExp(`(?<!\\p{L})${word.length >= 4 ? word.replace(/[sx]$/, '') : word}[sx]?(?!\\p{L})`, 'u');
  return (item, text) => matches(item, text) || whole.test(resumeText(item));
}

/** S87 : « 4 joueurs » trouve les jeux qui s'y jouent à quatre, ou un titre qui le dit. → { words: le reste, players: [4] }. */
function withoutPlayers(kept) {
  const players = [];
  const words = normalize(kept).replace(/(?<![\p{L}\p{N}])(\d{1,2})\s+joueu(?:reuses?|rs?|ses?)(?![\p{L}\p{N}])/gu, (found, count) => { players.push(Number(count)); return ' '; });
  return { words, players };
}

/**
 * filterItems pour la Collection (S72). notes : cherche aussi dans vos notes et vos avis. resumes (S187) : et dans les résumés d'éditeur, par mots
 * entiers, car on y trouve presque tout (« train » dans « entraîner »). Vérifier garde la recherche stricte : trouver trop y ferait croire
 * qu'un volume est possédé.
 */
export function searchItems(items, { query = '', ...filters }, { notes = false, resumes = false } = {}) {
  const { kept, excluded } = splitExclusions(query);
  const { words, players } = withoutPlayers(kept);
  const wanted = [...queryWords(words).map((word, _, all) => inResume(word, wideMatcher(word, all.length === 1), resumes)), ...players.map((count) => (item, text) => playableBy(item, count) || new RegExp(`(?<!\\d)${count} joueur`).test(text))];
  const refused = excluded.map((word) => wideMatcher(word));
  return filterItems(items, filters).filter((item) => {
    if (!wanted.length && !refused.length) return true;
    const text = `${searchableText(item)} ${dealWords(item)} ${otherNames(item)} ${item.meta.mecanismes?.length ? normalize(item.meta.mecanismes.join(' ')) : ''}`;
    if (refused.some((matches) => matches(item, text))) return false;
    const wider = notes ? `${text} ${ownWords(item)}` : text;
    return wanted.every((matches) => matches(item, wider));
  });
}

/**
 * S194 : volumes que la recherche ordinaire (searchItems) ne trouve pas, mais dont vos notes, vos avis ou le résumé contiennent les mots, avec la
 * phrase : { notes: [{ item, parts }], resumes: [{ item, parts }] }, les phrases qui réunissent le plus de mots d'abord.
 */
export function searchPassages(items, { query = '', ...filters }) {
  const result = { notes: [], resumes: [] };
  const { kept, excluded } = splitExclusions(query);
  const words = queryWords(withoutPlayers(kept).words);
  if (!words.length) return result;
  const direct = new Set(searchItems(items, { query, ...filters }));
  const inFile = words.map((word) => wideMatcher(word, words.length === 1));
  const refused = excluded.map((word) => wideMatcher(word)).map((matches, index) => inResume(excluded[index], matches, true));
  for (const item of searchItems(items, { query, ...filters }, { notes: true, resumes: true })) {
    if (direct.has(item) || refused.some((matches) => matches(item, ownWords(item)))) continue;
    const text = `${searchableText(item)} ${dealWords(item)} ${otherNames(item)}`;
    const left = words.filter((word, index) => !inFile[index](item, text));
    const others = words.filter((word) => !left.includes(word) && word.length >= 3);
    const noted = ownTexts(item).map((one) => passageOf(one, left, others, normalize, { whole: false })).filter(Boolean).sort((a, b) => b.score - a.score)[0];
    const told = passageOf(resumeOf(item), left, others, normalize);
    const mine = noted && noted.score >= (told?.score ?? 0);
    result[mine ? 'notes' : 'resumes'].push({ item, parts: (mine ? noted : told)?.parts ?? [], score: (mine ? noted : told)?.score ?? 0 });
  }
  for (const [name, hits] of Object.entries(result)) result[name] = hits.sort((a, b) => b.score - a.score).map(({ item, parts }) => ({ item, parts }));
  return result;
}

/**
 * S172 : volumes que la recherche ordinaire (searchItems) ne trouve pas, mais dont un texte gardé (sommaire, page lue) contient les mots :
 * [{ item, extrait: { avant, mot, apres } }]. À part, et montrés après : un mot perdu dans un sommaire ne passe pas devant un titre.
 * Un nombre ne se cherche pas dans les textes, pleins de numéros de page : « casus 12 » ne rend pas tout sommaire qui a une page 12.
 * Comme searchItems, réservé à la Collection : Vérifier n'y lit pas.
 */
export function searchTexts(items, { query = '', ...filters }) {
  const { kept, excluded } = splitExclusions(query);
  const words = queryWords(kept);
  if (!words.some((word) => word.length >= 3 && /\p{L}/u.test(word))) return [];
  const inFile = words.map((word) => wideMatcher(word, words.length === 1));
  const refused = excluded.map((word) => wideMatcher(word));
  return filterItems(items.filter(({ textes }) => textes), filters).flatMap((item) => {
    const text = `${searchableText(item)} ${dealWords(item)} ${otherNames(item)}`;
    const left = words.filter((word, index) => !inFile[index](item, text));
    if (!left.length || left.some((word) => !/\p{L}/u.test(word) || !textWith(item, word, normalize))) return [];
    if (refused.some((matches) => matches(item, text)) || excluded.some((word) => textWith(item, word, normalize))) return [];
    const word = left.reduce((longest, one) => (one.length > longest.length ? one : longest));
    return [{ item, extrait: excerpt(textWith(item, word, normalize), word, normalize) }];
  });
}

/** criteria : { query, type, possession, support, statut, jdr, pret ('oui' | 'non') } ; une valeur vide n'a pas d'effet. */
export function filterItems(items, { query = '', ...filters }) {
  const words = queryWords(query).map((word, _, words) => wordMatcher(word, words.length === 1));
  const active = Object.entries(filters).filter(([, value]) => value);
  return items.filter((item) => {
    if (!active.every(([name, value]) => matchers[name](item, value))) return false;
    if (!words.length) return true;
    const text = searchableText(item);
    return words.every((matches) => matches(item, text));
  });
}

/** Forme canonique d'un code : ISBN-13, ou EAN-13 (un UPC-A reçoit le zéro initial). */
export function canonicalCode(value) {
  const parsed = parseCode(value);
  if (!parsed) return cleanCode(value);
  if (parsed.kind === 'isbn') return parsed.isbn13;
  return parsed.kind === 'upc' ? `0${parsed.code}` : parsed.code;
}

/** Items portant ce code (ISBN-10 ou 13, EAN, UPC), quelle que soit sa forme. */
export function findByCode(items, input) {
  const target = canonicalCode(input);
  if (!target) return [];
  return items.filter(({ ids }) => [ids?.isbn, ids?.ean].some((value) => value && canonicalCode(value) === target));
}

// --- Étiquettes épinglées (S26) ---

const MAX_PINNED = 6;
/** Étiquettes épinglées : textes non vides, sans doublon (casse ignorée), six au plus. */
export function pinnedTags(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw.filter((tag) => typeof tag === 'string' && tag.trim())
    .map((tag) => tag.trim())
    .filter((tag) => !seen.has(tag.toLowerCase()) && seen.add(tag.toLowerCase()))
    .slice(0, MAX_PINNED);
}

// --- Recherches gardées en raccourcis (S72) ---

export const MAX_SAVED_SEARCHES = 8;
export const SEARCH_NAME_MAX = 40;

/** [{ nom, criteres: { query, rayon, statut… } }] : noms et valeurs en texte, sans doublon de nom, huit au plus. */
export function savedSearches(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw.flatMap((search) => {
    const nom = typeof search?.nom === 'string' ? search.nom.replace(/\s+/g, ' ').trim().slice(0, SEARCH_NAME_MAX) : '';
    const criteres = Object.fromEntries(Object.entries(search?.criteres ?? {})
      .filter(([name, value]) => (name === 'query' || Object.hasOwn(matchers, name)) && typeof value === 'string'));
    if (!nom || !Object.keys(criteres).length || seen.has(normalize(nom))) return [];
    seen.add(normalize(nom));
    return [{ nom, criteres }];
  }).slice(0, MAX_SAVED_SEARCHES);
}

// --- S84 (revue n° 3, F2 et F3) : les mots d'un état, et des exemples tirés de la collection ---

/** Mots qu'on tape pour un état et non pour un titre : la vue filtrée qu'ils désignent. */
const STATE_VIEWS = [
  { words: ['en cours', 'en lecture', 'commence', 'commences'], label: 'En cours', values: { possession: '', statut: 'en_cours' } },
  { words: ['a lire', 'pile a lire', 'pile', 'pal', 'pas lu', 'pas lus', 'pas lue', 'pas lues', 'non lu', 'non lus', 'non lue', 'non lues'], label: 'Pile à lire', values: { possession: 'chez_moi', statut: 'pile' } },
  { words: ['lu', 'lus', 'lue', 'lues', 'deja lu', 'deja lus', 'deja lue', 'deja lues', 'fini', 'finis', 'finie', 'finies', 'termine', 'termines', 'terminee', 'terminees'], label: 'Lus', values: { possession: '', statut: 'lu' } },
  { words: ['abandonne', 'abandonnes', 'abandonnee', 'abandonnees'], label: 'Abandonnés', values: { possession: '', statut: 'abandonne' } },
  { words: ['wishlist', 'envie', 'envies', 'souhait', 'souhaits', 'liste d envies', 'a acheter'], label: 'Wishlist', values: { possession: 'wishlist' } },
  { words: ['prete', 'pretes', 'pretee', 'pretees', 'pret', 'prets', 'en pret'], label: 'Prêtés', values: { possession: '', pret: 'oui' } },
  { words: ['attendu', 'attendus', 'attendue', 'attendues', 'commande', 'commandes', 'commandee', 'commandees', 'precommande', 'precommandes', 'en commande', 'souscription', 'souscriptions'], label: 'Attendus', values: { possession: 'attendu' } },
  { words: ['a rendre'], label: 'À rendre', values: { possession: '', emprunt: 'a_rendre' } },
  { words: ['emprunte', 'empruntes', 'empruntee', 'empruntees', 'emprunts', 'mediatheque', 'bibliotheque municipale'], label: 'Médiathèque', values: { possession: 'emprunte' } },
];

/** « En cours », « wishlist », « prêtés »… → { label, values } de la vue ; un autre texte → null. */
export function stateView(query) {
  const text = normalize(String(query ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return STATE_VIEWS.find(({ words }) => words.includes(text)) ?? null;
}

const SMALL_WORDS = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'mes', 'ma', 'mon', 'mais', 'et', 'qui', 'sont', 'en']);
/**
 * S193 : un état et d'autres mots, l'état au début ou à la fin : « bd à lire » → { label: 'Pile à lire', values, reste: 'bd' }. « à lire » seul → reste
 * vide ; sans état → null.
 */
export function stateWithin(query) {
  const words = String(query ?? '').trim().split(/\s+/).filter(Boolean);
  for (let size = Math.min(4, words.length); size; size -= 1) {
    for (const [said, others] of [[words.slice(-size), words.slice(0, -size)], [words.slice(0, size), words.slice(size)]]) {
      const state = stateView(said.join(' '));
      if (state) return { ...state, reste: others.every((word) => SMALL_WORDS.has(normalize(word))) ? '' : others.filter((word) => !SMALL_WORDS.has(normalize(word))).join(' ') };
    }
  }
  return null;
}

/** Le plus fréquent d'une liste de valeurs (null si vide). */
function mostFrequent(values) {
  const counts = new Map();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * Exemples de recherche pris dans la collection : une gamme ou une série, un auteur, une année, une étiquette, une langue
 * étrangère, une exclusion. Chacun trouve au moins un volume (sinon il n'est pas proposé) ; quatre au plus.
 */
export function searchExamples(items, max = 4) {
  const owned = items.filter(({ possession }) => possession !== 'wishlist');
  const range = mostFrequent(owned.map(({ meta }) => meta.gamme || meta.serie));
  const author = mostFrequent(owned.flatMap(({ meta }) => meta.auteurs ?? []).filter((name) => !/fictif|collectif|anonyme/i.test(name)));
  const year = mostFrequent(owned.map(({ meta }) => meta.annee).filter((annee) => Number.isInteger(annee)));
  const tag = mostFrequent(owned.flatMap(({ etiquettes }) => etiquettes ?? []));
  const players = mostFrequent(owned.map(({ meta }) => meta.joueursMax).filter((count) => count > 1)); // S87
  const languages = Object.entries(LANGUAGE_WORDS).filter(([, code]) => code !== 'fr');
  const language = languages.find(([, code]) => owned.some(({ meta }) => normalize(meta.langue ?? '').startsWith(code)))?.[0];
  const lastName = author?.split(/\s+/).at(-1);
  // Une exclusion : la gamme la plus fournie, sans son type d'ouvrage le plus courant (« shadowrun -scénario »).
  const inRange = range ? owned.filter(({ meta }) => (meta.gamme || meta.serie) === range) : [];
  const kind = mostFrequent(inRange.map(({ meta }) => meta.typeOuvrage).filter(Boolean));
  const exclusion = range && kind && inRange.some(({ meta }) => meta.typeOuvrage !== kind) ? `${range} -${kind}` : null;
  const candidates = [range, lastName, players && `${players} joueureuses`, year && String(year), tag, language, exclusion].filter(Boolean);
  const seen = new Set();
  return candidates.filter((query) => {
    const key = normalize(query);
    if (seen.has(key)) return false;
    seen.add(key);
    return searchItems(items, { query }).length > 0;
  }).slice(0, max);
}
