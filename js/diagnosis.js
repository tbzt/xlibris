// Diagnostic de la collection (S63) : ce qui paraît faux ou incertain dans les fiches, du plus grave au moins grave. Fonctions
// pures, sans aucune requête : on ne lit que ce que les fiches contiennent. Ce que les sources peuvent remplir seules reste
// l'affaire des recherches par lots (completion.js) ; ici, ce qui demande un regard.
//
// Traces sur la fiche : soupcon { titre, date } — les sources décrivent un autre ouvrage pour ce code ;
// verifie { anomalie: jour } — l'utilisateur a répondu « C'est normal ».

import { isMusicType, rayonOf } from './catalog.js';
import { missingFields } from './completion.js';
import { disagreements, solidGenre, solidStyles } from './evidence.js';
import { isProposed, isShort, spellingKey } from './genre.js';
import { isPeriodical, parseCode } from './isbn.js';
import { isMagazine } from './issues.js';
import { nameKey } from './ranges.js';
import { numberOf } from './series.js';

/** Anomalies, dans l'ordre de gravité : une fiche fausse avant une fiche incomplète. */
export const ANOMALIES = {
  autre: { titre: 'Peut-être un autre ouvrage', aide: 'Pour ce code, les sources décrivent un livre sans rapport avec la fiche : code mal lu, ou mauvaise notice.' },
  code: { titre: 'Code illisible', aide: 'La clé de contrôle ne correspond pas : un chiffre est sans doute faux. Aucune source ne peut le reconnaître.' },
  titre: { titre: 'Titre à vérifier', aide: 'Un code à la place du titre, un titre tout en majuscules, ou un reste de notice.' },
  tome: { titre: 'Tomes incohérents', aide: 'Deux titres différents pour le même tome, ou un tome sans série : la série ne peut pas se ranger.' },
  desaccord: { titre: 'Sources en désaccord', aide: 'Deux catalogues se contredisent. À trancher plus bas, ou dans la fiche.' },
  incomplet: { titre: 'Incomplets, introuvables tout seuls', aide: 'Sans code-barres, ou déjà cherchés en vain : aucune recherche groupée ne les complétera. À remplir à la main ou depuis une page.' },
};
const ORDER = Object.keys(ANOMALIES);

const NAMES = { auteurs: 'auteurice', editeur: 'éditeur', couvertureUrl: 'couverture', gamme: 'gamme' };
const LEFTOVER = /\s[/[]\s*$|^\[|\[(?:texte imprim[ée]|images? anim[ée]e?s?)\]|&(?:amp|quot|#\d+);/i;

/** Un titre qui n'en est sans doute pas un ; phrase, ou null. */
export function titleProblem({ meta: { titre, serie } }) {
  const text = titre.trim();
  if (/^[\d\s-]{8,}x?$/i.test(text)) return 'Le titre est un code.';
  if (/^(sans titre|titre|inconnu|untitled|\?+)$/i.test(text)) return 'Le titre n\'est pas renseigné.';
  if (LEFTOVER.test(text)) return 'Le titre garde un reste de notice.';
  const letters = text.replace(/[^\p{L}]/gu, '');
  // Un mot seul en capitales est souvent voulu (« SPQR », « XIII ») ; une série ainsi nommée aussi.
  if (letters.length > 8 && letters === letters.toLocaleUpperCase('fr') && letters !== letters.toLocaleLowerCase('fr') && /\s/.test(text) && nameKey(serie) !== nameKey(text)) return 'Le titre est tout en majuscules.';
  return null;
}

function codeProblem({ ids }) {
  const wrong = [ids?.isbn, ids?.ean].find((code) => code && !parseCode(code));
  return wrong ? `${wrong} n'est pas un code valide.` : null;
}

/** S181 : la boutique Black Book vend à part le livre et son PDF ; la page du second n'a ni ISBN ni auteur. */
const isPdfPage = ({ ids, supports }) => /\/produit\/\d+PDF\//.test(ids?.pageUrl ?? '') && !supports?.includes('pdf');
/** Champs essentiels absents qu'aucune recherche groupée ne remplira : pas de code, ou cherchés en vain. */
export function incomplete(item) {
  const code = [item.ids?.isbn, item.ids?.ean].find(Boolean);
  if (code && !isPeriodical(code) && !item.recherches?.champs && !item.recherches?.tout) return null;
  if (isMagazine(item)) return null; // S170 : rien d'obligatoire au-delà du titre et du numéro
  if (item.trouve) return null; // S113 : une réponse attend d'être validée
  const games = rayonOf(item) === 'ludotheque' && item.type !== 'jdr'; // un jeu de société n'a pas toujours d'auteur nommé
  const missing = missingFields(item).filter((field) => NAMES[field] && !(games && field === 'auteurs'));
  return missing.length ? `Sans ${missing.map((field) => NAMES[field]).join(', ').replace(/, ([^,]*)$/, ' ni $1')}${code ? ', cherché en vain' : ''}.${isPdfPage(item) ? ' Sa page est celle du PDF : celle du livre donnerait le reste.' : ''}` : null;
}

/** Volumes possédés d'une même série qui se disputent un tome sous des titres différents : Map id → phrase. */
function tomeClashes(items) {
  const places = new Map();
  for (const item of items) {
    const number = numberOf(item);
    if (number == null || !item.meta.serie?.trim() || isMusicType(item.type) || isMagazine(item)) continue; // S170 : deux exemplaires d'un numéro sont un doublon, traité ailleurs
    const key = `${item.type}|${nameKey(item.meta.serie)}|${number}`;
    places.set(key, [...(places.get(key) ?? []), item]);
  }
  const clashes = new Map();
  for (const members of places.values()) {
    if (new Set(members.map(({ meta }) => nameKey(meta.titre))).size < 2) continue; // même titre : doublon ou autre édition, traités ailleurs
    for (const item of members) {
      const other = members.find(({ id, meta }) => id !== item.id && nameKey(meta.titre) !== nameKey(item.meta.titre));
      clashes.set(item.id, `Tome ${numberOf(item)} de « ${item.meta.serie.trim()} », comme « ${other.meta.titre} ».`);
    }
  }
  return clashes;
}

/** [{ anomalie, volumes: [{ item, texte }] }], les plus graves d'abord ; les volumes possédés seulement, sauf « C'est normal ». */
export function diagnose(items) {
  const owned = items.filter(({ possession }) => possession === 'possede');
  const clashes = tomeClashes(owned);
  const found = Object.fromEntries(ORDER.map((name) => [name, []]));
  for (const item of owned) {
    const problems = {
      autre: item.soupcon && `Les sources donnent « ${item.soupcon.titre} ».`,
      code: codeProblem(item),
      titre: titleProblem(item),
      tome: clashes.get(item.id) ?? (item.meta.tome && !item.meta.serie?.trim() && !item.meta.gamme?.trim() && !isMusicType(item.type) ? `Tome ${item.meta.tome}, mais aucune série.` : null),
      desaccord: disagreements(item).length ? `Sur ${disagreements(item).map(({ field }) => ({ titre: 'le titre', auteurs: 'l\'auteurice', editeur: 'l\'éditeur', annee: 'l\'année', pages: 'le nombre de pages', tome: 'le tome', langue: 'la langue' }[field])).join(', ')}.` : null,
      incomplet: incomplete(item),
    };
    for (const name of ORDER) if (problems[name] && !item.verifie?.[name]) found[name].push({ item, texte: problems[name] });
  }
  return ORDER.map((anomalie) => ({ anomalie, volumes: found[anomalie].sort((a, b) => a.item.meta.titre.localeCompare(b.item.meta.titre, 'fr', { numeric: true })) }))
    .filter(({ volumes }) => volumes.length);
}

/** « C'est normal » : l'anomalie n'est plus signalée pour ce volume. */
export const markNormal = (item, anomalie, date) => ({ ...item, verifie: { ...item.verifie, [anomalie]: date } });

/** « Reprendre » (S113) : l'anomalie sera signalée de nouveau. */
export function unmarkNormal(item, anomalie) {
  const { [anomalie]: gone, ...others } = item.verifie ?? {};
  const { verifie, ...rest } = item;
  return Object.keys(others).length ? { ...rest, verifie: others } : rest;
}

/** Les sources parlent d'un autre ouvrage : noté, pour ne pas l'oublier avec l'écran. */
export const withSuspicion = (item, titre, date) => ({ ...item, soupcon: { titre, date }, controle: date });
/** Fiche corrigée ou confirmée : le soupçon et ce qu'on en avait dit tombent. */
export function withoutSuspicion(item) {
  if (!item.soupcon && !item.verifie?.autre) return item;
  const { soupcon, verifie, ...rest } = item;
  const { autre, ...others } = verifie ?? {};
  return Object.keys(others).length ? { ...rest, verifie: others } : rest;
}

const DRAWN = ['bd', 'manga', 'comics'];
/** La valeur la plus fréquente, si elle domine nettement ; sinon null. */
function majority(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
  return first && first[1] > (second?.[1] ?? 0) ? first[0] : null;
}

/**
 * Genres et styles écrits de plusieurs façons (S119) : Map écriture à remplacer → écriture retenue. La plus fréquente parmi les
 * valeurs non déduites ; à égalité, celle que propose l'application, sinon rien. Une abréviation (« SF ») ne l'emporte jamais.
 * Sans les disques, dont les noms viennent de Discogs.
 */
export function genreSpellings(items) {
  const groups = new Map(); // clé → Map écriture → n
  const note = (name, n) => {
    const key = spellingKey(name);
    if (!key) return;
    if (!groups.has(key)) groups.set(key, new Map());
    const spellings = groups.get(key);
    spellings.set(name.trim(), (spellings.get(name.trim()) ?? 0) + n);
  };
  for (const item of items) {
    if (isMusicType(item.type)) continue;
    const solid = [solidGenre(item), ...solidStyles(item)].filter(Boolean);
    for (const name of [item.meta.genre, ...(item.meta.styles ?? [])]) if (name?.trim()) note(name, solid.includes(name) || solid.includes(name.trim()) ? 1 : 0);
  }
  const chosen = new Map();
  for (const spellings of groups.values()) {
    if (spellings.size < 2) continue;
    const whole = [...spellings].filter(([name]) => !isShort(name)).sort((a, b) => b[1] - a[1]);
    const best = whole.filter(([, n]) => n === whole[0][1]);
    const keep = best.length === 1 ? best[0][0] : best.find(([name]) => isProposed(name))?.[0];
    if (keep) for (const name of spellings.keys()) if (name !== keep) chosen.set(name, keep);
  }
  return chosen;
}

/**
 * Séries et gammes écrites de deux façons, ou rangées en deux catégories de bande dessinée : corrections proposées d'après la
 * majorité de vos volumes. [{ item, champ: 'serie' | 'gamme' | 'type', valeur, nombre }] ; rien en cas d'égalité.
 */
export function harmonize(items) {
  const proposals = [];
  const groups = (key) => {
    const map = new Map();
    for (const item of items) {
      const name = key(item);
      if (name) map.set(name, [...(map.get(name) ?? []), item]);
    }
    return [...map.values()].filter((members) => members.length > 1);
  };
  for (const champ of ['serie', 'gamme']) {
    for (const members of groups((item) => nameKey(item.meta[champ]) && `${item.type}|${nameKey(item.meta[champ])}`)) {
      const valeur = majority(members.map(({ meta }) => meta[champ].trim()));
      if (valeur) for (const item of members) if (item.meta[champ].trim() !== valeur) proposals.push({ item, champ, valeur, nombre: members.filter(({ meta }) => meta[champ].trim() === valeur).length });
    }
  }
  for (const members of groups((item) => DRAWN.includes(item.type) && nameKey(item.meta.serie))) {
    const valeur = majority(members.map(({ type }) => type));
    if (valeur) for (const item of members) if (item.type !== valeur) proposals.push({ item, champ: 'type', valeur, nombre: members.filter(({ type }) => type === valeur).length });
  }
  return proposals;
}
