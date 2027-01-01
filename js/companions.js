// Volumes qui accompagnent celui de la fiche (S47) : sa série, sinon sa gamme. Fonctions pures.
//
// Dans une série numérotée, les tomes absents entre 1 et le plus grand connu ont leur place réservée. Une gamme n'est pas
// une suite numérotée : son étendue n'est connue que d'une liste de référence (S55), aucun manque n'y est annoncé.

import { isMagazine, issueText, issueTitle } from './issues.js';
import { normalize } from './search.js';
import { seriesHoldings, seriesId, tomesOf } from './series.js';
import { compareItems } from './spine.js';

const MAX_PLACES = 12; // au-delà, les tomes manquants sont dits en toutes lettres seulement

export const sameName = (a, b) => Boolean(a?.trim()) && normalize(a ?? '').trim() === normalize(b ?? '').trim();

/**
 * { kind: 'serie' | 'gamme', nom, entries: [{ item } | { manquant: n }], holdings } ou null si le volume est seul.
 * holdings (série numérotée) : { possedes, wishlist, manquants }, comme seriesHoldings.
 */
export function companions(items, item) {
  const { serie, gamme } = item.meta;
  const inSeries = items.filter((other) => seriesId(item) && seriesId(other) === seriesId(item)).sort(compareItems);
  const holdings = !tomesOf(item).length ? null : seriesHoldings(items, [item])[0] ?? null;
  if (inSeries.length > 1 || holdings?.manquants.length) {
    const manquants = holdings?.manquants ?? [];
    const places = manquants.length <= MAX_PLACES ? manquants.map((manquant) => ({ manquant })) : [];
    const rank = (entry) => entry.manquant ?? tomesOf(entry.item)[0] ?? Infinity; // hors-série à la fin
    const entries = [...inSeries.map((other) => ({ item: other })), ...places].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
    return { kind: 'serie', nom: serie.trim(), entries, holdings };
  }
  const inRange = items.filter((other) => sameName(other.meta.gamme, gamme)).sort(compareItems);
  return inRange.length > 1 ? { kind: 'gamme', nom: gamme.trim(), entries: inRange.map((other) => ({ item: other })), holdings: null } : null;
}

const STRIP = 7; // volumes montrés sur la fiche

/** S196 : une longue suite ne montre que les voisins du volume ouvert, autant avant qu'après ; près d'un bout, l'autre côté complète. */
export function nearest(entries, id, count = STRIP) {
  if (entries.length <= count + 1) return entries; // en cacher un seul ne gagnerait rien
  const at = Math.max(0, entries.findIndex(({ item }) => item?.id === id));
  const start = Math.min(Math.max(0, at - Math.floor(count / 2)), entries.length - count);
  return entries.slice(start, start + count);
}

/** Ce qui, dans cette liste, se voit sur la fiche : elle n'est redessinée que si cela change. */
export const companionsKey = (items, item) => JSON.stringify(companions(items, item)?.entries.map(({ item: other, manquant }) => (
  other ? [other.id, other.possession, other.meta.titre, other.meta.sousTitre, other.meta.tome, other.meta.couvertureUrl] : manquant)) ?? null);

/**
 * Cartouche de la fiche : { surtitre, titre, sousTitre }. Le surtitre situe (série ou gamme, tome) sans répéter le titre ;
 * à défaut, la catégorie.
 */
export function headingOf({ type, meta }, category = '') {
  const set = meta.serie?.trim() || meta.gamme?.trim();
  if (isMagazine({ type }) && meta.titre === issueTitle(set ?? '', meta.tome)) return { surtitre: category, titre: meta.titre, sousTitre: meta.sousTitre ?? '' }; // S170 : le titre dit déjà tout
  const place = [set && !sameName(set, meta.titre) && set, isMagazine({ type }) ? issueText(meta.tome) : meta.tome && `tome ${meta.tome}`].filter(Boolean).join(' · ');
  return { surtitre: place || category, titre: meta.titre, sousTitre: meta.sousTitre ?? '' };
}
