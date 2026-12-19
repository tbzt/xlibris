// MusicBrainz (sans clé) + Cover Art Archive. Échantillons : docs/samples/musicbrainz-*.json.
// Un même code est enregistré tantôt en UPC (12 chiffres), tantôt en EAN (13, zéro initial) : on cherche les deux.
// Limite d'usage : environ une requête par seconde ; le service répond 503 quand il est saturé.

import { parseCode } from '../isbn.js';
import { candidate, fetchFrom, yearFrom } from './common.js';

export const name = 'musicbrainz';
export const handles = ['cd', 'vinyle'];

const API = 'https://musicbrainz.org/ws/2/release';
const COVERS = 'https://coverartarchive.org/release';
const SPACING_MS = 1100;
const RETRIES = [1500, 3000];
const SEARCH_LIMIT = 10;
const PREFERRED_COUNTRIES = ['FR', 'XE', 'XW']; // France, Europe, monde

// File d'attente : les requêtes MusicBrainz partent une à une, espacées d'au moins SPACING_MS.
let queue = Promise.resolve();
let lastCall = 0;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function throttled(url) {
  const call = queue.then(async () => {
    for (let attempt = 0; ; attempt += 1) {
      await wait(Math.max(0, lastCall + SPACING_MS - Date.now()));
      lastCall = Date.now();
      try {
        return await fetchFrom(name, url);
      } catch (error) {
        if (error.status !== 503 || attempt >= RETRIES.length) throw error;
        await wait(RETRIES[attempt]);
      }
    }
  });
  queue = call.catch(() => {});
  return call;
}

/** Les deux formes d'un code de disque : [EAN-13, UPC-A] (l'UPC n'existe que si l'EAN commence par 0). */
export function barcodeForms(input) {
  const parsed = parseCode(input);
  if (!parsed || parsed.kind === 'isbn') return null;
  const ean = parsed.kind === 'upc' ? `0${parsed.code}` : parsed.code;
  return ean.startsWith('0') ? [ean, ean.slice(1)] : [ean];
}

/** 'cd', 'vinyle' ou null d'après les supports du pressage. */
export function formatType(media = []) {
  const formats = media.map(({ format }) => format ?? '');
  if (formats.some((format) => /vinyl/i.test(format))) return 'vinyle';
  if (formats.some((format) => /\bCD\b/.test(format))) return 'cd';
  return null;
}

const credits = (artistCredit = []) => artistCredit.map(({ name: artist }) => artist).filter(Boolean);

export function releaseToFields(release) {
  const forms = barcodeForms(release.barcode ?? '');
  const label = release['label-info']?.find(({ label: info }) => info?.name);
  const formats = [...new Set((release.media ?? []).map(({ format }) => format).filter(Boolean))].join(' + ');
  return {
    type: formatType(release.media),
    meta: {
      titre: release.title,
      auteurs: credits(release['artist-credit']),
      editeur: label?.label.name,
      annee: yearFrom(release.date),
      edition: [release.country, release.date, formats, label?.['catalog-number'] && `réf. ${label['catalog-number']}`]
        .filter(Boolean).join(' · '),
    },
    ids: { ean: forms?.[0], mbid: release.id },
  };
}

/** Pressages officiels d'abord, puis France, Europe, monde, puis les autres pays. */
function rank(release) {
  const country = PREFERRED_COUNTRIES.indexOf(release.country);
  return (release.status === 'Official' ? 0 : 10) + (country === -1 ? PREFERRED_COUNTRIES.length : country);
}
export const sortReleases = (releases) => [...releases].sort((a, b) => rank(a) - rank(b) || (a.date ?? '').localeCompare(b.date ?? ''));

/** Pochette Cover Art Archive (vignette 250 px) si elle existe ; null sinon. */
async function frontCover(mbid) {
  const url = `${COVERS}/${mbid}/front-250`;
  try {
    const response = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
    return response.ok ? url : null;
  } catch {
    return null;
  }
}

async function withCovers(releases, confidenceOf) {
  return Promise.all(releases.map(async (release, index) => {
    const fields = releaseToFields(release);
    fields.meta.couvertureUrl = await frontCover(release.id);
    return candidate(name, confidenceOf(index), fields);
  }));
}

export async function lookupByCode(code) {
  const forms = barcodeForms(code);
  if (!forms) return [];
  const query = forms.map((form) => `barcode:${form}`).join(' OR ');
  const response = await throttled(`${API}?query=${encodeURIComponent(query)}&fmt=json&limit=25`);
  const releases = sortReleases((response.releases ?? []).filter((release) => forms.includes(release.barcode)));
  return withCovers(releases.slice(0, 8), () => 0.8);
}

/** Caractères spéciaux de la syntaxe de recherche (Lucene) neutralisés. */
const escapeQuery = (text) => text.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').trim();

export async function search(text) {
  const words = escapeQuery(text);
  if (!words) return [];
  const query = `(release:(${words}) OR artist:(${words})) AND (format:CD OR format:"12\\" Vinyl" OR format:Vinyl)`;
  const response = await throttled(`${API}?query=${encodeURIComponent(query)}&fmt=json&limit=${SEARCH_LIMIT}`);
  return withCovers(response.releases ?? [], (index) => Math.max(0.1, 0.5 - index * 0.04));
}
