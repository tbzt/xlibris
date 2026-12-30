// MusicBrainz (sans clé) + Cover Art Archive. Échantillons : docs/samples/musicbrainz-*.json.
// Un même code est enregistré tantôt en UPC (12 chiffres), tantôt en EAN (13, zéro initial) : on cherche les deux.
// Limite d'usage : environ une requête par seconde ; le service répond 503 quand il est saturé.

import { barcodeForms } from '../isbn.js';

export { barcodeForms };
import { genreFromMusicBrainz } from '../genre.js';
import { candidate, compact, fetchFrom, yearFrom } from './common.js';

export const name = 'musicbrainz';
export const handles = ['cd', 'vinyle'];

const API = 'https://musicbrainz.org/ws/2/release';
const GROUPS = 'https://musicbrainz.org/ws/2/release-group';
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

/** 'cd', 'vinyle' ou null d'après les supports du pressage. */
export function formatType(media = []) {
  const formats = media.map(({ format }) => format ?? '');
  if (formats.some((format) => /vinyl/i.test(format))) return 'vinyle';
  if (formats.some((format) => /\bCD\b/.test(format))) return 'cd';
  return null;
}

/**
 * Catégorie d'après le groupe de parutions (docs/samples/musicbrainz-types.json) : secondary-types Soundtrack → bande
 * originale, Compilation → compilation ; primary-type Single ou EP → single ; Album → album ; sinon null.
 */
export function releaseCategory(group = {}) {
  const secondary = group['secondary-types'] ?? [];
  if (secondary.includes('Soundtrack')) return 'bo';
  if (secondary.includes('Compilation')) return 'compilation';
  if (group['primary-type'] === 'Single' || group['primary-type'] === 'EP') return 'single';
  if (group['primary-type'] === 'Album') return 'album';
  return null;
}

/** Choix d'ajout : « cd », « vinyle », ou la catégorie suivie du support (« single:cd ») quand ce n'est pas un album. */
export function releaseKind(release) {
  const support = formatType(release.media);
  const category = releaseCategory(release['release-group']);
  return support && category && category !== 'album' ? `${category}:${support}` : support;
}

const credits = (artistCredit = []) => artistCredit.map(({ name: artist }) => artist).filter(Boolean);

export function releaseToFields(release) {
  const forms = barcodeForms(release.barcode ?? '');
  const label = release['label-info']?.find(({ label: info }) => info?.name);
  const formats = [...new Set((release.media ?? []).map(({ format }) => format).filter(Boolean))].join(' + ');
  return {
    type: releaseKind(release), // S28 : single, compilation, bande originale d'après MusicBrainz
    meta: {
      titre: release.title,
      auteurs: credits(release['artist-credit']),
      editeur: label?.label.name,
      annee: yearFrom(release.date),
      edition: [release.country, release.date, formats, label?.['catalog-number'] && `réf. ${label['catalog-number']}`]
        .filter(Boolean).join(' · '),
    },
    ids: { ean: forms?.[0], mbid: release.id, ...(release['release-group']?.id ? { mbGroupe: release['release-group'].id } : {}) },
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

/**
 * Genres votés de l'album (S120) : le pressage n'en porte pas, son groupe de parutions si. Une requête de plus, pour le premier
 * pressage seulement. → { id, names } ; { id, failed } si le service n'a pas répondu (le reste de la notice est gardé) ; null sans groupe.
 */
async function albumGenres(release) {
  const id = release?.['release-group']?.id;
  if (!id) return null;
  try {
    return { id, names: genreFromMusicBrainz((await throttled(`${GROUPS}/${id}?inc=genres&fmt=json`)).genres) };
  } catch {
    return { id, failed: true };
  }
}

export async function lookupByCode(code) {
  const forms = barcodeForms(code);
  if (!forms) return [];
  const query = forms.map((form) => `barcode:${form}`).join(' OR ');
  const response = await throttled(`${API}?query=${encodeURIComponent(query)}&fmt=json&limit=25`);
  const releases = sortReleases((response.releases ?? []).filter((release) => forms.includes(release.barcode)));
  const [candidates, voted] = await Promise.all([withCovers(releases.slice(0, 8), () => 0.8), albumGenres(releases[0])]);
  if (!voted) return candidates;
  return candidates.map((one, index) => {
    if (releases[index]['release-group']?.id !== voted.id) return one;
    if (voted.failed) return { ...one, partiel: true };
    return { ...one, fields: compact({ ...one.fields, meta: { ...one.fields.meta, ...voted.names } }) };
  });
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
