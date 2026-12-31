// Toute une série depuis la Bédéthèque (S175), par le relais : l'index de sa lettre, puis sa page, une demande à la fois. Lancé par vous.
// Les champs vides attendent dans « À valider » ; rien de rempli n'est remplacé.

import { markSearched } from '../completion.js';
import { readInto } from '../pages.js';
import { normalize } from '../search.js';
import { albumFor, albumsOf, indexEntries, indexUrl, seriesNamed, seriesState, wholeSeries } from './bedetheque.js';
import { candidate } from './common.js';
import { relayPage } from './productpage.js';

const DRAWN = ['bd', 'comics', 'manga'];
const AGAIN_DAYS = 180;
const PAGES_TRIED = 3; // éditions du même nom essayées, si la première ne connaît aucun de vos volumes
const OLD_RELAY = 'votre relais ne connaît pas encore ce site ; republiez-y worker/relay.js';

const nameOf = ({ meta, trouve }) => meta.serie?.trim() || trouve?.champs?.serie || meta.titre;
const keyOf = (item) => `${item.type}|${normalize(nameOf(item)).trim()}`;
/** S176 : le genre et les contributeurs aussi. Un champ dont une réponse attend déjà ne manque plus. */
const lacksSomething = ({ meta, manuel, trouve }) => {
  const lacks = (field) => { const value = meta[field] ?? trouve?.champs?.[field]; return !(typeof value === 'string' ? value.trim() : Array.isArray(value) ? value.length : value); };
  return (lacks('couvertureUrl') && !manuel?.photoCouverture) || ['serie', 'tome', 'auteurs', 'editeur', 'genre', 'contributions'].some(lacks);
};
export const isDrawn = ({ type, possession }) => DRAWN.includes(type) && possession !== 'wishlist';

/** Les volumes de la même série que celui-ci, et lui. */
export const seriesOf = (items, item) => items.filter((other) => other.id === item.id || (isDrawn(other) && keyOf(other) === keyOf(item)));
/** Séries où il manque quelque chose, pas demandées depuis six mois : [[volume…]…]. */
export function toAskSeries(items, today) {
  const groups = new Map();
  for (const item of items.filter(isDrawn)) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  const recent = ({ recherches }) => recherches?.bedetheque && (Date.parse(today) - Date.parse(recherches.bedetheque)) / 86400000 < AGAIN_DAYS;
  return [...groups.values()].filter((group) => group.some((item) => lacksSomething(item) && !recent(item)));
}

const indexes = new Map(); // une lettre, une fois par session
/** Les albums de la série de ces volumes : { nom, url, serie, finie, albums, vous } (vous : un de vos volumes y est, chez son éditeur), ou null si le site n'en a pas de ce nom qui contienne l'un d'eux. */
export async function readSeries(group, relay, { pause = () => {} } = {}) {
  const nom = nameOf(group[0]);
  const address = indexUrl(nom);
  if (!address) return null;
  const read = (url) => relayPage(url, relay, 'Bédéthèque', { 400: OLD_RELAY });
  if (!indexes.has(address)) indexes.set(address, indexEntries(await read(address)));
  const found = seriesNamed(indexes.get(address), nom, { langue: group.find(({ meta }) => meta.langue)?.meta.langue ?? 'fr', editeurs: group.map(({ meta }) => meta.editeur), auteurs: group.flatMap(({ meta }) => meta.auteurs ?? []) });
  let best = null;
  for (const { url } of found.slice(0, PAGES_TRIED)) {
    await pause();
    const html = await read(wholeSeries(url));
    const albums = albumsOf(html);
    const matches = group.map((item) => albumFor(item, albums)).filter(Boolean);
    const score = matches.reduce((sum, { sur, proche }) => sum + (sur ? 100 : proche ? 10 : 1), 0);
    if (score > (best?.score ?? 0)) best = { nom, url, ...seriesState(html), albums, score, vous: matches.some(({ sur, proche }) => sur || proche) };
    if (matches.some(({ sur }) => sur) || (matches.length === group.length && matches.every(({ proche }) => proche))) break;
  }
  return best;
}

/** Les volumes, chacun avec ce que la page dit de lui, et combien y ont été reconnus. page : readSeries(), ou null. */
export function applySeries(group, page, date, { refusedOf = () => () => false } = {}) {
  let reconnus = 0;
  const next = group.map((item) => {
    const match = page && albumFor(item, page.albums);
    const read = match ? readInto(item, candidate('bedetheque', match.sur ? 0.9 : 0.6, { meta: match.album.meta, ids: match.album.ids }), date, { refused: refusedOf(item.id) }) : item;
    if (match) reconnus += 1;
    return markSearched(read, 'bedetheque', date);
  });
  return { next, reconnus };
}

/** S177 : la couverture d'un seul volume, cherchée depuis sa fiche → [candidat], vide si la Bédéthèque ne l'a pas chez son éditeur. Rien n'est écrit. */
export async function coversOfVolume(item, relay, options) {
  const page = await readSeries([item], relay, options);
  const match = page && albumFor(item, page.albums);
  return match?.album.meta.couvertureUrl ? [candidate('bedetheque', match.sur ? 0.9 : 0.6, { meta: match.album.meta, ids: match.album.ids })] : [];
}
