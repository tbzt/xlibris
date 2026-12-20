// Page produit d'une boutique (adresse collée par l'utilisateur), lue par le relais de lecture (CLAUDE.md, S17).
// Lit les données schema.org « Product » et « BreadcrumbList » (JSON-LD) que les boutiques publient pour les
// moteurs de recherche. Échantillons : docs/samples/page-blackbook.html, page-philibert.html.
// Une seule page, choisie par l'utilisateur : pas de recherche ni de parcours du site.

import { parseCode } from '../isbn.js';
import { normalize } from '../search.js';
import { candidate, fetchFrom, yearFrom } from './common.js';
import { grogPageToFields } from './grog.js';

export const name = 'page';

/** Sites connus : nom de source (provenance) et particularités de leurs données. */
export const SITES = {
  'shop.black-book-editions.fr': { source: 'blackbook', label: 'Black Book Éditions', publisherShop: true },
  'www.philibertnet.com': { source: 'philibert', label: 'Philibert' },
  // GRoG : pas de JSON-LD, lecture propre au site (grog.js) ; usage non commercial admis par ses conditions.
  'www.legrog.org': { source: 'grog', label: 'GRoG', parse: grogPageToFields },
};
export const SITE_LABELS = Object.fromEntries(Object.values(SITES).map(({ source, label }) => [source, label]));

const LANGUAGES = { francais: 'fr', anglais: 'en', allemand: 'de', espagnol: 'es', italien: 'it' };

/** Blocs JSON-LD d'une page HTML, à plat (les tableaux et @graph sont dépliés) ; un bloc illisible est ignoré. */
export function jsonLdBlocks(html) {
  const blocks = [];
  for (const [, body] of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(body);
      for (const block of [data].flat()) blocks.push(...(block?.['@graph'] ?? [block]));
    } catch { /* bloc mal formé : ignoré */ }
  }
  return blocks;
}

const ofType = (blocks, type) => blocks.find((block) => [block?.['@type']].flat().includes(type));
const text = (value) => (typeof value === 'string' ? value : value?.name ?? null);
const firstImage = (image) => [image].flat().map((entry) => (typeof entry === 'string' ? entry : entry?.url)).find(Boolean) ?? null;
const property = (product, label) => [product.additionalProperty ?? []].flat()
  .find((entry) => normalize(entry?.name ?? '') === normalize(label))?.value ?? null;

/** Fil d'Ariane sans la page elle-même : [« Jeux de société », « Par éditeurs », …, « Iello »]. */
const crumbs = (blocks) => [ofType(blocks, 'BreadcrumbList')?.itemListElement ?? []].flat()
  .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  .map((entry) => text(entry.item) && typeof entry.item !== 'string' ? text(entry.item) : entry.name)
  .slice(0, -1);

/** « Blockbusters - Chroniques Oubliées Contemporain 2ème édition » avec la gamme « Chroniques Oubliées Contemporain 2e édition » → « Blockbusters ». */
export function titleWithoutRange(title, range) {
  const cut = title.lastIndexOf(' - ');
  if (!range || cut < 1) return title;
  const tail = normalize(title.slice(cut + 3)).replace(/\d+\s*(e|eme|ere)\b/g, '').replace(/\s+/g, ' ').trim();
  const wanted = normalize(range).replace(/\d+\s*(e|eme|ere)\b/g, '').replace(/\s+/g, ' ').trim();
  return tail && (tail.startsWith(wanted) || wanted.startsWith(tail)) ? title.slice(0, cut).trim() : title;
}

/** HTML d'une page produit → champs meta / ids, ou null sans bloc « Product ». */
export function pageToFields(html, url) {
  const host = new URL(url).hostname;
  const site = SITES[host] ?? {};
  if (site.parse) return site.parse(html, url);
  const blocks = jsonLdBlocks(html);
  const product = ofType(blocks, 'Product') ?? ofType(blocks, 'Book');
  if (!product?.name) return null;

  const code = parseCode(String(product.isbn ?? product.gtin13 ?? product.gtin ?? ''));
  const path = crumbs(blocks);
  // Black Book : le fil d'Ariane se termine par la gamme (« … › Chroniques Oubliées › CO Contemporain 2e édition »).
  const gamme = site.source === 'blackbook' && path.length > 2 ? path.at(-1) : null;
  // Philibert : pas de marque, l'éditeur est la rubrique qui suit « Par éditeurs ».
  const byPublisher = path.findIndex((entry) => normalize(entry) === 'par editeurs');
  const editeur = text(product.brand) ?? text(product.manufacturer) ?? text(product.publisher)
    ?? (byPublisher >= 0 ? path.at(-1) : null);
  const offer = [product.offers].flat()[0];
  const price = Number(offer?.price);

  return {
    meta: {
      titre: titleWithoutRange(product.name.trim(), gamme),
      auteurs: [product.author].flat().map(text).filter(Boolean),
      editeur,
      gamme,
      annee: yearFrom(property(product, 'Année de sortie') ?? product.datePublished ?? product.releaseDate),
      pages: Number(product.numberOfPages) || null,
      langue: LANGUAGES[normalize(property(product, 'Langue') ?? '')] ?? null,
      couvertureUrl: firstImage(product.image),
      // Prix public de l'éditeur seulement (sur sa propre boutique) ; le prix d'un revendeur n'est pas un prix d'origine.
      prixInitial: site.publisherShop && Number.isFinite(price) && offer?.priceCurrency
        ? { montant: price, devise: offer.priceCurrency, source: site.source } : null,
    },
    ids: {
      isbn: code?.kind === 'isbn' ? code.isbn13 : null,
      ean: code && code.kind !== 'isbn' ? code.code : null,
      pageUrl: product.url ?? url,
    },
  };
}

/** Le site de l'adresse est-il lisible par le relais ? */
export const isKnownPage = (url) => {
  try {
    return Boolean(SITES[new URL(url).hostname]);
  } catch {
    return false;
  }
};

/** Lit la page par le relais (adresse saisie dans les Réglages) ; un candidat, ou [] sans fiche produit. */
export async function fromUrl(url, relay) {
  if (!relay) throw new Error('page : adresse du relais à indiquer dans Réglages → Avancé');
  const host = new URL(url).hostname;
  const source = SITES[host]?.source ?? name;
  const label = SITE_LABELS[source] ?? 'Page';
  let html;
  try {
    html = await fetchFrom(label, `${relay}?url=${encodeURIComponent(url)}`, { as: 'text' });
  } catch (error) {
    // Codes du relais (worker/relay.js) : messages plus justes que ceux des API à clé.
    const reasons = {
      400: 'adresse non admise par le relais (seules les pages produit sont lues)',
      403: 'le relais refuse cette origine',
      404: 'page introuvable',
      502: 'le site n\'a pas répondu au relais',
    };
    throw Object.assign(new Error(`${label} : ${reasons[error.status] ?? error.message.replace(/^[^:]+ : /, '')}`), { status: error.status });
  }
  const fields = pageToFields(html, url);
  return fields ? [candidate(source, 0.8, fields)] : [];
}

const webSearch = (query, site) => `https://www.google.com/search?q=${encodeURIComponent(`${query} site:${site}`)}`;

/**
 * Liens pour trouver soi-même la page à lire (nouvel onglet, aucune lecture automatique) :
 * - GRoG : sa recherche `/recherche?q=` (format vérifié en S17) ;
 * - Philibert : sa recherche `/fr/recherche?search_query=` (format lu le 2026-12-20 dans le script du site,
 *   `main-*.js` : `data-url + "?search_query=" + encodeURIComponent(texte)`). Ces pages sont interdites aux robots
 *   (`robots.txt`) : elles ne sont jamais lues par l'application ni par le relais, seulement ouvertes par l'utilisateur ;
 * - Black Book : recherche web limitée au site (sa recherche passe par une API interne, non utilisée).
 * query : titre, gamme ou ISBN.
 */
export function pageSearchLinks(query) {
  const text = String(query ?? '').trim();
  if (!text) return [];
  const isCode = /^[\d-]{10,17}X?$/i.test(text);
  return [
    ...(isCode ? [] : [{ label: 'GRoG', url: `https://www.legrog.org/recherche?q=${encodeURIComponent(text)}` }]),
    { label: 'Philibert', url: `https://www.philibertnet.com/fr/recherche?search_query=${encodeURIComponent(text)}` },
    { label: 'Black Book', url: webSearch(text, 'shop.black-book-editions.fr') },
  ];
}

/**
 * Librairies (livres, BD) : liens pour trouver soi-même la fiche, ouverts dans un nouvel onglet.
 * Recherche web limitée au site : le 2026-12-20, fnac.com (Akamai), decitre.fr et cultura.com (Cloudflare) ont refusé
 * toute lecture automatique, robots.txt compris, par une page anti-robots ; le format de leurs propres pages de recherche
 * n'a donc pas pu être vérifié. Pour la même raison, ces sites ne sont pas lus par le relais.
 */
export const BOOKSHOPS = [
  { label: 'Fnac', site: 'fnac.com' },
  { label: 'Decitre', site: 'decitre.fr' },
  { label: 'Cultura', site: 'cultura.com' },
];

export function bookshopSearchLinks(query) {
  const text = String(query ?? '').trim();
  return text ? BOOKSHOPS.map(({ label, site }) => ({ label, url: webSearch(text, site) })) : [];
}
