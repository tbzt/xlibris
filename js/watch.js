// La veille (S180) : ce qui vient de paraître d'un auteur ou d'une série de vos étagères, d'après le catalogue de la BnF. Fonctions pures.
//
// On suit les auteurs plutôt que les séries : un inédit sans numéro ou un nouveau cycle ne s'appelle pas « tome suivant ». Les séries dessinées sont
// suivies aussi, leurs auteurs changeant d'un tome à l'autre. Une notice récente n'est une nouveauté que si le même titre n'existait pas avant : c'est
// la seconde question posée au catalogue. Gardé par bibliothèque (users/{uid}/settings/veille) : { suivis: { [clé]: { le, fin?, fait? } },
// annonces: { [id]: … , reponse? }, muets: { [clé]: true } }.

import { addDays } from './borrow.js';
import { fieldState } from './evidence.js';
import { looseKey } from './beyond.js';
import { personKey } from './names.js';
import { nameKey } from './ranges.js';
import { contributionsOf } from './roles.js';
import { knownTotal, seriesDocId, tomeNumber } from './series.js';

const DRAWN = ['bd', 'manga', 'comics'];
export const WATCHED = ['livre', ...DRAWN];
const EVERY = 30; // jours entre deux questions sur le même nom
export const ENDED_SINCE = 3; // années : la traduction d'une série finie paraît encore quelque temps
const POCKET_CM = 19;
const ALBUM_CM = 25; // une notice récente ne dit pas si c'est une bande dessinée
const POCKET_NAMES = /\b(folio|pocket|j ai lu|livre de poche|points|babel|10 18|poche)\b/;
const NOT_NEW = /\b(coffrets?|integrales?|gros caracteres|recueil factice)\b|\b(?:volumes?|tomes?) \w+ (?:et|a) \w+\b/;
export const ANSWERS = { souhait: 'en wishlist', deja: 'déjà chez vous', non: 'écarté' };

const drawn = (type) => DRAWN.includes(type);
const bare = (text) => nameKey(text);
const mine = ({ possession }) => possession === 'possede' || possession === 'emprunte';
const docKey = (text) => looseKey(text).replace(/ /g, '-').slice(0, 100);
const firstAuthor = (item) => {
  const nom = String(item.meta?.auteurs?.[0] ?? '').trim();
  return nom && fieldState(item, 'auteurs') !== 'deduit' && personKey(nom).includes(' ') ? nom : null; // un nom d'un seul mot rendrait des homonymes
};
const signs = (item, key) => (item.meta?.auteurs ?? []).some((nom) => personKey(nom) === key);

/** Qui suivre : [{ cle, sorte: 'auteur' | 'serie', nom, type, volumes }], les mieux représentés d'abord. */
export function subjects(items, declared = new Map()) {
  const found = new Map();
  const drawings = new Map(); // un auteur de livres et de comics : le plus fréquent des deux
  const count = (cle, entry) => {
    drawings.set(cle, (drawings.get(cle) ?? 0) + (drawn(entry.type) ? 1 : -1));
    const before = found.get(cle);
    found.set(cle, { cle, ...entry, ...(before && drawn(before.type) === drawings.get(cle) > 0 ? { type: before.type } : {}), volumes: (before?.volumes ?? 0) + 1 });
  };
  for (const item of items) {
    if (!mine(item) || !WATCHED.includes(item.type)) continue;
    const nom = firstAuthor(item);
    if (nom) count(`auteur~${docKey(personKey(nom))}`, { sorte: 'auteur', nom, type: item.type });
    const serie = drawn(item.type) && tomeNumber(item.meta.tome) != null ? seriesDocId(item) : null;
    if (serie && !knownTotal(declared.get(serie))) count(`serie~${serie}`, { sorte: 'serie', nom: item.meta.serie.trim(), type: item.type, serie });
  }
  return [...found.values()].sort((a, b) => b.volumes - a.volumes || a.nom.localeCompare(b.nom, 'fr'));
}

export const isMuted = (watch, cle) => Boolean(watch?.muets?.[cle]);
export const hasEnded = (watch, cle, year) => { const fin = watch?.suivis?.[cle]?.fin; return Boolean(fin) && fin <= year - ENDED_SINCE; };
/** Ceux qu'il est temps de demander : jamais vus d'abord, puis les plus anciens. */
export function due(list, watch, today) {
  const limit = addDays(today, -EVERY);
  const last = ({ cle }) => watch?.suivis?.[cle]?.le ?? '';
  return list.filter((sujet) => !isMuted(watch, sujet.cle) && !hasEnded(watch, sujet.cle, Number(today.slice(0, 4))) && last(sujet) <= limit)
    .sort((a, b) => last(a).localeCompare(last(b)));
}

/** Format de poche ? La hauteur le dit ; à défaut, la collection ou l'éditeur. null : rien ne le dit. */
export function isPocket({ hauteur, collection, editeur }) {
  if (hauteur) return hauteur <= POCKET_CM;
  return POCKET_NAMES.test(looseKey(`${collection ?? ''} ${editeur ?? ''}`)) || (collection || editeur ? false : null);
}
/** Vos livres de cet auteur sont-ils surtout des poches ? */
function likesPocket(items) {
  const known = items.filter((item) => item.type === 'livre' && mine(item)).map(({ meta }) => isPocket(meta)).filter((value) => value !== null);
  return known.length > 0 && known.filter(Boolean).length * 2 > known.length;
}

const titlesOf = ({ meta }) => [meta.titre, meta.sousTitre, meta.titreOriginal].filter(Boolean).map(bare).filter(Boolean);
const phrase = (text, part) => ` ${text} `.includes(` ${part} `);
/** Vos volumes dont parle peut-être une notice : du même auteur, ou de la même série. */
const relatedTo = (sujet, items) => items.filter((item) => (sujet.sorte === 'serie' ? seriesDocId(item) === sujet.serie
  : signs(item, personKey(sujet.nom)))).filter(({ type }) => WATCHED.includes(type));

/** Le volume que vous avez déjà, ou null : même code, même tome d'une même série, ou même titre. */
function known(meta, type, isbn, items) {
  const n = tomeNumber(meta.tome);
  const title = bare(meta.titre);
  const serie = bare(meta.serie);
  return items.find((item) => {
    if (isbn && item.ids?.isbn === isbn) return true;
    if (serie && n != null && bare(item.meta.serie) === serie && tomeNumber(item.meta.tome) === n && (!type || drawn(type) === drawn(item.type))) return true;
    if (title === serie) return false; // « Saga », tome 12 : le numéro seul compte
    return titlesOf(item).some((own) => own !== bare(item.meta.serie) && (own === title || (own.includes(' ') && phrase(title, own)) || (title.includes(' ') && phrase(own, title))));
  }) ?? null;
}

/**
 * Notices récentes d'un nom → œuvres à examiner : [{ id, titre, serie, tome, genre: 'tome' | 'livre', editions: [notice], poche: volume en wishlist ? }],
 * sans ce que vous avez déjà. records : fiches lues par js/sources/bnf.js.
 */
export function newWorks(records, sujet, items) {
  const related = relatedTo(sujet, items);
  const person = sujet.sorte === 'auteur' ? personKey(sujet.nom) : null;
  const numbers = new Set(related.flatMap((item) => contributionsOf(item).filter(({ nom }) => personKey(nom) === person).map(({ autorite }) => autorite?.bnf)).filter(Boolean));
  const languages = new Set(['fr', ...related.map(({ meta }) => meta.langue)].filter(Boolean));
  const works = new Map();
  for (const record of records) {
    const { meta, ids, type } = record;
    if (!meta?.titre || (type && !WATCHED.includes(type)) || (meta.langue && !languages.has(meta.langue))) continue;
    if (person) {
      if (!(meta.auteurs ?? []).some((nom) => personKey(nom) === person)) continue;
      const theirs = (meta.contributions ?? []).filter(({ nom }) => personKey(nom) === person).map(({ autorite }) => autorite?.bnf).filter(Boolean);
      if (numbers.size && theirs.length && !theirs.some((number) => numbers.has(number))) continue; // un homonyme
    } else if (bare(meta.serie) !== bare(sujet.nom)) continue;
    const title = bare(meta.titre);
    const n = tomeNumber(meta.tome);
    if (NOT_NEW.test(looseKey([meta.titre, meta.sousTitre, meta.tome && n == null ? `tome ${meta.tome}` : ''].join(' ')))) continue;
    const family = meta.serie ? related.filter((item) => bare(item.meta.serie) === bare(meta.serie) && (!type || drawn(type) === drawn(item.type))) : [];
    const highest = Math.max(0, ...family.filter(({ possession }) => possession !== 'wishlist').map((item) => tomeNumber(item.meta.tome) ?? 0));
    if (n == null && related.some((item) => bare(item.meta.serie) === title.replace(/ witcher$/, ''))) continue; // le nom de la série seul n'annonce rien
    if (n != null && highest && n < highest) continue; // un tome d'avant votre dernier : l'écran « Séries » s'en charge
    const own = known(meta, type, ids?.isbn, related);
    if (own && own.possession !== 'wishlist') continue;
    const key = title === bare(meta.serie) ? `${docKey(title)}-${n ?? ''}` : docKey(title);
    const work = works.get(key) ?? { id: `${docKey(person ?? sujet.serie)}~${key}`, titre: meta.titre, serie: meta.serie ?? null, tome: n, genre: n != null && highest ? 'tome' : 'livre', editions: [], souhaite: Boolean(own) };
    work.editions.push(record);
    if (n != null && highest && work.genre !== 'tome') Object.assign(work, { genre: 'tome', serie: meta.serie, tome: n });
    works.set(key, work);
  }
  return [...works.values()];
}

/**
 * Tri final : earlier, les notices plus anciennes des mêmes titres (avant since). Une réédition s'efface, sauf la première en poche quand vous
 * achetez cet auteur en poche, ou quand le livre est dans votre wishlist. → annonces à garder, par identifiant.
 */
export function announcements(works, earlier, sujet, items, { since, date }) {
  const pocket = likesPocket(relatedTo(sujet, items));
  const same = (work) => earlier.filter(({ meta }) => meta?.titre && meta.annee && meta.annee < since && bare(meta.titre) === bare(work.titre)
    && (bare(work.titre) !== bare(work.serie) || tomeNumber(meta.tome) === work.tome));
  const result = {};
  for (const work of works) {
    const before = same(work);
    const pockets = work.editions.filter(({ type, meta }) => !drawn(type) && isPocket(meta));
    const paperback = pockets.length > 0 && !before.some(({ meta }) => isPocket(meta));
    let genre = work.genre;
    if (work.souhaite || before.length) {
      if (!paperback || !(pocket || work.souhaite)) continue;
      genre = 'poche';
    }
    const list = genre === 'poche' || (pocket && pockets.length) ? pockets : work.editions;
    const { meta, ids, type } = list.find((one) => one.ids?.isbn) ?? list[0]; // une notice sans code est souvent provisoire
    const id = genre === 'poche' ? `${work.id}~poche` : work.id;
    result[id] = {
      genre, sujet: sujet.cle, nom: sujet.nom, le: date, type: type ?? (drawn(sujet.type) && (sujet.sorte === 'serie' || meta.hauteur >= ALBUM_CM) ? sujet.type : 'livre'),
      titre: meta.titre, auteurs: (meta.auteurs ?? []).slice(0, 4).map((nom) => (personKey(nom) === personKey(sujet.nom) ? sujet.nom : nom)), // écrit comme sur vos fiches
      ...Object.fromEntries(Object.entries({ sousTitre: meta.sousTitre, serie: meta.serie, tome: meta.tome, editeur: meta.editeur, collection: meta.collection, annee: meta.annee, hauteur: meta.hauteur, langue: meta.langue, pages: meta.pages, isbn: ids?.isbn, ark: ids?.bnfArk }).filter(([, value]) => value)),
      ...(pocket && genre !== 'poche' && !pockets.length && !drawn(type) && meta.hauteur ? { grand: true } : {}), // les vôtres sont en poche
    };
  }
  return result;
}

const plainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
/** Fusion profonde, comme l'écrit Firestore (merge) : seules les clés du changement bougent. */
export function mergeWatch(watch, patch) {
  const next = { ...watch };
  for (const [key, value] of Object.entries(patch)) next[key] = plainObject(value) && plainObject(next[key]) ? mergeWatch(next[key], value) : value;
  return next;
}
/** Veille lue dans une sauvegarde : seules les formes connues restent. */
export function cleanWatch(value) {
  const kept = (part, test) => Object.fromEntries(Object.entries(plainObject(value?.[part]) ? value[part] : {}).filter(([, entry]) => test(entry)));
  return {
    suivis: kept('suivis', (entry) => plainObject(entry) && /^\d{4}-\d\d-\d\d$/.test(entry.le ?? '')),
    annonces: kept('annonces', (entry) => plainObject(entry) && typeof entry.titre === 'string' && Array.isArray(entry.auteurs) && entry.auteurs.every((nom) => typeof nom === 'string') && typeof entry.sujet === 'string' && typeof entry.le === 'string' && WATCHED.includes(entry.type)),
    muets: kept('muets', (entry) => typeof entry === 'boolean'),
  };
}
/** Le changement après une question : le jour, et les seules annonces encore inconnues ; votre réponse à une ancienne reste. */
export function checked(watch, sujet, found, date) {
  const fresh = Object.fromEntries(Object.entries(found).filter(([id]) => !watch?.annonces?.[id]));
  return { suivis: { [sujet.cle]: { le: date } }, ...(Object.keys(fresh).length ? { annonces: fresh } : {}) };
}

/** Ce qui se montre : sans réponse, d'un nom suivi, et toujours absent de vos étagères. Les plus récentes d'abord. */
export function pending(watch, items) {
  const seen = new Set();
  return Object.entries(watch?.annonces ?? {}).filter(([, one]) => one?.titre && !one.reponse && !isMuted(watch, one.sujet))
    .map(([id, one]) => ({ id, ...one }))
    .filter((one) => {
      const own = known(one, one.type, one.isbn, items.filter((item) => (one.serie && bare(item.meta.serie) === bare(one.serie)) || one.auteurs.some((nom) => signs(item, personKey(nom)))));
      return !own || (one.genre === 'poche' && own.possession === 'wishlist');
    })
    .sort((a, b) => b.le.localeCompare(a.le) || (b.annee ?? 0) - (a.annee ?? 0) || a.titre.localeCompare(b.titre, 'fr'))
    .filter(({ isbn, titre, tome }) => { const key = isbn ?? `${bare(titre)}~${tome ?? ''}`; return !seen.has(key) && seen.add(key); }); // deux auteurs d'un même livre
}

/** Volume de wishlist d'après une annonce ; la provenance nomme la BnF. */
export function wishFromNews(one, date, couvertureUrl = null) {
  const meta = { titre: one.titre, auteurs: [...one.auteurs], ...Object.fromEntries(['sousTitre', 'serie', 'tome', 'editeur', 'collection', 'annee', 'hauteur', 'langue', 'pages'].filter((field) => one[field]).map((field) => [field, one[field]])), ...(couvertureUrl ? { couvertureUrl } : {}) };
  if (!meta.auteurs.length) delete meta.auteurs;
  return {
    type: one.type, possession: 'wishlist', supports: ['papier'], meta, ids: { ...(one.isbn ? { isbn: one.isbn } : {}), ...(one.ark ? { bnfArk: one.ark } : {}) },
    lecture: { statut: null }, sources: [{ nom: 'bnf', date, champs: Object.keys(meta) }],
  };
}
