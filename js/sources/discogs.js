// Discogs (jeton personnel de l'utilisateur, en-tête Authorization). Échantillons : docs/samples/discogs-*.json.
// Toute requête exige le jeton. Un jeton invalide produit une réponse sans en-tête CORS (« Failed to fetch »).
// Les pochettes s'affichent mais n'autorisent pas la lecture de leurs pixels.

import { barcodeForms } from '../isbn.js';
import { genreFromDiscogs } from '../genre.js';
import { candidate, fetchFrom, yearFrom } from './common.js';

export const name = 'discogs';
export const handles = ['cd', 'vinyle'];
export const requiresKey = 'discogs';

const API = 'https://api.discogs.com';
const MAX_CANDIDATES = 8;

const authorization = (keys) => ({ Authorization: `Discogs token=${keys.discogs}` });
const digits = (text) => String(text).replace(/\D/g, '');

/** 'cd', 'vinyle' ou null d'après le premier format. */
export function formatType(formats = []) {
  const formatName = formats[0]?.name ?? '';
  if (/vinyl/i.test(formatName)) return 'vinyle';
  if (/^CD/i.test(formatName)) return 'cd';
  return null;
}

const isUnofficial = (result) => (result.formats ?? []).some(({ descriptions = [] }) => descriptions.includes('Unofficial Release'));

/** Garde les pressages officiels, en CD ou vinyle, dont un code-barres correspond exactement. */
export function matchingResults(response, forms) {
  return (response.results ?? []).filter((result) => (
    !isUnofficial(result)
    && formatType(result.formats)
    && (result.barcode ?? []).some((code) => forms.includes(digits(code)))));
}

function countryRank(country = '') {
  if (country === 'France') return 0;
  if (/Europe/.test(country)) return 1;
  if (country === 'Worldwide') return 2;
  return 3;
}
export const sortResults = (results) => [...results].sort((a, b) => (
  countryRank(a.country) - countryRank(b.country) || (Number(a.year) || 9999) - (Number(b.year) || 9999)));

/** « Daft Punk - Random Access Memories » → artiste et titre ; « (2) » = homonyme chez Discogs, retiré. */
export function splitTitle(title = '') {
  const separator = title.indexOf(' - ');
  if (separator === -1) return { titre: title, auteurs: [] };
  const artist = title.slice(0, separator).replace(/\s\(\d+\)$/, '');
  return { titre: title.slice(separator + 3), auteurs: artist === 'Various' ? [] : [artist] };
}

/** others : autres pressages du même album, pour leurs styles (S120). */
export function resultToFields(result, forms, others = []) {
  const { titre, auteurs } = splitTitle(result.title);
  const format = result.formats?.[0];
  const { genre, styles } = genreFromDiscogs(result, others); // S22 : genre et styles, pour filtrer et ranger
  return {
    type: formatType(result.formats),
    meta: {
      titre,
      auteurs,
      editeur: result.label?.[0],
      annee: yearFrom(result.year),
      edition: [result.country, result.year, format && [format.name, ...(format.descriptions ?? [])].join(' '), format?.text?.trim(), result.catno && `réf. ${result.catno}`]
        .filter(Boolean).join(' · '),
      couvertureUrl: result.cover_image,
      genre,
      styles,
    },
    ids: { ean: forms?.[0], discogsReleaseId: String(result.id), ...(result.master_id ? { discogsMaster: String(result.master_id) } : {}) },
  };
}

/** Autres pressages du même album (master_id, 0 ou absent si Discogs ne les relie pas) portant ce code. */
export const samePressings = (result, results) => (result.master_id ? results.filter((other) => other !== result && other.master_id === result.master_id) : []);

export async function lookupByCode(code, keys = {}) {
  const forms = barcodeForms(code);
  if (!forms || !keys.discogs) return [];
  const url = `${API}/database/search?barcode=${forms[0]}&type=release&per_page=50`;
  const response = await fetchFrom(name, url, { headers: authorization(keys) });
  const results = sortResults(matchingResults(response, forms));
  return results.slice(0, MAX_CANDIDATES).map((result) => candidate(name, 0.85, resultToFields(result, forms, samePressings(result, results))));
}

export async function search(text, keys = {}) {
  if (!keys.discogs || !text.trim()) return [];
  const url = `${API}/database/search?q=${encodeURIComponent(text.trim())}&type=release&per_page=25`;
  const response = await fetchFrom(name, url, { headers: authorization(keys) });
  return (response.results ?? []).filter((result) => !isUnofficial(result) && formatType(result.formats)).slice(0, 10)
    .map((result, rank) => {
      const ean = (result.barcode ?? []).map(digits).find((code) => barcodeForms(code));
      return candidate(name, Math.max(0.1, 0.5 - rank * 0.04), resultToFields(result, ean && barcodeForms(ean)));
    });
}

/**
 * Cote indicative : prix le plus bas demandé et nombre d'exemplaires en vente (marketplace/stats).
 * Retourne null si rien n'est en vente. Un prix demandé n'est pas un prix de vente.
 */
export async function marketStats(releaseId, keys, date) {
  const url = `${API}/marketplace/stats/${encodeURIComponent(releaseId)}?curr_abbr=EUR`;
  const stats = await fetchFrom(name, url, { headers: authorization(keys) });
  return statsToEstimation(stats, releaseId, date);
}

export function statsToEstimation(stats, releaseId, date) {
  if (!stats?.lowest_price?.value || !stats.num_for_sale) return null;
  const prix = stats.lowest_price.value;
  return {
    min: prix,
    devise: stats.lowest_price.currency,
    date,
    methode: 'discogs',
    confiance: stats.num_for_sale >= 10 ? 'moyenne' : 'faible',
    enVente: stats.num_for_sale,
    comparables: [{ url: `https://www.discogs.com/sell/release/${releaseId}`, prix, date, source: 'discogs', etat: null }],
  };
}
