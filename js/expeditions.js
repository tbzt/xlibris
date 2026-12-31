// Les expéditions (S108, docs/proposition-ressenti-2.md § 2.4) : trois propositions tirées du catalogue, gardées d'un
// appareil à l'autre ; montrées dans la liste unique de « Et maintenant ? » (S169, js/now.js), sous leur activité. Fonctions pures.
//
// Chacune se vérifie sur une fiche : un genre où rien n'est lu, un tome qui manque à l'album, un livre de la pile, une série
// entamée. Sans date limite, sans rappel ; « Une autre » en change une seule. L'accomplissement se lit sur les fiches (un statut,
// un tome posé) : aucun geste propre aux expéditions, aucune prime — les trophées avancent parce que la lecture ou le tome
// comptent déjà. Un champ absent ou déduit n'ouvre pas d'expédition ; une date d'attente vient d'une vraie date d'achat.

import { activityOfType } from './catalog.js';
import { isOnShelf } from './finds.js';
import { currentLoan } from './item-edit.js';
import { timesRead } from './reading.js';
import { isMagazine } from './issues.js';
import { seriesAlbum, seriesDocId, tomeNumber } from './series.js';
import { key, shown } from './trophies.js';

export const KINDS = { genre: 'Ouvrir un genre', tome: 'Le tome qui manque', reveil: 'Réveiller un livre', serie: 'Finir une série' };
/** Ce qui fait avancer chaque sorte : la collection (chez soi) ou ses lectures (partout), comme les trophées (S107). */
const SORT_OF = { genre: 'personnel', tome: 'collection', reveil: 'personnel', serie: 'personnel' };
export const COUNT = 3;
const MAX_SET_ASIDE = 30;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STARTED = ['lu', 'en_cours'];

const isReading = ({ type }) => activityOfType(type) === 'lecture';
/** Sous la main : sur l'étagère et pas prêté. */
const available = (item) => isOnShelf(item) && !currentLoan(item);
const done = (item) => timesRead(item) > 0 || STARTED.includes(item.lecture?.statut);
const genreKey = (item) => { const genre = shown(item, 'genre'); return genre ? key(genre) : null; };
const byTitle = (a, b) => String(a.meta.titre ?? '').localeCompare(String(b.meta.titre ?? ''), 'fr', { numeric: true });
const idOf = ({ kind, cle }) => `${kind}:${cle}`;

/** Tomes numérotés d'une série, sur l'étagère. */
const shelfTomes = (items, id) => items.filter((item) => seriesDocId(item) === id && isOnShelf(item) && tomeNumber(item.meta.tome) != null)
  .sort((a, b) => tomeNumber(a.meta.tome) - tomeNumber(b.meta.tome));

/** Volumes d'un genre qu'on peut ouvrir : de lecture, sous la main, rien de commencé. */
const openable = (items, genre) => items.filter((item) => isReading(item) && available(item) && !done(item) && item.lecture?.statut !== 'abandonne' && genreKey(item) === genre);

function genreCandidates(items, random) {
  const read = new Set(items.filter((item) => isReading(item) && timesRead(item) > 0).map(genreKey).filter(Boolean));
  const genres = [...new Set(items.filter(isReading).map(genreKey).filter(Boolean))].filter((genre) => !read.has(genre));
  return genres.flatMap((genre) => {
    const volumes = openable(items, genre);
    if (!volumes.length) return [];
    const books = volumes.filter((item) => !isMagazine(item)); // S170 : un genre se découvre dans un livre, à défaut dans un magazine
    const paged = (books.length ? books : volumes).filter((item) => Number(shown(item, 'pages')) > 0).sort((a, b) => Number(a.meta.pages) - Number(b.meta.pages));
    const pick = paged[0] ?? (books.length ? books : volumes)[Math.floor(random() * (books.length || volumes.length))];
    return [{ kind: 'genre', cle: genre, item: pick.id, ...(paged[0] ? {} : { hasard: true }) }];
  });
}

function tomeCandidates(items, totals) {
  const ids = [...new Set(items.filter((item) => isOnShelf(item) && !isMagazine(item)).map(seriesDocId).filter(Boolean))];
  return ids.flatMap((id) => {
    const album = seriesAlbum(items, id, totals.get(id));
    // un tome attendu est déjà en route ; souhaité, il reste à trouver
    const gap = album?.slots.find(({ item }) => !item || !(isOnShelf(item) || item.possession === 'attendu'));
    return gap && album.slots.length > 1 ? [{ kind: 'tome', cle: id, n: gap.n }] : [];
  });
}

/** La pile : les volumes avec une vraie date d'achat d'abord, du plus ancien ; les autres ensuite. */
function wakeCandidates(items) {
  const pile = items.filter((item) => isReading(item) && available(item) && item.lecture?.statut === 'pile');
  const dated = pile.filter((item) => DAY.test(item.manuel?.dateAchat ?? '')).sort((a, b) => a.manuel.dateAchat.localeCompare(b.manuel.dateAchat));
  return [...dated, ...pile.filter((item) => !dated.includes(item)).sort(byTitle)].sort((a, b) => isMagazine(a) - isMagazine(b)).map((item) => ({ kind: 'reveil', cle: item.id }));
}

function seriesCandidates(items) {
  const ids = [...new Set(items.filter((item) => isReading(item) && !isMagazine(item) && isOnShelf(item)).map(seriesDocId).filter(Boolean))];
  return ids.flatMap((id) => {
    const tomes = shelfTomes(items, id);
    return tomes.length > 1 && tomes.some(done) && tomes.some((item) => !done(item) && !currentLoan(item)) ? [{ kind: 'serie', cle: id }] : [];
  });
}

/** Expéditions possibles, par sorte : { genre: [...], tome: [...], reveil: [...], serie: [...] }. kinds : sortes permises ici. */
export function candidates(items, { totals = new Map(), kinds = ['collection', 'personnel'], random = Math.random } = {}) {
  const allowed = (kind) => kinds.includes(SORT_OF[kind]);
  return {
    genre: allowed('genre') ? genreCandidates(items, random) : [],
    tome: allowed('tome') ? tomeCandidates(items, totals) : [],
    reveil: allowed('reveil') ? wakeCandidates(items) : [],
    serie: allowed('serie') ? seriesCandidates(items) : [],
  };
}

/**
 * Où en est une expédition : 'accomplie', 'ouverte', ou null si elle n'a plus de sens (volume retiré, prêté, sorte non permise
 * ici) — elle se retire alors sans rien dire.
 */
export function stateOf(expedition, items, { totals = new Map(), kinds = ['collection', 'personnel'] } = {}) {
  if (!KINDS[expedition?.kind] || !kinds.includes(SORT_OF[expedition.kind])) return null;
  const byId = (id) => items.find((item) => item.id === id) ?? null;
  switch (expedition.kind) {
    case 'genre': {
      if (items.some((item) => isReading(item) && timesRead(item) > 0 && genreKey(item) === expedition.cle)) return 'accomplie';
      const item = byId(expedition.item);
      return item && openable([item], expedition.cle).length ? 'ouverte' : null;
    }
    case 'tome': {
      const album = seriesAlbum(items, expedition.cle, totals.get(expedition.cle));
      const slot = album?.slots.find(({ n }) => n === expedition.n);
      if (!slot) return null;
      return slot.item && isOnShelf(slot.item) ? 'accomplie' : 'ouverte';
    }
    case 'reveil': {
      const item = byId(expedition.cle);
      if (!item) return null;
      if (STARTED.includes(item.lecture?.statut)) return 'accomplie';
      return item.lecture?.statut === 'pile' && available(item) ? 'ouverte' : null;
    }
    case 'serie': {
      const tomes = shelfTomes(items, expedition.cle);
      if (tomes.length < 2 || !tomes.some(done)) return null;
      return tomes.every((item) => timesRead(item) > 0) ? 'accomplie' : 'ouverte';
    }
    default: return null;
  }
}

/** Une proposition de plus, d'une sorte absente de la liste si possible ; null s'il n'y a plus rien. */
function pickOne(pools, taken, setAside, random) {
  const fresh = (kind) => pools[kind].filter((candidate) => !taken.has(idOf(candidate)) && !setAside.has(idOf(candidate)));
  const kinds = Object.keys(KINDS).filter((kind) => fresh(kind).length);
  if (!kinds.length) return null;
  const present = new Set([...taken].map((id) => id.split(':')[0]));
  const missing = kinds.filter((kind) => !present.has(kind));
  const choices = missing.length ? missing : kinds;
  const kind = missing.includes('tome') ? 'tome' : choices[Math.floor(random() * choices.length)]; // S169 : « Compléter » ne dépend pas du hasard
  const pool = fresh(kind);
  // la pile et ses dates : le plus ancien d'abord ; les autres sortes, au hasard
  const candidate = kind === 'reveil' ? pool[0] : pool[Math.floor(random() * pool.length)];
  taken.add(idOf(candidate));
  return candidate;
}

/**
 * La liste d'une bibliothèque mise à jour : les expéditions qui ont encore un sens gardent leur place, les vides se remplissent,
 * jusqu'à trois. entry : { liste, ecartees } (cleanEntry) ou null. → { entry, changed }.
 */
export function settle(entry, items, { totals = new Map(), kinds, random = Math.random, today = '' } = {}) {
  const current = cleanEntry(entry);
  const kept = current.liste.filter((expedition) => stateOf(expedition, items, { totals, kinds }));
  const taken = new Set(kept.map(idOf));
  const setAside = new Set(current.ecartees);
  let pools = null;
  const liste = [...kept];
  while (liste.length < COUNT) {
    pools ??= candidates(items, { totals, kinds, random });
    const next = pickOne(pools, taken, setAside, random) ?? pickOne(pools, taken, new Set(), random); // les écartées reviennent en dernier
    if (!next) break;
    liste.push({ ...next, depuis: today });
  }
  const changed = liste.length !== current.liste.length || liste.some((expedition, index) => idOf(expedition) !== idOf(current.liste[index]));
  return { entry: { liste, ecartees: current.ecartees }, changed };
}

/** « Une autre » : l'expédition n° index s'écarte (elle ne reviendra pas de sitôt) et une autre prend sa place, si possible. */
export function replace(entry, index, items, { totals = new Map(), kinds, random = Math.random, today = '' } = {}) {
  const current = cleanEntry(entry);
  const gone = current.liste[index];
  if (!gone) return current;
  const ecartees = [idOf(gone), ...current.ecartees.filter((id) => id !== idOf(gone))].slice(0, MAX_SET_ASIDE);
  const others = current.liste.filter((_, at) => at !== index);
  const taken = new Set(others.map(idOf));
  taken.add(idOf(gone));
  const pools = candidates(items, { totals, kinds, random });
  // les écartées reviennent quand il n'y a plus rien d'autre ; jamais celle qu'on vient d'écarter
  const next = pickOne(pools, taken, new Set(ecartees), random) ?? pickOne(pools, taken, new Set(), random);
  if (!next) return current; // rien d'autre : la carte reste (« Une autre » n'est alors pas proposé, voir alternatives)
  const liste = [...others];
  liste.splice(index, 0, { ...next, depuis: today });
  return { liste, ecartees };
}

/** Combien d'autres expéditions pourraient prendre une place : 0, et « Une autre » n'a pas lieu d'être. */
export function alternatives(entry, items, { totals = new Map(), kinds, random = Math.random } = {}) {
  const taken = new Set(cleanEntry(entry).liste.map(idOf));
  return Object.values(candidates(items, { totals, kinds, random })).flat().filter((candidate) => !taken.has(idOf(candidate))).length;
}

/** Une liste lue (Firestore, sauvegarde) : seules les formes connues restent. */
export function cleanEntry(raw) {
  const liste = (Array.isArray(raw?.liste) ? raw.liste : []).filter((expedition) => KINDS[expedition?.kind] && typeof expedition.cle === 'string' && expedition.cle)
    .slice(0, COUNT).map(({ kind, cle, item, n, hasard, depuis }) => ({
      kind, cle,
      ...(kind === 'genre' && typeof item === 'string' ? { item } : {}),
      ...(kind === 'genre' && hasard === true ? { hasard: true } : {}),
      ...(kind === 'tome' && Number.isInteger(n) && n > 0 ? { n } : {}),
      depuis: DAY.test(depuis ?? '') ? depuis : '',
    })).filter(({ kind, item, n }) => (kind !== 'genre' || item) && (kind !== 'tome' || n));
  const ecartees = (Array.isArray(raw?.ecartees) ? raw.ecartees : []).filter((id) => typeof id === 'string' && id.length < 300).slice(0, MAX_SET_ASIDE);
  return { liste, ecartees };
}

const monthOf = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const quoted = (item) => `« ${item.meta.titre} »`;

/**
 * Ce que dit une carte : { titre, phrase, cible: { item } | { serie }, salleType }. Des faits des fiches seulement.
 */
export function describe(expedition, items, { totals = new Map(), state = 'ouverte' } = {}) {
  const titre = KINDS[expedition.kind];
  const byId = (id) => items.find((item) => item.id === id) ?? null;
  switch (expedition.kind) {
    case 'genre': {
      const item = byId(expedition.item);
      const label = String((item && shown(item, 'genre')) ?? items.map((volume) => shown(volume, 'genre')).find((genre) => genre && key(genre) === expedition.cle) ?? expedition.cle);
      if (state === 'accomplie') return { titre, phrase: `C'est fait : une première lecture en ${label}.`, cible: { item: item?.id }, type: item?.type };
      const count = openable(items, expedition.cle).length;
      const head = count > 1 ? `${count} volumes en ${label} vous attendent, aucun n'est lu.` : `Un volume en ${label} vous attend, aucun n'est lu.`;
      const tail = count > 1 ? (expedition.hasard ? ` Tiré au hasard : ${quoted(item)}.` : ` Le plus court : ${quoted(item)}, ${item.meta.pages} pages.`) : ` ${quoted(item)}.`;
      return { titre, phrase: head + tail, cible: { item: item.id }, type: item.type };
    }
    case 'tome': {
      const album = seriesAlbum(items, expedition.cle, totals.get(expedition.cle));
      if (state === 'accomplie') return { titre, phrase: `C'est fait : ${album.nom}, tome ${expedition.n}, à sa place dans l'album.`, cible: { serie: album.id }, type: album.type };
      const slot = album.slots.find(({ n }) => n === expedition.n);
      const wished = slot?.item?.possession === 'wishlist' ? ' Il est dans votre wishlist.' : '';
      return { titre, phrase: `${album.nom} : il manque le tome ${expedition.n}.${wished}`, cible: { serie: album.id }, type: album.type };
    }
    case 'reveil': {
      const item = byId(expedition.cle);
      if (state === 'accomplie') return { titre, phrase: `C'est fait : ${quoted(item)} est ${item.lecture.statut === 'lu' ? 'lu' : 'en cours'}.`, cible: { item: item.id }, type: item.type };
      const bought = item.manuel?.dateAchat;
      const phrase = DAY.test(bought ?? '') ? `${quoted(item)} attend depuis ${monthOf(bought)}, date d'achat ; aucune lecture notée.` : `${quoted(item)} est dans votre pile ; aucune lecture notée.`;
      return { titre, phrase, cible: { item: item.id }, type: item.type };
    }
    case 'serie': {
      const tomes = shelfTomes(items, expedition.cle);
      const album = seriesAlbum(items, expedition.cle, totals.get(expedition.cle));
      if (state === 'accomplie') return { titre, phrase: `C'est fait : les ${tomes.length} tomes de ${album.nom} chez vous sont lus.`, cible: { serie: album.id }, type: album.type };
      const read = tomes.filter((item) => timesRead(item) > 0).length;
      const next = tomes.find((item) => !done(item) && !currentLoan(item)) ?? tomes.find((item) => timesRead(item) === 0);
      return { titre, phrase: `${album.nom} : ${read} ${read > 1 ? 'tomes lus' : 'tome lu'} sur ${tomes.length} chez vous. Le suivant : tome ${tomeNumber(next.meta.tome)}.`, cible: { item: next.id }, type: next.type };
    }
    default: return null;
  }
}
