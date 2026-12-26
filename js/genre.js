// Genre d'un volume (S22) : roman, essai, poésie… pour les livres ; genre Discogs pour la musique. Fonctions pures.
//
// Livres, notices BnF (docs/samples/bnf-cadre-classement.txt) :
//   1. zone 686 $a, cadre de classement de la Bibliographie nationale française (liste officielle de la BnF) :
//      801 Poésie, 802 Théâtre, 803 Romans, 804 Essais littéraires, 809 Jeunesse, 920 Biographies… ;
//      les anciens codes (83, 823…), absents de la liste, sont ignorés ;
//   2. sinon, zone 105 $a (manuel UNIMARC, zone 105) : position 11 « genre littéraire », position 12 « biographie ».
//      La BnF code « a » (fiction) des textes littéraires en général (Les Fleurs du mal) : ce code seul ne dit rien.
// Musique : champs genre et style des résultats Discogs (docs/samples/discogs-search-*.json), en anglais comme chez Discogs.
// Le genre reste une saisie libre : ces listes ne sont que des propositions.

// Une bande dessinée (805) ou un jeu (793) ne reçoit pas de genre : son type le dit déjà.
import { formNamedBy, isMusicType } from './catalog.js';
import { hasStyles } from './media.js';
import { normalize } from './search.js';
const CLASSIFICATION = {
  800: 'Critique littéraire', 801: 'Poésie', 802: 'Théâtre', 803: 'Roman', 804: 'Essai', 809: 'Jeunesse', 920: 'Biographie',
};
// Anciens codes, absents de la liste officielle : sens établi par relevé (docs/samples/bnf-anciens-codes.txt, S54).
const FORMER_CLASSES = { 820: 'Critique littéraire', 821: 'Poésie', 822: 'Théâtre', 823: 'Roman', 83: 'Roman' };
const NO_GENRE_CLASSES = ['793', '805'];
const LITERARY = { b: 'Théâtre', c: 'Essai', d: 'Humour', e: 'Lettres', f: 'Nouvelles', g: 'Poésie', h: 'Discours', i: 'Livret' };
const BIOGRAPHY = ['a', 'b', 'c'];

/** Genres proposés pour les livres, BD, comics et JdR (en plus de ceux déjà utilisés). */
export const BOOK_GENRES = [
  'Roman', 'Nouvelles', 'Poésie', 'Théâtre', 'Essai', 'Documentaire', 'Biographie', 'Jeunesse', 'Album jeunesse',
  'Humour', 'Critique littéraire', 'Pratique', 'Beau livre', 'Policier', 'Thriller', 'Science-fiction', 'Fantasy', 'Fantastique', 'Horreur',
];

/**
 * Genre d'après le cadre de classement (codes 686, dans l'ordre de la notice), ou null.
 * Les autres classes de la liste officielle (sciences, arts, histoire…) donnent « Documentaire ».
 */
export function genreFromClassification(codes = []) {
  for (const raw of codes) {
    const code = raw?.trim();
    if (FORMER_CLASSES[code]) return FORMER_CLASSES[code];
    if (!/^\d{3}$/.test(code) || code.startsWith('82') || code.startsWith('84')) continue; // ancien cadre (« 1 », « 840 ») : trop mêlé
    if (NO_GENRE_CLASSES.includes(code)) return null;
    if (CLASSIFICATION[code]) return CLASSIFICATION[code];
    if (code[0] !== '8') return 'Documentaire';
  }
  return null;
}

/**
 * Genre d'après le code 105 $a d'une notice UNIMARC, ou null. Une bande dessinée (« t » en nature du contenu)
 * n'en reçoit pas. « a » (fiction, posé sur la littérature en général), « y » et « z » ne disent rien d'utile.
 */
export function genreFromUnimarc(coded) {
  if (typeof coded !== 'string' || coded.length < 12) return null;
  if (coded.slice(4, 8).includes('t')) return null;
  const literary = LITERARY[coded[11]];
  if (literary) return literary;
  return BIOGRAPHY.includes(coded[12]) ? 'Biographie' : null;
}

/** Genre d'une notice BnF : cadre de classement d'abord, zone 105 ensuite ; rien pour une bande dessinée, que son type dit déjà. */
export function genreFromBnf({ classification, coded }) {
  // S54 : la BnF classe aussi des BD en 803 (romans) ou 920 (biographies) ; la zone 105 (« t ») tranche.
  if (typeof coded === 'string' && coded.slice(4, 8).includes('t')) return null;
  const fromClass = genreFromClassification(classification);
  if (fromClass) return fromClass;
  // Une BD ou un jeu classé comme tel : pas de genre, même si la zone 105 en propose un.
  if ((classification ?? []).some((code) => NO_GENRE_CLASSES.includes(code?.trim()))) return null;
  return genreFromUnimarc(coded);
}

// Forme et genre en toutes lettres (zone 608 du Sudoc, vocabulaire Rameau : « Roman de science-fiction pour la jeunesse »),
// du plus précis au plus général : le premier motif reconnu l'emporte.
const FORMS = [
  [/science[- ]fiction|space opera|dystopi|uchroni|anticipation|cyberpunk|steampunk/, 'Science-fiction'],
  [/\bfantasy\b/, 'Fantasy'],
  [/horreur|epouvante|gothique/, 'Horreur'],
  [/thriller|espionnage/, 'Thriller'],
  [/polici|roman noir|detective/, 'Policier'],
  [/fantastique/, 'Fantastique'],
  [/poesie|poeme/, 'Poésie'],
  [/theatre|piece de theatre/, 'Théâtre'],
  [/biograph|memoires\b/, 'Biographie'],
  [/correspondance/, 'Lettres'],
  [/humoristi|humour/, 'Humour'],
  [/\bnouvelles\b/, 'Nouvelles'],
  [/\bessais?\b/, 'Essai'],
  [/jeunesse|pour enfants/, 'Jeunesse'],
  [/^romans?\b(?! graphique)/, 'Roman'],
];

// Styles nommés par ces mêmes formes (S118), en plus du genre.
const FORM_STYLES = [
  [/dystopi/, 'Dystopie'], [/uchroni/, 'Uchronie'], [/anticipation/, 'Anticipation'], [/space opera/, 'Space opera'], [/cyberpunk/, 'Cyberpunk'], [/steampunk/, 'Steampunk'],
  [/post-?apocalypti/, 'Post-apocalyptique'], [/gothique/, 'Gothique'], [/espionnage/, 'Espionnage'], [/historique/, 'Historique'],
  [/\bshonen\b/, 'Shônen'], [/\bshojo\b/, 'Shôjo'], [/\bseinen\b/, 'Seinen'], [/\bjosei\b/, 'Josei'],
];

const TOO_BROAD = ['roman', 'documentaire']; // ne nuance rien
const styleKey = (value) => normalize(String(value ?? '')).replace(/\s+/g, ' ').trim();
/** Styles sans doublon (casse et accents), sans le genre déjà posé ni les formes trop larges ; null s'il n'en reste pas. */
export function cleanStyles(values, genre = null) {
  const seen = new Set([styleKey(genre), '', ...TOO_BROAD]);
  const kept = values.filter((value) => { const key = styleKey(value); return !seen.has(key) && seen.add(key); });
  return kept.length ? kept : null;
}

/** Styles d'après des formes en toutes lettres : tout ce qu'elles nomment, sauf le genre retenu. */
export function stylesFromForms(forms = []) {
  const texts = forms.map((form) => normalize(form ?? '').trim());
  return cleanStyles([...FORMS, ...FORM_STYLES].filter(([pattern]) => texts.some((text) => pattern.test(text))).map(([, name]) => name), genreFromForms(forms));
}

/**
 * Genres écrits par une boutique (S118) : « Lovecraftien / Horreur Cosmique » → genre Horreur, et les deux styles tels quels.
 * Sans genre reconnu, le premier nom est le genre.
 */
export function genreFromLabels(labels = []) {
  const names = labels.flatMap((label) => String(label ?? '').split(/\s*[/;,]\s*/)).map((name) => name.trim()).filter(Boolean);
  const genre = genreFromForms(names) ?? names[0] ?? null;
  return { genre, styles: cleanStyles(names, genre) };
}

/** Genre d'après des formes en toutes lettres, ou null (« Bandes dessinées », « Mangas » : le type le dit déjà). */
export function genreFromForms(forms = []) {
  const texts = forms.map((form) => normalize(form ?? '').trim());
  return FORMS.find(([pattern]) => texts.some((text) => pattern.test(text)))?.[1] ?? null;
}

// Forme d'un livre (S122), à part de son genre : « Nouvelles de science-fiction » est un recueil de nouvelles. « Roman pour la
// jeunesse » reste rangé avec la jeunesse, comme avant.
const BOOK_FORMS_NAMED = [
  [/jeunesse|pour enfants/, 'Jeunesse'], [/\bnouvelles\b/, 'Nouvelles'], [/poesie|poeme/, 'Poésie'], [/theatre/, 'Théâtre'],
  [/biograph|memoires\b/, 'Documentaire'], [/\bessais?\b/, 'Essai'], [/^romans?\b(?! graphique)/, 'Roman'],
];
/** Forme d'après la zone 608 du Sudoc, ou null. */
export function formFromForms(forms = []) {
  const texts = forms.map((form) => normalize(form ?? '').trim());
  return BOOK_FORMS_NAMED.find(([pattern]) => texts.some((text) => pattern.test(text)))?.[1] ?? null;
}

// « Forme de l'œuvre » de Wikidata (P7937, reprise par Inventaire), libellés vérifiés le 2026-12-26 (docs/samples/inventaire-forme.json).
const WIKIDATA_FORMS = {
  Q49084: 'Nouvelles', Q1279564: 'Nouvelles', Q482: 'Poésie', Q12106333: 'Poésie', Q5185279: 'Poésie', Q25379: 'Théâtre', Q35760: 'Essai',
  Q36279: 'Documentaire', Q4184: 'Documentaire', Q8261: 'Roman', Q149537: 'Roman',
};
/** Forme d'après des identifiants Wikidata ; une œuvre dite aussi « roman » reste un roman (Chroniques martiennes). */
export function formFromWikidata(ids = []) {
  const known = ids.map((id) => WIKIDATA_FORMS[String(id).replace('wd:', '')]).filter(Boolean);
  return known.includes('Roman') ? 'Roman' : known[0] ?? null;
}

/** Forme que dit une notice de la BnF : ses classes de livres sont des formes (« Romans », « Essais »), jamais des genres. */
export const formFromBnf = (notice) => formNamedBy(genreFromBnf(notice));

// Genres de Wikidata (P136, repris par Inventaire), libellés vérifiés le 2026-12-22.
const WIKIDATA_GENRES = {
  Q24925: 'Science-fiction', Q905770: 'Science-fiction', Q2630193: 'Science-fiction', Q944250: 'Science-fiction', Q15062348: 'Science-fiction', Q197949: 'Science-fiction',
  Q132311: 'Fantasy', Q1080374: 'Fantasy', Q193606: 'Horreur', Q16575965: 'Horreur', Q192782: 'Horreur',
  Q182015: 'Thriller', Q622291: 'Thriller', Q5937792: 'Policier', Q208505: 'Policier', Q1093312: 'Policier', Q6585139: 'Policier', Q186424: 'Policier',
  Q482: 'Poésie', Q25379: 'Théâtre', Q36279: 'Biographie', Q4184: 'Biographie', Q5977103: 'Humour', Q49084: 'Nouvelles', Q35760: 'Essai',
  Q11163999: 'Jeunesse', Q56451354: 'Jeunesse', Q8261: 'Roman', Q192239: 'Roman', Q223945: 'Roman', Q858330: 'Roman',
};
/** Genre d'après des identifiants Wikidata, dans l'ordre de précision de la liste ci-dessus ; null si aucun n'est connu. */
export function genreFromWikidata(ids = []) {
  const known = ids.map((id) => WIKIDATA_GENRES[String(id).replace('wd:', '')]).filter(Boolean);
  return Object.values(WIKIDATA_GENRES).find((genre) => known.includes(genre)) ?? null;
}

// Les plus fins de ces identifiants disent aussi un style (libellés français relevés sur Wikidata le 2026-12-25).
const WIKIDATA_STYLES = {
  Q944250: 'Anticipation', Q2630193: 'Planet opera', Q15062348: 'Dystopie', Q197949: 'Post-apocalyptique', Q1080374: 'Science fantasy', Q192782: 'Gothique',
  Q622291: 'Thriller politique', Q1093312: 'Historique', Q192239: 'Historique', Q223945: 'Apprentissage', Q858330: 'Romance', Q4184: 'Autobiographie',
};
/** Styles d'une œuvre Wikidata : ses autres genres, et les plus fins (S118). */
export function stylesFromWikidata(ids = []) {
  const known = ids.map((id) => String(id).replace('wd:', ''));
  return cleanStyles([...known.map((id) => WIKIDATA_GENRES[id]), ...known.map((id) => WIKIDATA_STYLES[id])].filter(Boolean), genreFromWikidata(ids));
}

/** Le plus précis des genres donnés par plusieurs sources : « Roman » cède la place à « Policier », rien d'autre ne se remplace. */
export const mostPrecise = (genres) => genres.find((genre) => genre && genre !== 'Roman') ?? genres.find(Boolean) ?? null;

// S120 : noms si larges qu'ils ne disent presque rien d'un disque (genres de Discogs) : gardés en dernier, sans île à eux.
// « Reggae » et « Blues » n'y sont pas : ils sont aussi des styles, assez précis pour réunir.
const BROAD_MUSIC = new Set(['electronic', 'rock', 'pop', 'hiphop', 'jazz', 'classical', 'latin', 'funksoul', 'stagescreen', 'nonmusic', 'brassmilitary', 'childrens']);
export const isBroadMusic = (name) => BROAD_MUSIC.has(spellingKey(name));
const isName = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * Styles d'un disque (S120) : own, tels quels, puis more sans ce qui est déjà dit (à l'écriture près) ni le genre ; les noms larges
 * à la fin. « Funk / Soul » n'ajoute rien à « Funk » ; un nom à virgule (« Folk, World, & Country ») se couperait en trois à la saisie.
 */
export function musicStyles(own, more = [], genre = null) {
  const kept = [...new Set(own.filter(isName))];
  const seen = new Set([...kept, genre].filter(Boolean).map(spellingKey));
  for (const name of more) {
    if (!isName(name) || name.includes(',') || seen.has(spellingKey(name)) || (name.includes(' / ') && name.split(' / ').some((part) => seen.has(spellingKey(part))))) continue;
    seen.add(spellingKey(name));
    kept.push(name);
  }
  const sorted = [...kept.filter((name) => !isBroadMusic(name)), ...kept.filter(isBroadMusic)];
  return sorted.length ? sorted : null;
}

/**
 * Genre (le premier, le plus large : « Electronic », « Rock ») et styles d'un résultat Discogs. S120 : styles aussi des autres
 * pressages du même album (others), puis les autres genres.
 */
export function genreFromDiscogs(result, others = []) {
  const genre = result?.genre?.find(isName) ?? null;
  const all = [result, ...others];
  return { genre, styles: musicStyles(result?.style ?? [], [...all.flatMap((one) => one?.style ?? []), ...all.flatMap((one) => one?.genre ?? [])], genre) };
}

// MusicBrainz écrit tout en minuscules ; Discogs met une capitale à chaque mot (« Trip Hop », « Synth-pop »).
const ACRONYMS = { 'r&b': 'R&B', edm: 'EDM', idm: 'IDM', ebm: 'EBM', aor: 'AOR', uk: 'UK', nwobhm: 'NWOBHM' };
const capital = (word) => ACRONYMS[word] ?? word.charAt(0).toUpperCase() + word.slice(1);
const likeDiscogs = (name) => (/chanson|variété|française/.test(name) ? capital(name) : name.split(' ').map(capital).join(' '));
const MAX_VOTED = 6;
/**
 * Genre et styles d'un album MusicBrainz (docs/samples/musicbrainz-release-group.json) : genres votés, les plus votés d'abord.
 * Sous le cinquième des voix du premier, un nom ne compte pas (« interview » : 1 voix, « electronic » : 18). Genre : le premier nom large, comme Discogs.
 */
export function genreFromMusicBrainz(genres = []) {
  const voted = genres.filter(({ name, count }) => isName(name) && count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const names = voted.filter(({ count }) => count * 5 >= voted[0].count).slice(0, MAX_VOTED).map(({ name }) => likeDiscogs(name.trim()));
  const genre = names.find(isBroadMusic) ?? names[0] ?? null;
  return { genre, styles: musicStyles([], names, genre) };
}

/** Genres déjà utilisés dans la collection, puis les propositions, sans doublon (casse ignorée), pour un type. */
export function genreSuggestions(items, type) {
  const music = isMusicType(type);
  const used = items.filter((item) => isMusicType(item.type) === music)
    .map(({ meta }) => meta?.genre?.trim()).filter(Boolean);
  const seen = new Set();
  return [...used, ...(music ? [] : BOOK_GENRES)].filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Styles proposés (S118), en plus de ceux déjà utilisés ; la saisie reste libre.
const STYLES = {
  livre: ['Historique', 'Aventure', 'Enquête', 'Espionnage', 'Dystopie', 'Space opera', 'Cyberpunk', 'Post-apocalyptique', 'Urban fantasy', 'Gothique', 'Romance', 'Apprentissage'],
  jdr: ['Lovecraftien', 'Médiéval-fantastique', 'Enquête', 'Occulte', 'Historique', 'Cyberpunk', 'Space opera', 'Post-apocalyptique', 'Steampunk', 'Urban fantasy', 'Super-héros', 'Aventure'],
  comics: ['Super-héros', 'Aventure', 'Historique', 'Enquête', 'Dystopie', 'Space opera', 'Post-apocalyptique', 'Humour'],
  manga: ['Shônen', 'Seinen', 'Shôjo', 'Josei', 'Aventure', 'Historique', 'Sport', 'Humour'],
  bd: ['Aventure', 'Historique', 'Enquête', 'Humour', 'Dystopie', 'Space opera', 'Western', 'Romance'],
};

// S119 : une seule orthographe. Abréviations, toujours remplacées par le nom entier quand il est aussi dans la bibliothèque.
const SHORT = { sf: 'sciencefiction', scifi: 'sciencefiction', polar: 'policier', romanpolicier: 'policier', postapo: 'postapocalyptique' };
const bare = (value) => styleKey(value).split(/[^\p{L}\p{N}]+/u).map((word) => (word.length > 3 ? word.replace(/s$/, '') : word)).join('');
/** Même nom à l'écriture près : casse, accents, tirets, espaces, pluriel, abréviation courante. */
export const spellingKey = (value) => SHORT[bare(value)] ?? bare(value);
/** Ce nom est-il une abréviation ? */
export const isShort = (value) => Object.hasOwn(SHORT, bare(value));
const PROPOSED = new Set([...BOOK_GENRES, ...Object.values(STYLES).flat(), ...FORM_STYLES.map(([, name]) => name)]);
/** Écriture proposée par l'application : départage une égalité. */
export const isProposed = (value) => PROPOSED.has(value);

/** Styles à proposer pour une catégorie : ceux de ses volumes, du plus porté au moins porté, puis la liste ci-dessus. [] sans styles. */
export function styleSuggestions(items, type) {
  if (!hasStyles(type)) return [];
  const same = (other) => (isMusicType(type) ? isMusicType(other) : other === type);
  const counts = new Map();
  for (const { type: other, meta } of items) {
    if (!same(other)) continue;
    for (const style of meta?.styles ?? []) {
      const entry = counts.get(styleKey(style)) ?? { style, n: 0 };
      entry.n += 1;
      counts.set(styleKey(style), entry);
    }
  }
  const used = [...counts.values()].sort((a, b) => b.n - a.n || a.style.localeCompare(b.style, 'fr')).map(({ style }) => style);
  return cleanStyles([...used, ...(isMusicType(type) ? [] : STYLES[type] ?? STYLES.livre)]) ?? [];
}
