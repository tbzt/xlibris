// Tomes manquants d'une série (S16). Fonctions pures.
//
// Une série = même type et même nom de série (meta.serie, casse et accents ignorés). Seuls les tomes
// numérotés comptent (« 3 », « 03 », « T3 », « tome 3 »), et ceux qu'une intégrale dit contenir (« 1-3 », S193) ; les hors-série sont ignorés.

import { isMusicType } from './catalog.js';
import { normalize } from './search.js';
import { cleanIssue, isMagazine, issueNumber } from './issues.js';
import { MANUAL_SOURCE } from './item-edit.js';
import { volumeNumber } from './volume.js';

const MAX_TOME = 300; // au-delà : numéro douteux (année, référence), ignoré

/** Numéro de tome, ou null s'il n'est pas un simple nombre. */
export function tomeNumber(tome) {
  const text = String(tome ?? '').trim();
  if (/^(?=[IVX])X{0,3}(?:IX|IV|V?I{0,3})$/.test(text)) return Number(volumeNumber(`tome ${text}`)); // S173 : « I », « IV »
  const match = text.match(/^(?:t(?:ome)?\.?\s*)?0*(\d{1,3})$/i);
  if (!match) return null;
  const number = Number(match[1]);
  return number >= 1 && number <= MAX_TOME ? number : null;
}

/** Numéro d'un volume dans sa série : celui d'un magazine va jusqu'à 9999 (S170), un tome jusqu'à 300. */
export const numberOf = (item) => (isMagazine(item) ? issueNumber(item.meta.tome) : tomeNumber(item.meta.tome));

// S193 : une intégrale tient la place des tomes qu'elle réunit, quand la fiche les dit.
const NUMBER = '(?:t(?:omes?)?\\.?\\s*)?\\d{1,3}(?!\\d)';
const IN_TOME = new RegExp(`^(?:l )?(?:integrales?|omnibus|coffrets?|vol(?:ume)?s?\\.?)?[\\s:,(]*(${NUMBER}(?:\\s*(?:[-–—&+]|,(?=\\s)|a|et)\\s*${NUMBER})+)\\)?$`);
const IN_TITLE = new RegExp(`(?<!\\p{L})(?:tomes|integrales?|omnibus|coffrets?|volumes)[\\s:,(]*(${NUMBER}(?:\\s*(?:[-–—&]|a|et)\\s*${NUMBER})+)(?=\\s*(?:$|[,;:.)\\]–—-]))`, 'u'); // « Tome 1 - 3 hommes… » n'en est pas une
const COLLECTED = /(?<!\p{L})(?:integrales?|omnibus|coffrets?)(?!\p{L})/u;

/** « 1-3 », « 1 à 3 et 5 » → [1, 2, 3, 5] ; null si ce n'est pas une suite croissante. */
function numbersIn(list) {
  const parts = list.replace(/(?<![a-z])t(?:omes?)?\.?\s*(?=\d)/g, '').split(/\s*([-–—,&+]|a|et)\s*/);
  const found = [Number(parts[0])];
  for (let index = 1; index < parts.length; index += 2) {
    const [last, next] = [found.at(-1), Number(parts[index + 1])];
    if (next <= last || next > MAX_TOME) return null;
    if (/^[-–—a]$/.test(parts[index])) for (let n = last + 1; n < next; n += 1) found.push(n);
    found.push(next);
  }
  return found[0] >= 1 ? found : null;
}

const contents = new WeakMap(); // volume → { tomes, vague }
function contentOf(item) {
  if (contents.has(item)) return contents.get(item);
  const { titre, sousTitre, tome } = item.meta;
  const number = numberOf(item);
  let content = { tomes: number == null ? [] : [number], vague: false };
  if (!isMagazine(item) && item.meta.serie?.trim()) {
    const said = normalize(String(tome ?? '')).trim();
    const title = normalize([titre, sousTitre].filter(Boolean).join(' ; '));
    const list = said.match(IN_TOME)?.[1] ?? title.match(IN_TITLE)?.[1];
    const tomes = list && numbersIn(list);
    if (tomes) content = { tomes, vague: false };
    else if (COLLECTED.test(`${said} ; ${title}`)) content.vague = true;
  }
  contents.set(item, content);
  return content;
}
/** Numéros que ce volume occupe dans sa série : un tome, tous ceux d'une intégrale (« 1-3 » → [1, 2, 3]), ou aucun. */
export const tomesOf = (item) => contentOf(item).tomes;
/**
 * Une intégrale qui ne dit pas ses tomes (« Intégrale 1 »), à côté de tomes simples : on ne sait pas ce qui manque, et rien n'est annoncé.
 * Une série faite de seules intégrales se compte comme une autre.
 */
export const unsaid = (members) => (members.some((item) => !contentOf(item).vague && tomesOf(item).length) ? members.filter((item) => contentOf(item).vague) : []);

/** Clé d'une série (type et nom ; S193 : « Spider-Man » et « Spider Man » n'en font qu'une), ou null hors série. */
export function seriesId(item) { // gardée par volume : il est remplacé, jamais modifié (S131, 3 000 volumes : 4,3 s → 0,7 s sur l'écran Séries)
  if (!keys.has(item)) keys.set(item, item.meta.serie?.trim() ? `${item.type}\u0000${nameKey(item.meta.serie) || normalize(item.meta.serie).trim()}` : null);
  return keys.get(item);
}
const keys = new WeakMap();
const docIds = new WeakMap();

/** Nom le plus fréquent d'une série (orthographes diverses). */
function commonName(items) {
  const counts = new Map();
  for (const { meta } of items) counts.set(meta.serie.trim(), (counts.get(meta.serie.trim()) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))[0][0];
}

const nameKey = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const firstAuthor = ({ meta }) => nameKey(meta.auteurs?.[0]);

/**
 * Des tomes d'une même série dont chaque titre a servi de nom de série (S173) : « Le Chevalier de Valbrume » 3 et « Les Masques de Valbrume » 2.
 * Même auteur, et un nom propre commun dans des titres différents ; l'un au moins est un tome 2 ou plus. → [{ serie: le nom commun, volumes }].
 */
export function apartFromSeries(items) {
  const groups = new Map();
  for (const item of items) {
    const { titre, serie } = item.meta;
    if (item.type !== 'livre' || item.possession === 'wishlist' || !firstAuthor(item) || (serie?.trim() && nameKey(serie) !== nameKey(titre))) continue;
    for (const word of new Set(titre.trim().split(/[^\p{L}\p{N}-]+/u).slice(1).filter((part) => /^\p{Lu}\p{Ll}{3,}/u.test(part)))) {
      const key = `${firstAuthor(item)}|${nameKey(word)}`;
      groups.set(key, { serie: word, volumes: [...(groups.get(key)?.volumes ?? []), item] });
    }
  }
  return [...groups.values()].filter(({ volumes }) => new Set(volumes.map(({ meta }) => nameKey(meta.titre))).size > 1
    && volumes.some(({ meta }) => meta.serie?.trim() && tomeNumber(meta.tome) > 1));
}

const withoutNew = (serie) => nameKey(serie).split(' ').filter((word) => !/^nouve(?:lle?s?|aux?|l)$/.test(word)).join(' ');
/**
 * Livres d'une suite (« Le nouveau cycle de… ») dont vous avez davantage de tomes sous le nom d'origine, du même auteur :
 * [{ item, serie, volumes }].
 */
export function sequels(items) {
  const books = items.filter(({ type, possession, meta }) => type === 'livre' && possession !== 'wishlist' && meta.serie?.trim() && tomeNumber(meta.tome));
  const byName = new Map();
  for (const item of books) byName.set(`${nameKey(item.meta.serie)}|${firstAuthor(item)}`, [...(byName.get(`${nameKey(item.meta.serie)}|${firstAuthor(item)}`) ?? []), item]);
  return books.flatMap((item) => {
    const name = withoutNew(item.meta.serie);
    const volumes = name === nameKey(item.meta.serie) ? null : byName.get(`${name}|${firstAuthor(item)}`);
    return volumes && volumes.length > byName.get(`${nameKey(item.meta.serie)}|${firstAuthor(item)}`).length ? [{ item, serie: volumes[0].meta.serie.trim(), volumes }] : [];
  });
}

/** Tomes rangés à part de leur série, faute de la bonne catégorie : clé « série|auteur » → { livre: [n], dessine: [n] }. */
function acrossTypes(items) {
  const found = new Map();
  for (const item of items) {
    const n = tomeNumber(item.meta.tome);
    const kind = ['bd', 'manga', 'comics'].includes(item.type) ? 'dessine' : item.type === 'livre' && !item.meta.genre?.trim() && !item.meta.forme ? 'livre' : null;
    if (!kind || n == null || !item.meta.serie?.trim()) continue;
    for (const nom of item.meta.auteurs ?? []) {
      const key = `${nameKey(item.meta.serie)}|${nameKey(nom)}`;
      if (!found.has(key)) found.set(key, { livre: [], dessine: [] });
      found.get(key)[kind].push(n);
    }
  }
  return found;
}

/**
 * Séries où il manque des tomes entre 1 et le plus grand possédé ou souhaité :
 * [{ key, type, serie, possedes: [n], wishlist: [n], attendus: [n], manquants: [n], modele }], par nom.
 * modele : un volume de la série, pour préremplir l'ajout en wishlist.
 * declared : Map id → { total, parus } (S176) ; avec elle, les tomes parus après votre dernier manquent aussi.
 */
export function missingTomes(items, declared = new Map()) {
  const groups = new Map();
  for (const item of items) {
    const key = seriesId(item);
    if (!key || isMagazine(item)) continue; // S170 : il ne manque jamais un numéro de magazine
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const result = [];
  const apart = new Set([...apartFromSeries(items).flatMap(({ volumes }) => volumes), ...sequels(items).map(({ item }) => item)].map(seriesId).filter(Boolean)); // S173 : leur tome 1 a un autre titre
  const across = acrossTypes(items);
  for (const [key, members] of groups) {
    if (apart.has(key) || !members.some((item) => tomesOf(item).length) || unsaid(members).length) continue;
    const drawn = members[0].type !== 'livre';
    const elsewhere = members.flatMap(({ meta }) => (meta.auteurs ?? []).flatMap((nom) => across.get(`${nameKey(meta.serie)}|${nameKey(nom)}`)?.[drawn ? 'livre' : 'dessine'] ?? []));
    if (!drawn && elsewhere.length && members.every(({ meta }) => !meta.genre?.trim() && !meta.forme)) continue; // un comics rangé en livre
    const numbers = (possession) => [...new Set(members.filter((item) => item.possession === possession)
      .flatMap(tomesOf))].sort((a, b) => a - b);
    const possedes = numbers('possede');
    const wishlist = numbers('wishlist');
    const attendus = numbers('attendu'); // S57 : commandés, donc ni possédés ni manquants
    const known = new Set([...possedes, ...wishlist, ...attendus]);
    const max = Math.max(0, ...known);
    const { total } = knownTotal(declared.get(seriesDocId(members[0]))) ?? {};
    const later = (declared.get(seriesDocId(members[0]))?.parus?.tomes ?? []).map(({ n }) => n).filter((n) => n > max && (total == null || n <= total));
    const manquants = [...Array.from({ length: max }, (_, index) => index + 1), ...later].filter((n) => !known.has(n) && !elsewhere.includes(n));
    if (!manquants.length || !possedes.length) continue;
    const modele = members.find(({ possession }) => possession === 'possede');
    result.push({ key, type: modele.type, serie: commonName(members), possedes, wishlist, attendus, manquants, modele });
  }
  return result.sort((a, b) => a.serie.localeCompare(b.serie, 'fr'));
}

/**
 * État des séries auxquelles appartiennent les volumes matches (mode Vérifier, S20), d'après tous les volumes items :
 * [{ serie, type, possedes: [n], wishlist: [n], attendus: [n], manquants: [n] }], par nom. Seuls les tomes numérotés comptent.
 */
export function seriesHoldings(items, matches) {
  const keys = new Set(matches.map(seriesId).filter(Boolean));
  const result = [];
  for (const key of keys) {
    const all = items.filter((item) => seriesId(item) === key);
    const members = all.filter((item) => tomesOf(item).length);
    if (!members.length) continue;
    const numbers = (possession) => [...new Set(members.filter((item) => item.possession === possession)
      .flatMap(tomesOf))].sort((a, b) => a - b);
    const possedes = numbers('possede');
    const wishlist = numbers('wishlist');
    const attendus = numbers('attendu'); // S57 : commandés, donc ni possédés ni manquants
    const known = new Set([...possedes, ...wishlist, ...attendus]);
    const manquants = isMagazine(members[0]) || unsaid(all).length ? [] : Array.from({ length: Math.max(0, ...known) }, (_, index) => index + 1).filter((n) => !known.has(n));
    result.push({ serie: commonName(members), type: members[0].type, possedes, wishlist, attendus, manquants });
  }
  return result.sort((a, b) => a.serie.localeCompare(b.serie, 'fr'));
}

const MAX_RESERVED = 12; // au-delà, l'étagère ne serait plus que des trous : le compte est dans la fiche et l'Entretien

/**
 * Places réservées sur l'étagère (S48) : Map clé de série → [{ manquant, modele } | volume en wishlist ou attendu]. Un tome souhaité
 * garde sa place à côté des tomes possédés. Rien pour une série dont on ne possède aucun tome.
 */
export function reservedPlaces(items) {
  const places = new Map();
  for (const { key, manquants, modele } of missingTomes(items)) {
    if (manquants.length <= MAX_RESERVED) places.set(key, manquants.map((manquant) => ({ manquant, modele })));
  }
  const owned = new Set(items.filter((item) => item.possession === 'possede' && !isMagazine(item) && tomesOf(item).length).map(seriesId));
  for (const item of items) {
    const key = ['wishlist', 'attendu'].includes(item.possession) && tomesOf(item).length ? seriesId(item) : null;
    if (key && owned.has(key)) places.set(key, [...(places.get(key) ?? []), item]);
  }
  return places;
}

/** Volumes d'une série, dans leur ordre, avec les places réservées à leur rang ; un tome déjà là n'est pas doublé. */
export function withReserved(items, places) {
  if (!places?.length) return items;
  const rank = (entry) => entry.manquant ?? tomesOf(entry)[0] ?? Infinity; // hors-série à la fin
  const present = new Set(items.flatMap((item) => (tomesOf(item).length ? tomesOf(item) : [rank(item)])));
  const result = [...items];
  for (const place of places.filter((entry) => !present.has(rank(entry))).sort((a, b) => rank(a) - rank(b))) {
    const index = result.findIndex((entry) => rank(entry) > rank(place));
    result.splice(index < 0 ? result.length : index, 0, place);
  }
  return result;
}

/** « 1, 3 à 5, 8 » : suite de numéros lisible. */
export function formatNumbers(numbers) {
  const parts = [];
  for (let index = 0; index < numbers.length; index += 1) {
    let end = index;
    while (numbers[end + 1] === numbers[end] + 1) end += 1;
    if (end - index >= 2) parts.push(`${numbers[index]} à ${numbers[end]}`);
    else parts.push(...numbers.slice(index, end + 1).map(String));
    index = end;
  }
  return parts.join(', ');
}

/** Volume de wishlist pour un tome manquant, d'après un volume de la même série (sans id : addItem le donne). paru : ce que la Bédéthèque dit de ce tome (S176). */
export function wishlistTome(modele, number, date, paru = null) {
  const { meta } = modele;
  const told = Object.fromEntries(['titre', 'editeur', 'annee', 'couvertureUrl'].filter((field) => paru?.[field]).map((field) => [field, paru[field]]));
  const ids = Object.fromEntries(['isbn', 'pageUrl'].filter((field) => paru?.[field]).map((field) => [field, paru[field]]));
  return {
    type: modele.type,
    possession: 'wishlist',
    supports: modele.supports.includes('papier') ? ['papier'] : [...modele.supports],
    meta: {
      titre: meta.serie.trim(),
      serie: meta.serie.trim(),
      tome: String(number),
      ...(meta.auteurs?.length ? { auteurs: [...meta.auteurs] } : {}),
      ...(meta.editeur ? { editeur: meta.editeur } : {}),
      ...(meta.langue ? { langue: meta.langue } : {}),
      ...told,
    },
    ...(Object.keys(ids).length ? { ids } : {}),
    ...(modele.univers ? { univers: { ...modele.univers } } : {}),
    ...(!isMusicType(modele.type) ? { lecture: { statut: null } } : {}),
    sources: [{ nom: MANUAL_SOURCE, date, champs: ['titre', 'serie', 'tome', 'auteurs', 'editeur'].filter((field) => !(field in told)) },
      ...(paru ? [{ nom: 'bedetheque', date, champs: [...Object.keys(told), ...Object.keys(ids)] }] : [])],
  };
}

// ——— L'album (S106, docs/proposition-ressenti-2.md § 2.2) ———
//
// Une page par série : un emplacement par tome numéroté, une silhouette numérotée pour un tome absent. On ne connaît pas
// le nombre de tomes parus : une série n'est « complète » que si l'utilisateur dit en combien de tomes elle est finie
// (users/{uid}/series/{id} : { total, date }), et que chaque tome jusque-là est sur l'étagère. S176 : ou si la page de la série à la Bédéthèque la
// dit finie ; le même document garde alors ses tomes parus ({ parus }, publishedOf).

const MAX_SERIES_ID = 120;
const onShelf = (item) => item.possession === 'possede' || (item.possession === 'emprunte' && Boolean(item.emprunt) && !item.emprunt.rendu);
const PREFERRED = (item) => (onShelf(item) ? 0 : { attendu: 1, wishlist: 2 }[item.possession] ?? 3); // le tome qu'on montre à sa place

/** Identifiant d'une série, utilisable dans une adresse et comme document : « bd~les-tuniques-bleues » ; null hors série. */
export function seriesDocId(item) {
  if (docIds.has(item)) return docIds.get(item);
  const serie = item.meta.serie?.trim();
  const id = serie ? `${item.type}~${normalize(serie)}`.replace(/[^\p{L}\p{N}~]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, MAX_SERIES_ID) || null : null;
  docIds.set(item, id);
  return id;
}

/** Total déclaré : un entier de 1 à MAX_TOME, daté ; null pour l'effacer. Lève une erreur lisible sinon. */
export function declareTotal(total, date) {
  if (total == null || total === '') return null;
  const number = Number(total);
  if (!Number.isInteger(number) || number < 1 || number > MAX_TOME) throw new Error(`Nombre de tomes illisible : un entier de 1 à ${MAX_TOME}.`);
  return { total: number, date };
}

/**
 * S176 : les tomes parus, d'après la page de la série à la Bédéthèque : { source, url, date, finie, tomes: [{ n, titre, editeur, annee, isbn, couvertureUrl, pageUrl }] },
 * ou null. page : readSeries() ; il faut qu'un de vos volumes y soit chez son éditeur, une autre édition pouvant se découper autrement.
 */
export function publishedOf(page, date) {
  if (!page?.vous) return null;
  const tomes = new Map();
  for (const { meta, ids } of page.albums) {
    const n = tomeNumber(meta.tome);
    if (n == null || tomes.has(n)) continue; // la première impression d'un tome
    tomes.set(n, { n, titre: meta.titre, editeur: meta.editeur ?? null, annee: meta.annee ?? null, isbn: ids.isbn ?? null, couvertureUrl: meta.couvertureUrl ?? null, pageUrl: ids.pageUrl ?? null });
  }
  return tomes.size ? { source: 'bedetheque', url: page.url, date, finie: page.finie ?? null, tomes: [...tomes.values()].sort((a, b) => a.n - b.n) } : null;
}
const lastPublished = (declared) => declared?.parus?.tomes?.at(-1)?.n ?? null;
/** Le tome n tel que la liste le décrit, ou null. */
export const publishedTome = (declared, n) => declared?.parus?.tomes?.find((tome) => tome.n === n) ?? null;
/** Nombre de tomes d'une série finie : { total, selon: 'vous' | 'bedetheque' }, ou null. Votre réponse passe toujours avant. */
export function knownTotal(declared) {
  if (Number.isInteger(declared?.total)) return { total: declared.total, selon: 'vous' };
  return declared?.parus?.finie && lastPublished(declared) ? { total: lastPublished(declared), selon: declared.parus.source } : null;
}

/**
 * L'album d'une série, d'après tous les volumes : { id, nom, type, slots: [{ n, item | null }], horsNumero: [item],
 * total | null, manquants: [n], surEtagere: n, complete, depasse }, ou null si la série n'a aucun volume.
 * manquants : emplacements sans aucun volume (ni possédé, ni attendu, ni souhaité). depasse : un tome au-delà du total dit.
 * S193 : une intégrale « 1-3 » tient trois emplacements. incertain : une intégrale ne dit pas ses tomes ; les emplacements vides ne sont pas montrés.
 * selon : qui dit le total (S176). parus : dernier tome paru d'une série que l'on ne sait pas finie, ou null.
 */
export function seriesAlbum(items, id, declared = null) {
  const members = items.filter((item) => seriesDocId(item) === id);
  if (!members.length) return null;
  const byNumber = new Map();
  const vagues = unsaid(members);
  for (const item of members) {
    if (vagues.includes(item)) continue;
    for (const n of tomesOf(item)) {
      const there = byNumber.get(n);
      if (!there || PREFERRED(item) < PREFERRED(there)) byNumber.set(n, item);
    }
  }
  const known = [...byNumber.keys()];
  if (isMagazine(members[0])) return magazineAlbum(id, members, byNumber);
  const highest = known.length ? Math.max(...known) : 0;
  const { total = null, selon = null } = knownTotal(declared) ?? {};
  const parus = total == null ? lastPublished(declared) : null;
  const incertain = vagues.length > 0;
  const slots = Array.from({ length: Math.max(highest, total ?? parus ?? 0) }, (_, index) => ({ n: index + 1, item: byNumber.get(index + 1) ?? null })).filter(({ item }) => item || !incertain);
  const horsNumero = members.filter((item) => !tomesOf(item).length || vagues.includes(item))
    .sort((a, b) => String(a.meta.titre ?? '').localeCompare(String(b.meta.titre ?? ''), 'fr', { numeric: true }));
  const depasse = total != null && highest > total;
  return {
    id, nom: commonName(members), type: members[0].type, slots, horsNumero, total, selon, parus, incertain,
    manquants: slots.filter(({ item }) => !item).map(({ n }) => n),
    surEtagere: slots.filter(({ item }) => item && onShelf(item)).length,
    complete: total != null && !depasse && !incertain && slots.every(({ item }) => item && onShelf(item)),
    depasse,
  };
}

/**
 * L'album d'un magazine (S170) : ses numéros, sans silhouette ni total. Seuls y figurent ceux que l'on a, que l'on attend ou que l'on souhaite.
 * Deux exemplaires d'un numéro n'y prennent qu'une place, comme deux éditions d'un tome.
 */
function magazineAlbum(id, members, byNumber) {
  const slots = [...byNumber].sort(([a], [b]) => a - b).map(([n, item]) => ({ n, item }));
  const horsNumero = members.filter((item) => numberOf(item) == null)
    .sort((a, b) => cleanIssue(a.meta.tome).localeCompare(cleanIssue(b.meta.tome), 'fr', { numeric: true }));
  return {
    id, nom: commonName(members), type: members[0].type, slots, horsNumero, total: null, selon: null, parus: null, manquants: [], incertain: false,
    surEtagere: slots.filter(({ item }) => onShelf(item)).length, complete: false, depasse: false,
  };
}

/** Ce qu'on montre d'un album : une intégrale n'y paraît qu'une fois, sous tous ses numéros (« 1 à 3 »). → [{ n, item, numeros: [n] }]. */
export function shownSlots(slots) {
  const seen = new Set();
  return slots.filter(({ item }) => !item || (!seen.has(item) && seen.add(item))).map(({ n, item }) => ({ n, item, numeros: item && !isMagazine(item) ? tomesOf(item) : [n] }));
}

/** Les séries de la bibliothèque, par nom : [{ id, nom, type, volumes, album }] ; declared : Map id → total déclaré. */
export function seriesList(items, declared = new Map()) {
  const groups = new Map();
  for (const item of items) {
    const id = seriesDocId(item);
    if (id && !groups.has(id)) groups.set(id, []);
    if (id) groups.get(id).push(item);
  }
  return [...groups].map(([id, members]) => {
    const album = seriesAlbum(members, id, declared.get(id));
    return { id, nom: album.nom, type: album.type, volumes: members.length, album };
  }).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
}

/** « 7 tomes · il manque le 4 », « 9 sur 9 · complète » : la ligne de l'album, des nombres seulement. */
export function albumLine({ type, slots, horsNumero, manquants, surEtagere, total, parus, complete, depasse, incertain }) {
  if (type === 'magazine') {
    const count = surEtagere + horsNumero.filter(onShelf).length;
    return `${count} numéro${count > 1 ? 's' : ''}`;
  }
  if (incertain) return `${surEtagere} tome${surEtagere > 1 ? 's' : ''} · une intégrale ne dit pas ses tomes`;
  const head = total != null && !depasse ? `${surEtagere} sur ${total}` : parus && parus === slots.length ? `${surEtagere} sur ${parus} parus` : `${surEtagere} tome${surEtagere > 1 ? 's' : ''}`;
  if (complete) return `${head} · complète`;
  if (!slots.length) return 'Aucun tome numéroté';
  return manquants.length ? `${head} · il manque ${manquants.length > 1 ? 'les' : 'le'} ${formatNumbers(manquants)}` : head;
}
