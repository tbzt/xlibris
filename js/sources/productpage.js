// Page produit d'une boutique (adresse collée par l'utilisateur), lue par le relais de lecture (CLAUDE.md, S17).
// Lit les données schema.org « Product » et « BreadcrumbList » (JSON-LD) que les boutiques publient pour les
// moteurs de recherche. Échantillons : docs/samples/page-blackbook.html, page-philibert.html, page-philibert-jdr.html.
// Philibert (S34) : sa « Fiche technique » complète le JSON-LD, très court. Lignes relevées le 2026-12-20 sur cinq pages
// de JdR (échantillons page-philibert-jdr*.html) : Création, Illustrations, Editeur, Genre, Langue(s), Nombre de pages,
// Système de Jeu, Couverture, ISBN, EAN, Pays de Provenance. Aucune ne donne de date de sortie : pas d'année.
// Jeux de société (S35, quatre pages relevées le 2026-12-20, échantillon page-philibert-jeu.html) : Thème, Mécanisme
// dans la fiche technique ; âge, durée et joueurs dans un bandeau à part (« product-top-features »).
// Une seule page, choisie par l'utilisateur : pas de recherche ni de parcours du site.

import { genreFromLabels } from '../genre.js';
import { bestCover } from '../cover-url.js';
import { philibertTopFeatures } from '../games.js';
import { parseCode } from '../isbn.js';
import { normalize } from '../search.js';
import { isShelf, rangeOfPath } from '../tidy.js';
import { candidate, fetchFrom, htmlToText, innerDiv, yearFrom } from './common.js';
import { bedethequePageToFields } from './bedetheque.js';
import { grogPageToFields } from './grog.js';
import { workToFields } from './works-pages.js';
import { parseClip } from '../pageclip.js';

export const name = 'page';

/** Sites connus : nom de source (provenance) et particularités de leurs données. */
export const SITES = {
  'shop.black-book-editions.fr': { source: 'blackbook', label: 'Black Book Éditions', publisherShop: true },
  'www.philibertnet.com': { source: 'philibert', label: 'Philibert' },
  // GRoG : pas de JSON-LD, lecture propre au site (grog.js) ; usage non commercial admis par ses conditions.
  'www.legrog.org': { source: 'grog', label: 'GRoG', parse: grogPageToFields },
  // S175 : albums de BD et comics ; films, séries, livres, jeux vidéo, disques.
  'www.bedetheque.com': { source: 'bedetheque', label: 'Bédéthèque', parse: bedethequePageToFields },
  'www.senscritique.com': { source: 'senscritique', label: 'SensCritique', parse: (html, url) => workToFields(jsonLdBlocks(html), url) },
  'letterboxd.com': { source: 'letterboxd', label: 'Letterboxd', parse: (html, url) => workToFields(jsonLdBlocks(html), url) },
};
export const SITE_LABELS = Object.fromEntries(Object.values(SITES).map(({ source, label }) => [source, label]));
/** Le nom du site d'une adresse que l'application sait lire. */
export const siteLabelOf = (url) => SITES[new URL(url).hostname]?.label ?? 'gardée';

const LANGUAGES = { francais: 'fr', anglais: 'en', allemand: 'de', espagnol: 'es', italien: 'it' };

/** Blocs JSON-LD d'une page HTML, à plat (les tableaux et @graph sont dépliés) ; un bloc illisible est ignoré. */
export function jsonLdBlocks(html) {
  const blocks = [];
  for (const [, body] of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(body.replace(/^\s*\/\*.*?\*\//, '').replace(/\/\*[^"]*?\*\/\s*$/, '')); // Letterboxd l'entoure de commentaires CDATA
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

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&([a-z]+);/gi, (match, entity) => ENTITIES[entity.toLowerCase()] ?? match);
export const plain = (html) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/**
 * « Fiche technique » de Philibert : { libellé normalisé: [valeurs] }, première occurrence de chaque ligne
 * (la fiche est répétée plus bas dans la page). Lignes vues le 2026-12-20 : Création, Langue(s), Couverture, ISBN, EAN, Editeur.
 */
export function featureRows(html) {
  const rows = {};
  for (const [, item] of html.matchAll(/<li class="product-features__item[^"]*">([\s\S]*?)<\/li>/g)) {
    const label = item.match(/product-features__name[^>]*>([^<]*)</)?.[1];
    if (!label) continue;
    const key = normalize(plain(label)).replace(/\(s\)$/, '').trim();
    const values = [...item.matchAll(/product-features__value[^>]*>([\s\S]*?)<\/(?:a|span)>/g)].map(([, value]) => plain(value)).filter(Boolean);
    if (!(key in rows) && values.length) rows[key] = values;
  }
  return rows;
}

/** Description longue de Philibert (bloc « Description »), en texte ; à défaut, celle du JSON-LD. */
function longDescription(html, product) {
  const block = html.indexOf('product-description__content');
  const start = block >= 0 ? html.indexOf('<div class="cms-content"', block) : -1;
  return htmlToText(start >= 0 ? innerDiv(html, start) : null) ?? htmlToText(product.description);
}

/** Libellés du bandeau de Philibert : « à partir de 10 ans », « 30mn à 1h », « 2 à 4 joueurs »… */
const topFeatures = (html) => [...html.matchAll(/product-top-features__item-label[^>]*>([^<]*)</g)].map(([, label]) => plain(label)).filter(Boolean);

/** Fil d'Ariane sans la page elle-même : [« Jeux de société », « Par éditeurs », …, « Iello »]. */
const crumbs = (blocks) => [ofType(blocks, 'BreadcrumbList')?.itemListElement ?? []].flat()
  .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  .map((entry) => decode(text(entry.item) && typeof entry.item !== 'string' ? text(entry.item) : entry.name))
  .slice(0, -1);

/** « Blockbusters - Chroniques Oubliées Contemporain 2ème édition » avec la gamme « Chroniques Oubliées Contemporain 2e édition » → « Blockbusters ». */
export function titleWithoutRange(title, range) {
  const cut = title.lastIndexOf(' - ');
  if (!range || cut < 1) return title;
  const tail = normalize(title.slice(cut + 3)).replace(/\d+\s*(e|eme|ere)\b/g, '').replace(/\s+/g, ' ').trim();
  const wanted = normalize(range).replace(/\d+\s*(e|eme|ere)\b/g, '').replace(/\s+/g, ' ').trim();
  return tail && (tail.startsWith(wanted) || wanted.startsWith(tail)) ? title.slice(0, cut).trim() : title;
}

/**
 * « Les Chroniques de l’Étrange - Livre de base », rubrique « Les Chroniques de l'étrange » →
 * { gamme: « Les Chroniques de l’Étrange », titre: idem, sousTitre: « Livre de base » } (convention des gammes : le dos
 * montre le sous-titre). Sans gamme reconnue en tête du nom : la rubrique devient la gamme, le nom reste le titre.
 */
export function rangeAndTitle(name, crumb) {
  // Article en tête ignoré : « L'Appel de Cthulhu - … » sous la rubrique « Appel de Cthulhu ».
  const key = (text) => normalize(text ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:l|la|le|les) /, '');
  const same = (a, b) => key(a) === key(b);
  const cut = name.indexOf(' - ');
  if (cut > 0 && same(name.slice(0, cut), crumb)) {
    const range = name.slice(0, cut).trim();
    return { gamme: range, titre: range, sousTitre: name.slice(cut + 3).trim() || null };
  }
  return { gamme: isShelf(crumb) ? null : crumb?.trim() || null, titre: name, sousTitre: null }; // S181 : « Initiation au Jeu de Rôle » est un rayon
}

/** HTML d'une page produit → champs meta / ids, ou null sans bloc « Product ». */
export function pageToFields(html, url) {
  const host = new URL(url).hostname;
  const site = SITES[host] ?? {};
  if (site.parse) return site.parse(html, url);
  const blocks = jsonLdBlocks(html);
  const product = ofType(blocks, 'Product') ?? ofType(blocks, 'Book');
  if (!product?.name) return openGraphFields(html, url);

  const path = crumbs(blocks);
  // Black Book : le fil d'Ariane se termine par la gamme (« … › Chroniques Oubliées › CO Contemporain 2e édition »).
  // S181 : « … › Gamme › Campagnes », la dernière rubrique n'est qu'un rayon de la boutique.
  const { gamme = null, edition = null } = site.source === 'blackbook' && path.length > 2 ? rangeOfPath(path) : {};
  // Philibert : pas de marque, l'éditeur est la rubrique qui suit « Par éditeurs ».
  const byPublisher = path.findIndex((entry) => normalize(entry) === 'par editeurs');
  const editeur = text(product.brand) ?? text(product.manufacturer) ?? text(product.publisher)
    ?? (byPublisher >= 0 ? path.at(-1) : null);
  const offer = [product.offers].flat()[0];
  const price = Number(offer?.price);
  const rows = featureRows(html);
  const row = (label) => rows[label]?.[0] ?? null;
  // Philibert, jeux de rôle : le fil d'Ariane finit par la gamme ; le nom du produit est « Gamme - Titre ».
  const roleplaying = site.source === 'philibert' && normalize(path[0] ?? '') === 'jeux de role';
  const boardGame = site.source === 'philibert' && normalize(path[0] ?? '') === 'jeux de societe'; // S35
  const play = site.source === 'philibert' ? philibertTopFeatures(topFeatures(html)) : {};
  const named = roleplaying ? rangeAndTitle(decode(product.name).trim(), path.at(-1)) : null;
  const creators = [product.author].flat().map(text).filter(Boolean).concat(rows.creation ?? []).filter((v, i, all) => all.indexOf(v) === i);
  const code = parseCode(String(product.isbn ?? product.gtin13 ?? product.gtin ?? row('isbn') ?? row('ean') ?? ''));

  return {
    ...(roleplaying ? { type: 'jdr' } : boardGame ? { type: 'jeu' } : {}),
    meta: {
      titre: named?.titre ?? titleWithoutRange(decode(product.name).trim(), gamme),
      sousTitre: named?.sousTitre ?? null,
      auteurs: creators,
      // S152 : la ligne « Illustrations » de Philibert.
      contributions: rows.illustrations ? [...creators.map((nom) => ({ nom, role: boardGame ? 'concepteur' : 'auteur' })), ...rows.illustrations.map((nom) => ({ nom, role: 'illustrateur' }))] : null,
      editeur: row('editeur') ?? editeur,
      gamme: named?.gamme ?? gamme,
      ...(edition ? { edition } : {}),
      annee: yearFrom(property(product, 'Année de sortie') ?? row('annee de sortie') ?? row('date de sortie') ?? product.datePublished ?? product.releaseDate),
      pages: Number(product.numberOfPages) || Number(String(row('nombre de pages') ?? '').match(/\d+/)?.[0]) || null,
      // S118 : plusieurs genres → un genre et des styles ; un jeu de société garde le sien tel quel.
      ...(boardGame ? { genre: row('genre') ?? row('theme') } : genreFromLabels(rows.genre ?? rows.theme)),
      systeme: row('systeme de jeu'),
      mecanismes: rows.mecanisme ?? null,
      joueursMin: play.joueursMin ?? null,
      joueursMax: play.joueursMax ?? null,
      dureeMin: play.dureeMin ?? null,
      dureeMax: play.dureeMax ?? null,
      ageMin: play.ageMin ?? null,
      langue: LANGUAGES[normalize(property(product, 'Langue') ?? row('langue') ?? '')] ?? null,
      couvertureUrl: bestCover(firstImage(product.image)),
      // Prix : celui de la boutique de l'éditeur (Black Book) ; chez Philibert (S34, demandé par l'utilisateur), le prix
      // de vente du jour, qui pour un livre neuf suit le prix public (loi du 10 août 1981 sur le prix du livre).
      prixInitial: (site.publisherShop || site.source === 'philibert') && Number.isFinite(price) && price > 0 && offer?.priceCurrency
        ? { montant: price, devise: offer.priceCurrency, source: site.source } : null,
    },
    // Description de l'ouvrage, gardée en note de la fiche (S34).
    notes: site.source === 'philibert' ? longDescription(html, product) : htmlToText(product.description),
    ids: {
      isbn: code?.kind === 'isbn' ? code.isbn13 : null,
      ean: code && code.kind !== 'isbn' ? code.code : null,
      pageUrl: product.url ?? url,
    },
  };
}

/** Contenu d'une balise meta (Open Graph) ; null si absente. L'apostrophe est admise entre guillemets doubles (S57). */
export function openGraphTag(html, property) {
  for (const [meta] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (new RegExp(`\\b(?:property|name)=["']${property}["']`, 'i').test(meta)) {
      const [, , content] = meta.match(/\bcontent=(["'])([\s\S]*?)\1/i) ?? [];
      if (content?.trim()) return decode(content).trim();
    }
  }
  return null;
}

/**
 * Dernier recours pour une page sans JSON-LD (S36, fiche copiée d'un site quelconque) : balises Open Graph d'un livre
 * ou d'un produit (og:type book/product, ou book:isbn) → titre, couverture, ISBN. Autre page : null.
 */
export function openGraphFields(html, url) {
  const tag = (property) => openGraphTag(html, property);
  const type = tag('og:type') ?? '';
  const code = parseCode(tag('book:isbn') ?? '');
  const titre = tag('og:title');
  if (!titre || !(/book|product/i.test(type) || code)) return null;
  return {
    meta: { titre, couvertureUrl: tag('og:image') },
    ids: { isbn: code?.kind === 'isbn' ? code.isbn13 : null, ean: code && code.kind !== 'isbn' ? code.code : null, pageUrl: tag('og:url') ?? url },
  };
}

/**
 * Fiche copiée par le favori « Copier la fiche » (S36, js/pageclip.js) : même lecture qu'une page reçue du relais,
 * pour tout site (analyse propre au GRoG, JSON-LD d'un livre ou d'un produit, sinon Open Graph).
 */
const OLD_FAVORITE = 'Sans sa couverture : le GRoG ne la montre pas ailleurs que chez lui. Refaites le favori « Copier la fiche » (Menu → Avancé), qui l\'emporte maintenant.';
export function fromClip(text) {
  const { url, html, image } = parseClip(text);
  const source = SITES[new URL(url).hostname]?.source ?? name;
  const label = SITE_LABELS[source] ?? 'Page';
  const fields = pageToFields(html, url);
  // Couverture jointe (1.65.1) : une photo de la fiche, à la place d'une adresse que le site ne sert peut-être pas ailleurs que chez lui.
  if (fields && image) return [{ ...candidate(source, 0.8, { ...fields, meta: { ...fields.meta, couvertureUrl: null } }), photo: image }];
  if (fields) return [{ ...candidate(source, 0.8, fields), ...(source === 'grog' ? { rappel: OLD_FAVORITE } : {}) }];
  throw new Error(`${label} : ${receivedPage(html)}`);
}

/** Le site de l'adresse est-il lisible par le relais ? */
export const isKnownPage = (url) => {
  try {
    return Boolean(SITES[new URL(url).hostname]);
  } catch {
    return false;
  }
};

/** HTML d'une page lue par le relais ; erreur lisible sinon. reasons : messages propres à la page demandée, par code. */
export async function relayPage(url, relay, label, reasons = {}) {
  if (!relay) throw new Error('page : adresse du relais à indiquer dans Menu → Avancé');
  try {
    return await fetchFrom(label, `${relay}?url=${encodeURIComponent(url)}`, { as: 'text' });
  } catch (error) {
    // Codes du relais (worker/relay.js) : messages plus justes que ceux des API à clé.
    const known = {
      400: 'adresse non admise par le relais (seules les pages produit sont lues)',
      403: 'le relais refuse cette origine',
      404: 'page introuvable',
      429: 'le site refuse les demandes pour l\'instant ; réessayez demain',
      502: 'le site n\'a pas répondu au relais',
      ...reasons,
    };
    throw Object.assign(new Error(`${label} : ${known[error.status] ?? error.message.replace(/^[^:]+ : /, '')}`), { status: error.status });
  }
}

/** Lit la page par le relais (adresse saisie dans les Réglages) ; un candidat, ou [] sans fiche produit. */
export async function fromUrl(url, relay) {
  const source = SITES[new URL(url).hostname]?.source ?? name;
  const label = SITE_LABELS[source] ?? 'Page';
  const html = await relayPage(url, relay, label);
  const fields = pageToFields(html, url);
  if (fields) return [candidate(source, 0.8, fields)];
  throw Object.assign(new Error(`${label} : ${receivedPage(html)}`), { status: 200 });
}

/**
 * Ce que le relais a reçu quand ce n'est pas une fiche (S36) : titre de la page et type Open Graph, pour distinguer
 * une page de vérification anti-robots, une page de gamme ou une fiche au balisage changé.
 */
export function receivedPage(html) {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim();
  const type = html.match(/<meta\b[^>]*property="og:type"[^>]*content="([^"]*)"/i)?.[1]
    ?? html.match(/<meta\b[^>]*content="([^"]*)"[^>]*property="og:type"/i)?.[1];
  const guard = /just a moment|attention required|cloudflare|captcha|access denied|forbidden|vérification/i.test(`${title} ${html.slice(0, 4000)}`);
  const what = [title ? `« ${title.slice(0, 80)} »` : 'sans titre', type ? `type ${type}` : 'sans type Open Graph', `${Math.round(html.length / 1024)} Ko`].join(', ');
  return guard
    ? `le site a renvoyé une page de vérification anti-robots au relais (${what}) au lieu de la fiche`
    : `la page reçue n'est pas une fiche d'ouvrage reconnue (${what})`;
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

/** Où chercher soi-même la page d'une œuvre que le relais sait lire (S175) ; recherche web limitée au site, nouvel onglet. */
export function workSearchLinks(query, type) {
  const text = String(query ?? '').trim();
  const sites = [
    ['bd', 'comics', 'manga'].includes(type) && ['Bédéthèque', 'bedetheque.com'],
    ['film', 'serie', 'docu', 'spectacle', 'livre', 'bd', 'comics', 'manga', 'jeuvideo', 'album', 'single', 'compilation', 'bo'].includes(type) && ['SensCritique', 'senscritique.com'],
    ['film', 'serie', 'docu', 'spectacle'].includes(type) && ['Letterboxd', 'letterboxd.com/film'],
  ].filter(Boolean);
  return text ? sites.map(([label, site]) => ({ label, url: webSearch(text, site) })) : [];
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
