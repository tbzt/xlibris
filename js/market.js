// Suivi des cotes Discogs (S19) : historique des relevés et évolution. Fonctions pures.
//
// Chaque relevé (prix le plus bas demandé, nombre en vente) s'ajoute à item.coteHistorique, un par jour au plus ;
// l'estimation affichée reste le dernier relevé, avec son annonce sourcée (CLAUDE.md).
// Les fonctions sont pures, sauf refreshQuote (appel à Discogs, dépendances remplaçables pour les tests).

import { isMusicType } from './catalog.js';
import { lookupByCode as discogsLookup, marketStats } from './sources/discogs.js';

export const QUOTE_MAX = 60; // relevés gardés par disque
export const STALE_DAYS = 30; // une cote plus ancienne est à relever de nouveau

const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

/** Ajoute un relevé Discogs (statsToEstimation) : estimation remplacée, historique complété. */
export function withQuote(item, estimation) {
  const point = { date: estimation.date, prix: estimation.min, devise: estimation.devise, enVente: estimation.enVente ?? null };
  const history = (item.coteHistorique ?? []).filter(({ date }) => date !== point.date);
  // Première fois : la cote déjà enregistrée devient le premier point de l'historique.
  if (!history.length && item.estimation?.methode === 'discogs' && item.estimation.date && item.estimation.date !== point.date) {
    history.push({ date: item.estimation.date, prix: item.estimation.min, devise: item.estimation.devise, enVente: item.estimation.enVente ?? null });
  }
  const coteHistorique = [...history, point].sort((a, b) => a.date.localeCompare(b.date)).slice(-QUOTE_MAX);
  return { ...item, estimation, coteHistorique };
}

/** Évolution : premier et dernier relevé dans la même devise, écart en valeur et en pourcentage ; null si < 2 relevés. */
export function quoteTrend(history) {
  const points = history ?? [];
  if (points.length < 2) return null;
  const last = points.at(-1);
  const first = points.find(({ devise }) => devise === last.devise);
  if (!first || first === last) return null;
  const ecart = Math.round((last.prix - first.prix) * 100) / 100;
  return { first, last, ecart, pourcent: first.prix ? Math.round((ecart / first.prix) * 1000) / 10 : null };
}

/** Disques dont la cote est absente ou plus ancienne que STALE_DAYS (avec un pressage Discogs ou un EAN). */
export function staleQuotes(items, today, days = STALE_DAYS) {
  return items
    .filter(({ type, possession }) => isMusicType(type) && possession === 'possede')
    .filter(({ ids }) => ids?.discogsReleaseId || ids?.ean)
    .filter(({ estimation }) => estimation?.methode !== 'discogs' || !estimation.date || daysBetween(estimation.date, today) > days)
    .sort((a, b) => (a.estimation?.date ?? '').localeCompare(b.estimation?.date ?? ''));
}

/** Total des cotes en euros, et plus fortes variations (au moins deux relevés), pour l'Inventaire. */
export function quotesOverview(items, n = 5) {
  const discs = items.filter(({ estimation, possession }) => possession === 'possede' && estimation?.methode === 'discogs' && estimation.devise === 'EUR');
  const total = Math.round(discs.reduce((sum, { estimation }) => sum + estimation.min, 0) * 100) / 100;
  const moves = discs.map((item) => ({ item, trend: quoteTrend(item.coteHistorique) })).filter(({ trend }) => trend && trend.ecart !== 0)
    .sort((a, b) => Math.abs(b.trend.ecart) - Math.abs(a.trend.ecart)).slice(0, n);
  return { total, cotes: discs.length, moves };
}

/**
 * Relève la cote Discogs d'un disque : pressage retrouvé par l'EAN au besoin (provenance notée), puis prix le plus bas.
 * Retourne { item, quoted } : quoted = false quand aucun exemplaire n'est en vente (le pressage trouvé est gardé).
 * Lève une erreur lisible sans pressage ni EAN, ou si Discogs ne connaît pas le code.
 */
export async function refreshQuote(item, keys, day, deps = { lookup: discogsLookup, stats: marketStats }) {
  let next = item;
  let releaseId = item.ids?.discogsReleaseId;
  if (!releaseId) {
    const code = item.ids?.ean;
    const [found] = code ? await deps.lookup(code, keys) : [];
    if (!found) throw new Error(code ? 'Discogs ne connaît pas ce code-barres.' : 'Pas de code-barres (EAN) sur cette fiche : ajoutez-le dans « Modifier ».');
    releaseId = found.fields.ids.discogsReleaseId;
    const sources = (item.sources ?? []).filter(({ nom }) => nom !== 'discogs');
    next = { ...next, ids: { ...next.ids, discogsReleaseId: releaseId }, sources: [...sources, { nom: 'discogs', date: day, champs: ['discogsReleaseId'] }] };
  }
  const value = await deps.stats(releaseId, keys, day);
  return value ? { item: withQuote(next, value), quoted: true } : { item: next, quoted: false };
}
