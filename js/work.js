// L'œuvre et ses éditions (S169) : deux volumes d'un même texte (poche et grand format, original et traduction, CD et vinyle). Fonctions pures.
//
// Un lien ne se calcule jamais : il vient d'une source qui range ses éditions sous une même œuvre (Discogs, « master » ; MusicBrainz,
// « release-group »), ou de vous. item.oeuvre : clé commune aux volumes que vous avez reliés. Le titre et l'auteur ne font que proposer ;
// une proposition refusée est gardée avec les choix de la Collation (js/upkeep.js), et se reprend sous « Mis de côté ».

import { isMusicType, rayonOfType } from './catalog.js';
import { isPeriodical } from './isbn.js';
import { isMagazine } from './issues.js';
import { canonicalCode, normalize } from './search.js';
import { SUPPORT_LABELS } from './schema.js';
import { tomeNumber } from './series.js';
import { isLeft } from './upkeep.js';

const plain = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Titre sans sous-titre ni ponctuation : « Germinal : roman » et « Germinal ». */
export const workTitle = (text) => plain(String(text ?? '').split(/\s[:;]\s|\s[-–—]\s/)[0]);

/** Clés d'œuvre d'un volume : la vôtre, et celles que ses sources donnent. */
const keysOf = ({ oeuvre, ids }) => [oeuvre && `vous:${oeuvre}`, ids?.mbGroupe && `mb:${ids.mbGroupe}`, ids?.discogsMaster && `discogs:${ids.discogsMaster}`].filter(Boolean);

/** Tous les volumes de l'œuvre, lui compris, de proche en proche : A et B par Discogs, B et C par vous. */
export function workOf(items, item) {
  const keys = new Set(keysOf(item));
  const found = new Map([[item.id, item]]);
  for (let size = -1; keys.size && size !== found.size;) {
    size = found.size;
    for (const other of items) {
      if (found.has(other.id)) continue;
      const theirs = keysOf(other);
      if (!theirs.some((key) => keys.has(key))) continue;
      found.set(other.id, other);
      for (const key of theirs) keys.add(key);
    }
  }
  return [...found.values()];
}
/** Les autres éditions d'un volume, reliées. */
export const otherEditions = (items, item) => workOf(items, item).filter(({ id }) => id !== item.id);

const codesOf = ({ ids }) => [ids?.isbn, ids?.ean].filter((code) => code && !isPeriodical(code)).map(canonicalCode).filter(Boolean);
/** Même code : le même objet deux fois, pas deux éditions. */
export const sameCode = (a, b) => { const theirs = codesOf(b); return codesOf(a).some((code) => theirs.includes(code)); };

const differ = (a, b) => Boolean(a && b) && plain(a) !== plain(b);
/**
 * Sans code pour le dire, deux fiches de même titre sont-elles deux éditions ? Seulement si les fiches l'écrivent : une autre langue, aucun
 * support commun, ou l'éditeur et l'année tous deux différents. Un seul écart peut être une saisie approximative : on laisse demander.
 */
export function clearlyOtherEdition(a, b) {
  if (sameCode(a, b)) return false;
  if (differ(a.meta.langue, b.meta.langue)) return true;
  if (a.supports?.length && b.supports?.length && !a.supports.some((support) => b.supports.includes(support))) return true;
  return differ(a.meta.editeur, b.meta.editeur) && differ(a.meta.annee, b.meta.annee);
}

/** Un nom commun : le même, ou le même nom de famille avec un prénom abrégé (« É. Zola »). */
function shareAuthor(a, b) {
  const names = ({ meta }) => (meta.auteurs ?? []).map((name) => plain(name).split(' ').filter(Boolean)).filter((words) => words.length);
  const theirs = names(b);
  return names(a).some((mine) => theirs.some((other) => {
    if (mine.join(' ') === other.join(' ') || [...mine].sort().join(' ') === [...other].sort().join(' ')) return true;
    return mine.length > 1 && other.length > 1 && mine.at(-1) === other.at(-1) && mine[0][0] === other[0][0] && Math.min(mine[0].length, other[0].length) === 1;
  }));
}

/** Refus gardé une fois pour les deux volumes, quel que soit celui d'où il vient. */
export const refusalKey = (a, b) => `oeuvre:${[a.id, b.id].sort().join('|')}`;

/** Raison de proposer : 'titre', 'original' (la notice de la traduction nomme l'autre titre), ou null. */
function reasonFor(item, other) {
  if (isMagazine(item) || isMagazine(other)) return null; // S170 : un numéro n'a pas d'autre édition
  if (rayonOfType(item.type) !== rayonOfType(other.type) || isMusicType(item.type) !== isMusicType(other.type)) return null;
  if ((item.type === 'jdr') !== (other.type === 'jdr') || tomeNumber(item.meta.tome) !== tomeNumber(other.meta.tome)) return null;
  // Jeu de rôle : le « Manuel des joueurs » de la 4e et celui de la 5e édition sont deux textes ; et une gamme commune, à défaut d'auteurs.
  const game = item.type === 'jdr';
  if (game && differ(item.meta.edition, other.meta.edition)) return null;
  const [mine, theirs] = [workTitle(item.meta.titre), workTitle(other.meta.titre)];
  if (!mine || !theirs) return null;
  const [original, theirOriginal] = [workTitle(item.meta.titreOriginal), workTitle(other.meta.titreOriginal)];
  const raison = mine === theirs ? 'titre' : (original && [theirs, theirOriginal].includes(original)) || theirOriginal === mine ? 'original' : null;
  if (!raison) return null;
  return shareAuthor(item, other) || (game && item.meta.gamme && plain(item.meta.gamme) === plain(other.meta.gamme)) ? raison : null;
}

/** Volumes qui pourraient être une autre édition du même texte, ni reliés ni refusés : [{ item, raison }]. */
export function proposedEditions(items, item, upkeep = null) {
  const linked = new Set(workOf(items, item).map(({ id }) => id));
  return items.filter((other) => !linked.has(other.id) && !sameCode(item, other) && !isLeft(upkeep, refusalKey(item, other)))
    .map((other) => ({ item: other, raison: reasonFor(item, other) })).filter(({ raison }) => raison);
}

/**
 * Relie deux volumes, et avec eux les éditions que chacun avait déjà. Retourne les seules fiches qui changent. La clé est la plus petite des
 * clés connues, sinon des identifiants : deux appareils qui relient les deux mêmes volumes écrivent la même chose.
 */
export function linkEditions(items, item, other) {
  const members = [...new Map([...workOf(items, item), ...workOf(items, other)].map((one) => [one.id, one])).values()];
  const known = members.map(({ oeuvre }) => oeuvre).filter(Boolean).sort();
  const key = known[0] ?? [item.id, other.id].sort()[0];
  const kept = new Set([item.id, other.id]);
  return members.filter((one) => one.oeuvre !== key && (kept.has(one.id) || one.oeuvre)).map((one) => ({ ...one, oeuvre: key }));
}

/** Vous l'avez relié vous-même : ce lien-là se défait ici. Celui d'une source se corrige dans la source. */
export const linkedByYou = (item) => Boolean(item.oeuvre);
/** Sépare un volume de l'œuvre ; s'il ne restait qu'un autre volume, sa clé n'a plus d'objet. Retourne les fiches qui changent. */
export function unlinkEdition(items, item) {
  const others = items.filter((other) => other.id !== item.id && other.oeuvre && other.oeuvre === item.oeuvre);
  return [item, ...(others.length === 1 ? others : [])].map(({ oeuvre, ...rest }) => rest);
}

/** Ce qui distingue une édition : « Folio, 1978, poche ». Des faits de la fiche seulement. */
export const editionText = ({ meta, supports = [] }, { withTitle = false } = {}) => [
  withTitle && `« ${meta.titre} »`, meta.collection || meta.editeur, meta.annee, meta.edition,
  supports.filter((support) => support !== 'papier').map((support) => SUPPORT_LABELS[support]).filter(Boolean).join(' et '),
].filter(Boolean).join(', ');

/** Change quand une édition reliée ou proposée change : la fiche se redessine alors. */
export const editionsKey = (items, item, upkeep) => JSON.stringify([
  otherEditions(items, item).map(({ id, possession, lecture, meta }) => [id, possession, lecture?.statut, meta.titre, meta.annee]), proposedEditions(items, item, upkeep).map(({ item: { id } }) => id)]);
