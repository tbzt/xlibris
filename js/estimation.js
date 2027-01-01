// Estimation manuelle (livres, BD, comics, JdR) : annonces relevées par l'utilisateur, chacune sourcée
// (adresse, date, prix). Aucune lecture automatique des sites d'annonces. Fonctions pures.

import { tomeText } from './issues.js';
import { isMusicType } from './catalog.js';
import { isbn13To10 } from './isbn.js';

export const MANUAL_METHOD = 'manuel';

/**
 * Liens de recherche, ouverts dans un nouvel onglet. Adresses vérifiées le 2026-12-19 :
 * Leboncoin et Vinted (texte), AbeBooks (ISBN), eBay objets vendus (connexion eBay demandée).
 * Rakuten France a fermé sa marketplace le 2026-09-30.
 */
export function searchLinks(item) {
  const { meta, ids } = item;
  const text = [meta.titre, tomeText(meta, item.type), meta.auteurs?.[0]].filter(Boolean).join(' ');
  const query = encodeURIComponent(text);
  const links = [
    { label: 'Leboncoin', url: `https://www.leboncoin.fr/recherche?text=${query}` },
    { label: 'Vinted', url: `https://www.vinted.fr/catalog?search_text=${query}` },
  ];
  if (ids?.isbn) links.push({ label: 'AbeBooks', url: `https://www.abebooks.fr/servlet/SearchResults?isbn=${ids.isbn}` });
  else links.push({ label: 'AbeBooks', url: `https://www.abebooks.fr/servlet/SearchResults?kn=${query}` });
  links.push({ label: 'eBay (vendus)', url: `https://www.ebay.fr/sch/i.html?_nkw=${query}&LH_Sold=1&LH_Complete=1`, note: 'connexion eBay demandée' });
  // Les annonces anciennes citent souvent l'ISBN-10.
  if (ids?.isbn) {
    const isbn10 = isbn13To10(ids.isbn);
    if (isbn10) links.push({ label: 'Leboncoin (ISBN)', url: `https://www.leboncoin.fr/recherche?text=${isbn10}` });
  }
  return links;
}

/** Nom du site d'après l'adresse : « leboncoin.fr ». */
export function siteOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

function parsePrice(text) {
  const value = Number(String(text ?? '').trim().replace(/\s/g, '').replace(',', '.').replace(/€$/, ''));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Fourchette recalculée à partir des annonces ; null s'il n'en reste aucune. */
export function estimationFrom(comparables, date) {
  const valid = comparables.filter(({ url, prix, date: seen }) => url && Number.isFinite(prix) && seen);
  if (!valid.length) return null;
  const prices = valid.map(({ prix }) => prix);
  return {
    min: Math.min(...prices),
    max: Math.max(...prices),
    devise: 'EUR',
    date,
    methode: MANUAL_METHOD,
    // Règle simple, à revoir : une ou deux annonces ne disent pas grand-chose.
    confiance: valid.length >= 5 ? 'moyenne' : 'faible',
    comparables: valid,
  };
}

/**
 * Ajoute une annonce relevée ; lève une erreur lisible si l'adresse ou le prix manque.
 * vendu : true pour un prix de vente constaté (eBay « vendus »), false pour un prix demandé.
 */
export function addComparable(item, { url, prix, etat = '', vendu = false }, date) {
  const address = String(url ?? '').trim();
  if (!/^https?:\/\/\S+$/i.test(address)) throw new Error('Collez l\'adresse de l\'annonce (https://…).');
  const amount = parsePrice(prix);
  if (amount == null) throw new Error('Indiquez le prix de l\'annonce, par exemple 18 ou 12,50.');
  const previous = item.estimation?.methode === 'discogs' ? [] : (item.estimation?.comparables ?? []);
  const comparable = {
    url: address, prix: amount, date, source: siteOf(address), etat: String(etat).trim() || null, vendu: Boolean(vendu),
  };
  return { ...item, estimation: estimationFrom([...previous.filter((entry) => entry.url !== address), comparable], date) };
}

export function removeComparable(item, url, date) {
  const rest = (item.estimation?.comparables ?? []).filter((entry) => entry.url !== url);
  const estimation = estimationFrom(rest, date);
  const next = { ...item };
  if (estimation) next.estimation = estimation;
  else delete next.estimation;
  return next;
}

// --- Volumes qui méritent une estimation (S26, revue UX U7) ---

const VALUE_PRICE = 30; // euros : prix payé ou d'origine à partir duquel l'estimation est proposée
const OLD_YEAR = 1990; // BD, comics et JdR anciens : souvent recherchés
const VALUE_WORDS = /collector|limité|numérot|tirage de t[êe]te|\bluxe\b|épuisé|dédicac|signé|édition originale|\bvaleur\b/i;

/**
 * Raison de proposer une estimation manuelle, ou null : volume possédé (hors musique, estimée par la cote Discogs)
 * au prix payé ou d'origine d'au moins 30 €, mention de rareté (collector, tirage limité, épuisé, dédicacé…,
 * dans l'édition, le sous-titre, les étiquettes ou les notes ; l'étiquette « valeur » suffit), ou BD, comics, JdR d'avant 1990.
 */
export function valueReason(item) {
  if (item.possession !== 'possede' || isMusicType(item.type)) return null;
  const paid = item.manuel?.prixPaye;
  const original = item.meta.prixInitial?.montant;
  if (paid >= VALUE_PRICE) return `payé ${paid.toLocaleString('fr')} €`;
  if (original >= VALUE_PRICE) return `prix d'origine ${original.toLocaleString('fr')} €`;
  const words = [item.meta.edition, item.meta.sousTitre, ...(item.etiquettes ?? []), item.manuel?.notes, item.resume].filter(Boolean).join(' ');
  const rare = words.match(VALUE_WORDS);
  if (rare) return `mention « ${rare[0].toLowerCase()} »`;
  if (['bd', 'comics', 'manga', 'jdr', 'jeu'].includes(item.type) && item.meta.annee && item.meta.annee < OLD_YEAR) return `paru en ${item.meta.annee}`;
  return null;
}

/** Volumes de valeur sans estimation, pour l'Entretien : [{ item, raison }], par titre. */
export function toEstimate(items) {
  return items.filter((item) => !item.estimation?.comparables?.length)
    .map((item) => ({ item, raison: valueReason(item) }))
    .filter(({ raison }) => raison)
    .sort((a, b) => a.item.meta.titre.localeCompare(b.item.meta.titre, 'fr'));
}
