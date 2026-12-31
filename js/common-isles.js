// Nos îles communes (S97) : son archipel à côté de celui d'un ami du cercle. Fonctions pures, sur ce que l'ami montre déjà
// (copie du cercle, js/circle.js) et sur ses propres volumes possédés : rien de nouveau n'est partagé ni enregistré.
//
// Une île = un genre, des deux côtés (la copie du cercle n'a pas les styles des disques : on compare donc genre à genre).
// Puis, chez l'ami, ce qu'on n'a pas et qui tombe dans ses îles à soi, chacun avec sa raison vraie.
// S98 : d'abord ce qu'on cherche (sa propre wishlist, comparée sur l'appareil : elle n'est envoyée à personne), puis les
// tomes qui manquent à ses séries, puis les gammes, les auteurs et les genres.

import { issueTitle } from './issues.js';
import { isPeriodical } from './isbn.js';
import { normalize } from './search.js';
import { compareItems } from './spine.js';
import { capitalize, ofName } from './words.js';

export const SHORE_ID = '';
const SUGGESTED = 12;

const plain = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const genreKey = (genre) => plain(genre);

/** Îles des deux côtés : [{ id, nom, moi, ami }], d'abord les communes (la plus partagée d'abord), puis les miennes, puis les siennes. */
export function commonIsles(mine, theirs) {
  const isles = new Map();
  const count = (genre, side) => {
    const id = genreKey(genre);
    if (!id) return;
    if (!isles.has(id)) isles.set(id, { id, nom: String(genre).trim(), moi: 0, ami: 0 });
    isles.get(id)[side] += 1;
  };
  for (const item of mine) count(item.meta?.genre, 'moi');
  for (const volume of theirs) count(volume.genre, 'ami');
  const rank = ({ moi, ami }) => (moi && ami ? 0 : moi ? 1 : 2);
  return [...isles.values()].sort((a, b) => rank(a) - rank(b) || Math.min(b.moi, b.ami) - Math.min(a.moi, a.ami) || (b.moi + b.ami) - (a.moi + a.ami) || a.nom.localeCompare(b.nom, 'fr'));
}

/** Reconnaît un volume de l'ami parmi des volumes à soi : par code, sinon par titre (ou série) et tome. */
function matcher(mine) {
  const codes = new Set();
  const titles = new Set();
  for (const { meta, ids } of mine) {
    for (const code of [ids?.isbn, ids?.ean].filter((value) => value && !isPeriodical(value))) codes.add(String(code).replace(/\D/g, ''));
    for (const name of [meta?.titre, meta?.serie].filter(Boolean)) titles.add(`${plain(name)}|${plain(meta?.tome)}`);
  }
  return ({ code, titre, serie, tome }) => (code && codes.has(String(code).replace(/\D/g, '')))
    || [titre, serie].filter(Boolean).some((name) => titles.has(`${plain(name)}|${plain(tome)}`));
}

/** « le tome 2 », « les tomes 1 à 3 », « les tomes 1, 2 et 5 », « 7 tomes ». */
export function tomesText(tomes) {
  const sorted = [...new Set(tomes)].sort((a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true }));
  if (sorted.length === 1) return `le tome ${sorted[0]}`;
  const numbers = sorted.map(Number);
  if (numbers.every(Number.isInteger) && numbers.at(-1) - numbers[0] === numbers.length - 1) return `les tomes ${numbers[0]} à ${numbers.at(-1)}`;
  if (sorted.length > 5) return `${sorted.length} tomes`;
  return `les tomes ${sorted.slice(0, -1).join(', ')} et ${sorted.at(-1)}`;
}

const tally = (map, key, name, extra) => {
  if (!key) return;
  const entry = map.get(key) ?? { nom: String(name).trim(), volumes: 0, tomes: [] };
  entry.volumes += 1;
  if (extra) entry.tomes.push(extra);
  map.set(key, entry);
};

/**
 * Chez l'ami, ce que l'on n'a pas : volumes possédés (pas sa wishlist), chacun avec sa raison, dans cet ordre :
 * - « Dans votre wishlist » (sorte 'envie') : tous, avant le reste ;
 * - le tome qui manque à une de ses séries ('serie'), puis sa gamme ('gamme'), un auteur que l'on a ('auteur'), un genre
 *   qui est une de ses îles ('genre') : limit au plus.
 * mine : ses volumes possédés ; wished : sa wishlist. → [{ volume, raison, sorte }]
 */
export function fromTheirShelves(mine, theirs, { wished = [], limit = SUGGESTED } = {}) {
  const owned = matcher(mine);
  const wanted = matcher(wished);
  const series = new Map();
  const ranges = new Map();
  const authors = new Map();
  const genres = new Map();
  for (const { meta } of mine) {
    tally(series, plain(meta?.serie), meta?.serie, meta?.tome && String(meta.tome).trim());
    tally(ranges, plain(meta?.gamme), meta?.gamme);
    for (const name of new Set(meta?.auteurs ?? [])) tally(authors, plain(name), name);
    tally(genres, genreKey(meta?.genre), meta?.genre);
  }
  const RANK = { envie: 0, serie: 1, gamme: 2, auteur: 3, genre: 4 };
  const found = [];
  const push = (volume, sorte, raison, weight = 0) => found.push({ volume, sorte, raison, weight });
  for (const volume of theirs) {
    if (volume.voulu || owned(volume)) continue;
    if (wished.length && wanted(volume)) {
      push(volume, 'envie', 'Dans votre wishlist');
      continue;
    }
    const serie = series.get(plain(volume.serie));
    if (serie?.tomes.length && volume.tome) {
      push(volume, 'serie', volume.type === 'magazine' ? `${issueTitle(serie.nom, volume.tome)} ; vous en avez d'autres numéros` : `Tome ${String(volume.tome).trim()} de ${serie.nom} ; vous avez ${tomesText(serie.tomes)}`, serie.volumes);
      continue;
    }
    const range = ranges.get(plain(volume.gamme));
    if (range) {
      push(volume, 'gamme', `Gamme ${range.nom}, dont vous avez ${range.volumes > 1 ? `${range.volumes} volumes` : 'un volume'}`, range.volumes);
      continue;
    }
    const author = (volume.auteurs ?? []).find((name) => authors.has(plain(name)));
    if (author) {
      const n = authors.get(plain(author)).volumes;
      push(volume, 'auteur', `${capitalize(ofName(author))}, dont vous avez ${n > 1 ? `${n} volumes` : 'un volume'}`, n);
      continue;
    }
    const genre = genres.get(genreKey(volume.genre));
    if (genre) push(volume, 'genre', `${volume.genre.trim()}, une de vos îles`, genre.volumes);
  }
  const asSortable = ({ volume }) => ({ meta: { titre: volume.titre, auteurs: volume.auteurs ?? [], serie: volume.serie, tome: volume.tome }, type: volume.type });
  const sorted = found.sort((a, b) => RANK[a.sorte] - RANK[b.sorte] || b.weight - a.weight || compareItems(asSortable(a), asSortable(b)))
    .map(({ volume, raison, sorte }) => ({ volume, raison, sorte }));
  const envies = sorted.filter(({ sorte }) => sorte === 'envie');
  return [...envies, ...sorted.filter(({ sorte }) => sorte !== 'envie').slice(0, limit)];
}

/** La phrase de tête : combien d'îles on partage. */
export function commonSentence(isles, friendName) {
  const shared = isles.filter(({ moi, ami }) => moi && ami).length;
  const mineOnly = isles.filter(({ moi, ami }) => moi && !ami).length;
  const theirsOnly = isles.filter(({ moi, ami }) => ami && !moi).length;
  if (!isles.length) return `Aucun genre renseigné, ni chez vous ni chez ${friendName} : pas d'île à comparer.`;
  const parts = [shared ? `${shared > 1 ? `${shared} îles` : 'Une île'} en commun avec ${friendName}` : `Aucune île en commun avec ${friendName}`];
  if (mineOnly) parts.push(`${mineOnly} à vous seulement`);
  if (theirsOnly) parts.push(`${theirsOnly} à ${friendName} seulement`);
  return `${parts.join(', ')}.`;
}
