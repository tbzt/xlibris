// Pages de financement participatif (S57) : ce qu'une adresse ou une page copiée par le favori dit d'une campagne.
// Échantillons : docs/samples/page-gameontabletop.html, page-ulule.html (balises Open Graph, relevées le 2026-12-22).
// Kickstarter et Gamefound refusent la lecture automatique (HTTP 403) : leurs pages n'ont pas pu être relevées ; copiées par
// l'utilisateur, elles sont lues par les mêmes balises Open Graph, sans garantie. Aucune de ces pages n'est lue par le relais.

import { openGraphTag } from './productpage.js';

const SITES = [
  // Titre : « Nouvelles Fables (Les XII Singes) », le porteur du projet entre parenthèses (quatre pages relevées).
  { source: 'gameontabletop', label: 'Game On Tabletop', host: /(^|\.)gameontabletop\.com$/, slug: /^\/cf\d+\/([^/]+)\.html/, owner: /^(.+?)\s+\(([^()]+)\)$/ },
  { source: 'ulule', label: 'Ulule', host: /(^|\.)ulule\.com$/, slug: /^\/([^/]+)\/?/ },
  { source: 'kickstarter', label: 'Kickstarter', host: /(^|\.)kickstarter\.com$/, slug: /^\/projects\/[^/]+\/([^/]+)/ },
  { source: 'gamefound', label: 'Gamefound', host: /(^|\.)gamefound\.com$/, slug: /\/projects\/[^/]+\/([^/]+)/ },
];
export const CAMPAIGN_LABELS = Object.fromEntries(SITES.map(({ source, label }) => [source, label]));

const siteOf = (url) => {
  try {
    const { hostname } = new URL(url);
    return SITES.find(({ host }) => host.test(hostname)) ?? null;
  } catch {
    return null;
  }
};

export const isCampaignPage = (url) => Boolean(siteOf(url));

/** Adresse sans ses paramètres de suivi (« ?ref=… »). */
const bare = (url) => {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
};

/**
 * D'après l'adresse seule : { lien, titre, source: null }. Le titre vient des mots de l'adresse (« l-avenement » → « L'avenement ») : une
 * amorce à corriger, jamais une donnée de la source.
 */
export function campaignFromUrl(url) {
  const site = siteOf(url);
  const slug = decodeURIComponent(new URL(url).pathname).match(site?.slug ?? /$^/)?.[1] ?? '';
  const words = slug.replace(/[-_]+/g, ' ').trim().replace(/\b([cdjlmnst]|qu) (?=[aeiouyh])/gi, '$1\'');
  return { lien: site ? bare(url) : url, titre: words.charAt(0).toUpperCase() + words.slice(1), source: null };
}

/** D'après la page copiée : { lien, titre, editeur, couvertureUrl, source } ; sans titre lisible, ce que dit l'adresse. */
export function campaignFromPage(html, url) {
  const site = siteOf(url);
  const title = openGraphTag(html, 'og:title');
  if (!site || !title) return campaignFromUrl(url);
  const [, titre = title, editeur = null] = title.match(site.owner ?? /$^/) ?? [];
  return { lien: bare(url), titre, editeur, couvertureUrl: openGraphTag(html, 'og:image'), source: site.source };
}
