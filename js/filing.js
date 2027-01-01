// Au bon rayon (S173) : un volume que sa série, sa collection, sa gamme ou sa notice disent d'une autre catégorie, un tome dont le titre a servi
// de nom de série, un nom ou un titre mal écrit par un catalogue. Fonctions pures : elles proposent, js/proposals.js le montre à la Collation.

import { CATEGORY_LABELS, formNamedBy, formOf } from './catalog.js';
import { isManual, solidGenre } from './evidence.js';
import { personKey } from './names.js';
import { contributionsOf } from './roles.js';
import { normalize } from './search.js';
import { apartFromSeries, sequels, tomeNumber, tomesOf, unsaid } from './series.js';
import { systemName } from './systems.js';
import { tidied } from './tidy.js';
import { withVolume } from './volume.js';

const DRAWN = ['bd', 'manga', 'comics'];
const plain = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const peopleOf = (item) => new Set([...(item.meta.auteurs ?? []), ...contributionsOf(item).map(({ nom }) => nom)].map(personKey).filter(Boolean));
const sharePerson = (a, b) => { const mine = peopleOf(a); return [...peopleOf(b)].some((key) => mine.has(key)); };
/** Un livre dont rien ne dit que c'est un roman, un essai… : sa catégorie n'est peut-être que celle du dernier ajout. */
const isVague = (item) => item.type === 'livre' && formOf(item).label === 'Livre' && !item.meta.genre?.trim();

function mostCommon(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
}

const asTomes = (nombre, serie) => `comme ${nombre > 1 ? `${nombre} autres tomes` : 'un autre tome'} de « ${serie.trim()} »`;

/**
 * La catégorie que le reste de la bibliothèque, ou la notice, donne à ce volume : { valeur, raison, sur } ou null. sur : assez certain pour être
 * coché d'avance, et suivi à l'ajout. Un roman et son adaptation gardent chacun la leur : le roman a un genre ou une forme.
 */
export function betterType(item, items) {
  const { meta } = item;
  if (DRAWN.includes(item.type)) {
    const genre = solidGenre(item);
    const novel = genre && formNamedBy(genre) === 'Roman' && !contributionsOf(item).some(({ role }) => ['illustrateur', 'dessinateur', 'coloriste', 'scenariste'].includes(role));
    if (novel) return { valeur: 'livre', raison: `sa notice dit « ${genre} »`, sur: true };
    const same = plain(meta.serie) ? items.filter((other) => other.id !== item.id && DRAWN.includes(other.type) && plain(other.meta.serie) === plain(meta.serie) && sharePerson(item, other)) : [];
    const [valeur, nombre] = mostCommon(same.map(({ type }) => type));
    return nombre && !same.some(({ type }) => type === item.type) ? { valeur, raison: asTomes(nombre, meta.serie), sur: true } : null;
  }
  if (!isVague(item)) return null;
  const others = items.filter(({ id }) => id !== item.id);
  const serie = plain(meta.serie);
  if (serie) {
    const [valeur, nombre] = mostCommon(others.filter((other) => DRAWN.includes(other.type) && plain(other.meta.serie) === serie && sharePerson(item, other)).map(({ type }) => type));
    if (valeur) return { valeur, raison: asTomes(nombre, meta.serie), sur: true };
  }
  const gamme = plain(meta.gamme);
  if (gamme) {
    const nombre = others.filter((other) => other.type === 'jdr' && plain(other.meta.gamme) === gamme).length;
    if (nombre) return { valeur: 'jdr', raison: `comme ${nombre > 1 ? `${nombre} autres volumes` : 'un autre volume'} de la gamme « ${meta.gamme.trim()} »`, sur: nombre > 1 };
  }
  const collection = plain(meta.collection);
  if (collection) {
    const same = others.filter((other) => plain(other.meta.collection) === collection && !isVague(other));
    const [valeur, nombre] = mostCommon(same.map(({ type }) => type));
    if (DRAWN.includes(valeur) && nombre > 1 && nombre === same.length) return { valeur, raison: `comme ${nombre} autres volumes de la collection « ${meta.collection.trim()} »`, sur: false };
  }
  return null;
}
/** À l'ajout : la catégorie supposée (celle du dernier choix), sauf si la notice ou vos volumes en disent sûrement une autre. */
export function supposedType(type, { meta, sources = [] }, items) {
  if (![...DRAWN, 'livre'].includes(type) || !meta) return type;
  const better = betterType({ id: null, type, meta, sources }, items);
  return better?.sur ? better.valeur : type;
}
export const typeText = ({ valeur, raison }) => `à ranger en ${CATEGORY_LABELS[valeur]} : ${raison}`;

/**
 * La série d'un volume qui n'en a pas, ou dont le titre en tient lieu : { serie, tome?, raison } ou null. Le tome n'est donné que s'il n'en manque
 * qu'un. Une piste : jamais cochée d'avance.
 */
export function seriesProposals(items) {
  const found = new Map();
  // Un volume d'un des mêmes auteurs, encore sans série, dont la réponse est attendue ou à valider : la place libre est peut-être la sienne.
  const waiting = items.filter(({ ids, meta, sources = [], recherches, trouve }) => !meta.serie?.trim() && !meta.tome && (trouve?.champs?.tome || (ids?.isbn && !recherches?.edition && !sources.some(({ nom }) => nom === 'bnf'))));
  const gapOf = (members, item) => {
    if (waiting.some((other) => other.id !== item.id && members.some((member) => sharePerson(member, other)))) return null;
    if (unsaid(members).length) return null;
    const numbers = new Set(members.flatMap(tomesOf));
    const gaps = Array.from({ length: Math.max(0, ...numbers) }, (_, index) => index + 1).filter((n) => !numbers.has(n));
    return gaps.length === 1 ? String(gaps[0]) : null;
  };
  const give = (item, serie, members, raison) => {
    const tome = item.meta.tome ? null : gapOf(members, item);
    found.set(item.id, { item, serie, ...(tome ? { tome } : {}), raison: tome ? `${raison} ; c'est le seul tome qui manque` : raison });
  };
  for (const { serie, volumes } of apartFromSeries(items)) {
    const lone = volumes.filter(({ meta }) => !meta.tome);
    for (const item of volumes) {
      const other = volumes.find(({ meta }) => plain(meta.titre) !== plain(item.meta.titre));
      give(item, serie, lone.length === 1 ? volumes : [], `comme « ${other.meta.titre} »`);
    }
  }
  // « Le nouveau cycle de… » continue « Le cycle de… » : certaines éditions les numérotent d'un seul tenant.
  for (const { item, volumes, serie } of sequels(items)) {
    const numbers = new Set(volumes.map(({ meta }) => tomeNumber(meta.tome)).filter(Boolean));
    const own = tomeNumber(item.meta.tome);
    const tome = numbers.has(own) ? gapOf(volumes, item) : String(own);
    if (tome) found.set(item.id, { item, serie, tome, raison: numbers.has(own) ? 'dont elle est la suite ; c\'est le seul tome qui manque' : 'dont elle est la suite' });
  }
  const series = new Map();
  for (const item of items) if (item.meta.serie?.trim() && [...DRAWN, 'livre'].includes(item.type)) series.set(plain(item.meta.serie), [...(series.get(plain(item.meta.serie)) ?? []), item]);
  for (const item of items) {
    if (item.meta.serie?.trim() || item.meta.tome || found.has(item.id) || ![...DRAWN, 'livre'].includes(item.type)) continue;
    const members = (series.get(plain(item.meta.titre)) ?? []).filter((other) => other.type === item.type || isVague(item) || isVague(other));
    // Un seul nom commun suffit : une série change parfois de scénariste.
    if (members.some((other) => sharePerson(item, other)))
      give(item, members[0].meta.serie.trim(), members, 'c\'est aussi son titre');
  }
  return [...found.values()];
}

/**
 * La série et le tome d'un volume d'après ses autres éditions, notices de la BnF portant un ISBN : { serie, tome? } ou null. Une série que vous avez déjà, du
 * même auteur, l'emporte et garde votre écriture ; si les éditions donnent plusieurs séries inconnues de vous, aucune n'est retenue.
 */
export function electSeries(records, item, items) {
  const authors = new Set((item.meta.auteurs ?? []).map(personKey));
  const same = records.filter(({ type, meta }) => meta.serie && plain(meta.titre) === plain(item.meta.titre)
    && (item.type === 'livre' ? !type || type === 'livre' || isVague(item) : true) && (meta.auteurs ?? []).some((nom) => authors.has(personKey(nom))));
  const mine = new Map(items.filter((other) => other.id !== item.id && other.meta.serie?.trim() && sharePerson(item, other)).map(({ meta }) => [plain(meta.serie), meta.serie.trim()]));
  const known = same.filter(({ meta }) => mine.has(plain(meta.serie)));
  const kept = known.length ? known : same;
  if (new Set(kept.map(({ meta }) => plain(meta.serie))).size !== 1) return null;
  const { serie } = kept[0].meta;
  const tomes = [...new Set(kept.map(({ meta }) => tomeNumber(meta.tome)).filter(Boolean))];
  return { serie: mine.get(plain(serie)) ?? serie, ...(tomes.length === 1 ? { tome: String(tomes[0]) } : {}) };
}

/**
 * Une envie qui n'a plus lieu d'être (S173) : un tome « manquant » demandé d'après une série mal nommée, ou un tome que vous avez sous son vrai
 * titre. Seulement une fiche créée d'office (son titre est celui de la série, sans code) : → [{ item, raison }].
 */
export function needlessWishes(items) {
  const wishes = items.filter(({ type, possession, ids, meta, sources = [] }) => possession === 'wishlist' && [...DRAWN, 'livre'].includes(type) && !ids?.isbn && !ids?.ean && meta.tome
    && plain(meta.serie) && plain(meta.serie) === plain(meta.titre) && sources.every(({ nom, deduit }) => nom === 'manuel' || deduit));
  if (!wishes.length) return [];
  const owned = items.filter(({ possession }) => possession === 'possede');
  const apart = new Set(apartFromSeries(items).flatMap(({ volumes }) => volumes));
  return wishes.flatMap((item) => {
    const near = owned.filter((other) => other.type === item.type && sharePerson(item, other));
    const held = near.find(({ meta }) => plain(meta.serie) === plain(item.meta.serie) && tomeNumber(meta.tome) === tomeNumber(item.meta.tome));
    if (held) return [{ item, raison: `Vous avez déjà ce tome : « ${held.meta.titre} ».` }];
    const volume = near.find((other) => plain(other.meta.titre) === plain(item.meta.titre) && (apart.has(other) || (plain(other.meta.serie) && plain(other.meta.serie) !== plain(item.meta.serie))));
    return volume ? [{ item, raison: `« ${volume.meta.titre} » est le titre d'un volume que vous avez, pas celui d'une série : ce tome n'existe sans doute pas.` }] : [];
  });
}

// --- Ce que les catalogues écrivent mal ---

const ROLE_WORD = /(?<=\S\s+\S{2,})\s+\(?(?:auteur|autrice|illustrateur|illustratrice|dessinateur|dessinatrice|sc[ée]nariste|traducteur|traductrice)\)?$/iu;
const COMPANY = /\b(?:comics|[ée]ditions)$/iu;
const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** « Lune, Ada, Brume Jr, Jean » : deux personnes en une chaîne ; « Lune, Ada » n'en est qu'une. */
function splitNames(text) {
  if (/^[\p{Lu}-]+(?:\+[\p{Lu}-]+)+$/u.test(text)) return text.split('+'); // « LUNE-A+BRUME-JG »
  const parts = text.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length < 4) return [text.replace(/[\s,;]+$/, '')];
  if (parts.every((part) => /\s/.test(part))) return parts;
  if (parts.length % 2 || /\s/.test(parts[0]) || /\s/.test(parts[1])) return [text];
  return Array.from({ length: parts.length / 2 }, (_, index) => `${parts[index * 2 + 1]} ${parts[index * 2]}`);
}
/** Noms bien écrits, à consulter sans les relire à chaque fiche : { cles, familles }. */
export function nameBook(names) {
  const cles = new Map();
  const familles = new Map();
  for (const nom of names) {
    const key = personKey(nom);
    if (!key || cles.has(key)) continue;
    cles.set(key, nom);
    const last = key.split(' ').at(-1);
    familles.set(last, [...(familles.get(last) ?? []), key]);
  }
  return { cles, familles };
}
const NO_NAMES = nameBook([]);

/** « LUNE-A » → « A. Lune », ou le nom entier s'il est connu ; « Lune Ada » → « Ada Lune », si c'est ainsi qu'il est connu. */
function rightName(name, { cles, familles }) {
  const short = name.match(/^(\p{Lu}{3,})-(\p{Lu}{1,2})$/u);
  if (short) {
    const [, last, initials] = short;
    const full = (familles.get(plain(last)) ?? []).filter((key) => key.includes(' ') && key.startsWith(initials[0].toLowerCase()));
    const exact = full.find((key) => key === `${initials.toLowerCase()} ${plain(last)}`) ?? (full.length === 1 ? full[0] : null);
    return exact ? cles.get(exact) : `${[...initials].join('. ')}. ${capital(last)}`;
  }
  const words = name.split(/\s+/);
  return words.length !== 2 || cles.has(personKey(name)) ? name : cles.get(personKey(`${words[1]} ${words[0]}`)) ?? name;
}
/** known : nameBook() de noms bien écrits, ceux que les catalogues donnent avec un rôle. */
export function cleanAuthors(authors, known = NO_NAMES) {
  const names = authors.flatMap(splitNames).map((name) => rightName(name.replace(ROLE_WORD, '').trim(), known)).filter(Boolean);
  const people = names.filter((name) => !COMPANY.test(name));
  const seen = new Set();
  return (people.length ? people : names).filter((name) => !seen.has(personKey(name)) && seen.add(personKey(name)));
}

export function cleanTitle(title) {
  let text = title.replace(/\s*\((?:french|english) edition\)\s*$/i, '')
    .replace(/\s*\((?:[^()]*\b(?:COMICS|[EÉ]DITIONS?)|(?=[^()]*\.)[\p{Lu}\d .'&-]{5,})\)\s*$/u, '').trim();
  if ((text.match(/"/g) ?? []).length === 1 && /^"|"$/.test(text)) text = text.replace('"', '').trim();
  return !text || text === title.trim() ? title : text.charAt(0).toUpperCase() + text.slice(1);
}
/** Caractères perdus en route (« ï¿½DITIONS ») : la parenthèse qui les porte s'en va, sinon le É d'« Éditions » revient. */
export const cleanPublisher = (name) => (/\uFFFD|ï¿½/.test(name)
  ? name.replace(/\s*\([^()]*(?:\uFFFD|ï¿½)[^()]*\)/g, '').replace(/(?:\uFFFD|ï¿½)(?=DITION)/g, 'É').replace(/(?:\uFFFD|ï¿½)(?=dition)/g, 'É').trim() || name : name);

/** Une notice aux noms remis en ordre ; la même si rien n'est à reprendre. */
export function cleanNotice(meta, known = NO_NAMES) {
  if (!meta) return meta;
  const next = { ...meta };
  if (typeof meta.titre === 'string') next.titre = cleanTitle(meta.titre);
  if (typeof meta.serie === 'string') next.serie = cleanTitle(meta.serie);
  if (typeof meta.editeur === 'string') next.editeur = cleanPublisher(meta.editeur);
  if (Array.isArray(meta.auteurs)) {
    const names = cleanAuthors(meta.auteurs, known);
    if (names.join('|') !== meta.auteurs.join('|')) next.auteurs = names;
  }
  if (typeof meta.systeme === 'string') next.systeme = systemName(meta.systeme);
  for (const [field, value] of Object.entries(tidied(next))) { // S181 ; un champ vidé s'en va : absent, une autre source peut le donner
    if (value === null) delete next[field];
    else next[field] = value;
  }
  return Object.keys(meta).some((field) => next[field] !== meta[field]) ? next : meta;
}

const WRITTEN = ['titre', 'sousTitre', 'serie', 'editeur', 'auteurs', 'collection', 'gamme', 'edition', 'systeme'];
/** Ce qui est mal écrit sur une fiche : { meta, champs } ou null. Ce que vous avez saisi reste. */
export function writtenBetter(item, known) {
  const cleaned = cleanNotice(item.meta, known);
  if (cleaned === item.meta) return null;
  const kept = { ...cleaned };
  for (const field of WRITTEN) if (isManual(item, field)) { if (field in item.meta) kept[field] = item.meta[field]; }
  // Le sous-titre devenu titre ne se perd pas si le titre, lui, est de votre main.
  if (kept.titre === item.meta.titre && cleaned.titre !== item.meta.titre && item.meta.sousTitre) kept.sousTitre = item.meta.sousTitre;
  const meta = kept.titre !== item.meta.titre ? withVolume(kept) : kept;
  const champs = [...WRITTEN, 'tome'].filter((field) => meta[field] !== item.meta[field]);
  return champs.length ? { meta, champs } : null;
}
