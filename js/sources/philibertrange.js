// Page de gamme de Philibert (S55), lue par le relais (CLAUDE.md) : une page par geste de l'utilisateur.
// Échantillons du 2026-12-22 : docs/samples/page-philibert-gamme.html (29 articles, une page), page-philibert-gamme-p1.html
// (48 articles par page, suite en « ?p=2 », que le robots.txt n'interdit pas ; il interdit les recherches, tris et filtres).
// Lu : la liste « view_item_list » que la page publie pour la mesure d'audience (nom, éditeur, prix, rubriques) et les liens
// des articles, qui portent le code-barres. Ni description ni image : ce sont des œuvres protégées (mentions légales du site).

import { parseCode } from '../isbn.js';
import { decodeEntities } from './common.js';
import { jsonLdBlocks, relayPage } from './productpage.js';
import { nameKey, splitName } from '../ranges.js';

const HOST = 'www.philibertnet.com';
const RANGE_PATH = /^\/fr\/\d+-[^/?.]+$/;
const LABEL = 'Philibert';

/** Adresse d'une page de gamme (« /fr/943-appel-de-cthulhu », « ?p=2 »), sans autre paramètre ; null sinon. */
export function rangeUrl(address) {
  try {
    const url = new URL(address);
    if (url.hostname !== HOST || !RANGE_PATH.test(url.pathname)) return null;
    const page = Number(url.searchParams.get('p')) || 1;
    return `https://${HOST}${url.pathname}${page > 1 ? `?p=${page}` : ''}`;
  } catch {
    return null;
  }
}

/** Adresse d'une page produit de Philibert ? */
export function isProductUrl(address) {
  try {
    const url = new URL(address);
    return url.hostname === HOST && /^\/fr\/.+\.html$/.test(url.pathname);
  } catch {
    return false;
  }
}

/** Objet JSON qui commence à start dans text, accolades équilibrées (les chaînes sont sautées) ; null s'il est tronqué. */
function objectAt(text, start) {
  let depth = 0;
  let quoted = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '\\') index += 1;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (!depth) return JSON.parse(text.slice(start, index + 1));
    }
  }
  return null;
}

const accessory = (name, categories) => /^set de\b.*\bdés\b|^(set de )?dés\b/i.test(name) || categories.some((category) => /\bdés\b/i.test(category));

/** HTML d'une page de gamme → { nom, volumes, suite } ; null si ce n'en est pas une. Les occasions (doublons) sont écartées. */
export function parseRangePage(html) {
  const event = html.indexOf('"event":"view_item_list"');
  const list = event < 0 ? null : objectAt(html, html.lastIndexOf('{', event))?.ecommerce;
  if (!Array.isArray(list?.items) || !/^category_\d+$/.test(list.item_list_id ?? '')) return null;
  const nom = list.item_list_name.trim();
  const links = new Map([...html.matchAll(/product-card__title[^>]*\bhref="([^"]+)"/g)].map(([, href]) => [href.match(/\/(\d+)-[^/]*$/)?.[1], decodeEntities(href)]));
  const volumes = list.items.flatMap((entry) => {
    const name = String(entry.item_name ?? '').trim();
    const categories = Object.entries(entry).filter(([key]) => key.startsWith('item_category')).map(([, value]) => String(value));
    if (!name || categories.includes('Occasions')) return [];
    const href = links.get(String(entry.item_id));
    const digits = href?.match(/-(\d{13})\.html$/)?.[1];
    // Un code commençant par 2 est interne à la boutique : il ne désigne l'ouvrage nulle part ailleurs.
    const code = digits && !digits.startsWith('2') ? parseCode(digits) : null;
    const own = splitName(name, nom);
    const known = own.ligne && accessory(own.titre, []);
    return [{
      ...own,
      editeur: entry.item_brand || null,
      prix: Number(entry.price) > 0 && entry.currency === 'EUR' ? Number(entry.price) : null,
      isbn: code?.kind === 'isbn' ? code.isbn13 : null,
      ean: code && code.kind !== 'isbn' ? code.code : null,
      accessoire: known || accessory(name, categories) || null,
      url: href ? new URL(href, `https://${HOST}`).toString() : null,
    }];
  });
  const next = html.match(/<link rel="next" href="([^"]+)"/)?.[1];
  return { nom, volumes, suite: next ? rangeUrl(decodeEntities(next)) : null };
}

/** Gamme d'une page produit, d'après son fil d'Ariane : { nom, url }, ou null. */
export function rangeOfProduct(html) {
  const list = jsonLdBlocks(html).find((block) => block?.['@type'] === 'BreadcrumbList')?.itemListElement ?? [];
  const crumbs = [list].flat().sort((a, b) => a.position - b.position).slice(0, -1);
  if (nameKey(crumbs[0]?.name) !== 'jeux de role' || crumbs.length < 2) return null;
  const last = crumbs.at(-1);
  const url = rangeUrl(typeof last.item === 'string' ? last.item : last.item?.['@id']);
  return url ? { nom: decodeEntities(last.name), url } : null;
}

const page = (url, relay) => relayPage(url, relay, LABEL, {
  400: 'votre relais ne connaît pas encore les pages de gamme : republiez-le avec le fichier worker/relay.js actuel',
});

/** Lit une page de gamme par le relais ; erreur lisible si la page n'en est pas une, ou si elle est trop générale. */
export async function readRangePage(address, relay) {
  const url = rangeUrl(address);
  if (!url) throw new Error(`${LABEL} : adresse d'une page de gamme attendue (philibertnet.com/fr/numéro-nom)`);
  const parsed = parseRangePage(await page(url, relay));
  if (!parsed) throw new Error(`${LABEL} : aucune liste d'articles reconnue sur cette page`);
  if (['jeux de role', 'jeux de societe', 'univers'].includes(nameKey(parsed.nom))) throw new Error(`${LABEL} : « ${parsed.nom} » est un rayon entier, pas une gamme`);
  return { ...parsed, url };
}

/** Cherche la gamme d'un ouvrage d'après sa page produit : { nom, url }, ou null. */
export const findRangeOfProduct = async (address, relay) => rangeOfProduct(await page(address, relay));
