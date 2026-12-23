// Nos îles communes (S97) : son archipel à côté de celui d'un ami du cercle. Fonctions pures, sur ce que l'ami montre déjà
// (copie du cercle, js/circle.js) et sur ses propres volumes possédés : rien de nouveau n'est partagé ni enregistré.
//
// Une île = un genre, des deux côtés (la copie du cercle n'a pas les styles des disques : on compare donc genre à genre).
// Puis, chez l'ami, ce qu'on n'a pas et qui tombe dans ses îles à soi, chacun avec sa raison vraie.

import { normalize } from './search.js';
import { compareItems } from './spine.js';
import { capitalize, ofName } from './words.js';

export const SHORE_ID = '';
const SUGGESTED = 12;

const plain = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const genreKey = (genre) => plain(genre);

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

/** L'ami a-t-il ce volume en double de l'un des miens ? Par code, sinon par titre (ou série) et tome. */
function ownedKeys(mine) {
  const codes = new Set();
  const titles = new Set();
  for (const { meta, ids } of mine) {
    for (const code of [ids?.isbn, ids?.ean].filter(Boolean)) codes.add(String(code).replace(/\D/g, ''));
    for (const name of [meta?.titre, meta?.serie].filter(Boolean)) titles.add(`${plain(name)}|${plain(meta?.tome)}`);
  }
  return ({ code, titre, serie, tome }) => (code && codes.has(String(code).replace(/\D/g, '')))
    || [titre, serie].filter(Boolean).some((name) => titles.has(`${plain(name)}|${plain(tome)}`));
}

/**
 * Chez l'ami, ce que l'on n'a pas : volumes possédés (pas sa wishlist), d'un auteur que l'on a ou d'un genre qui est une de
 * ses îles. → [{ volume, raison }], les auteurs connus d'abord, SUGGESTED au plus. mine : ses volumes possédés.
 */
export function fromTheirShelves(mine, theirs, limit = SUGGESTED) {
  const owned = ownedKeys(mine);
  const authors = new Map(); // auteur → nombre de mes volumes
  for (const { meta } of mine) for (const name of new Set(meta?.auteurs ?? [])) authors.set(plain(name), (authors.get(plain(name)) ?? 0) + 1);
  const genres = new Map();
  for (const { meta } of mine) if (genreKey(meta?.genre)) genres.set(genreKey(meta.genre), (genres.get(genreKey(meta.genre)) ?? 0) + 1);
  const found = [];
  for (const volume of theirs) {
    if (volume.voulu || owned(volume)) continue;
    const author = (volume.auteurs ?? []).find((name) => authors.has(plain(name)));
    if (author) {
      const n = authors.get(plain(author));
      found.push({ volume, raison: `${capitalize(ofName(author))}, dont vous avez ${n > 1 ? `${n} volumes` : 'un volume'}`, rank: 0, weight: n });
      continue;
    }
    const genre = genreKey(volume.genre);
    if (genre && genres.has(genre)) found.push({ volume, raison: `${volume.genre.trim()}, une de vos îles`, rank: 1, weight: genres.get(genre) });
  }
  const asSortable = ({ volume }) => ({ meta: { titre: volume.titre, auteurs: volume.auteurs ?? [], serie: volume.serie, tome: volume.tome }, type: volume.type });
  return found.sort((a, b) => a.rank - b.rank || b.weight - a.weight || compareItems(asSortable(a), asSortable(b)))
    .slice(0, limit).map(({ volume, raison }) => ({ volume, raison }));
}

/** La phrase de tête : combien d'îles on partage. */
export function commonSentence(isles, friendName) {
  const shared = isles.filter(({ moi, ami }) => moi && ami).length;
  const mineOnly = isles.filter(({ moi, ami }) => moi && !ami).length;
  const theirsOnly = isles.filter(({ moi, ami }) => ami && !moi).length;
  if (!isles.length) return `Aucun genre renseigné, ni chez vous ni chez ${friendName} : pas d'île à comparer.`;
  const parts = [shared ? `${shared > 1 ? `${shared} îles` : 'Une île'} en commun avec ${friendName}` : `Aucune île en commun avec ${friendName}`];
  if (mineOnly) parts.push(`${mineOnly} à vous seul`);
  if (theirsOnly) parts.push(`${theirsOnly} à ${friendName} seulement`);
  return `${parts.join(', ')}.`;
}
