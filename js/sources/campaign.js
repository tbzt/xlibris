// Pages de financement participatif (S57) : ce qu'une adresse ou une page copiée par le favori dit d'une campagne.
// Échantillons : docs/samples/page-gameontabletop.html, page-ulule.html (balises Open Graph, relevées le 2026-12-22).
// Kickstarter et Gamefound refusent la lecture automatique (HTTP 403) : leurs pages n'ont pas pu être relevées ; copiées par
// l'utilisateur, elles sont lues par les mêmes balises Open Graph, sans garantie.
// Par le relais (S58), à partir de l'adresse collée : la page de Game On Tabletop, et la fiche du projet dans l'API publique
// d'Ulule (docs/samples/ulule-projet.json), une campagne à la fois. Jamais Kickstarter ni Gamefound.

import { openGraphTag, plain, relayPage } from './productpage.js';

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

// --- Les contreparties (S179) : [{ nom, montant, livraison, texte }], texte : un objet par ligne ---
// Échantillons du 2026-12-31 : docs/samples/ulule-contreparties.json, page-gameontabletop-contreparties.html.

const MONTHS = ['jan', 'fev', 'mar', 'avr', 'mai', 'juin', 'juil', 'aou', 'sep', 'oct', 'nov', 'dec'];
/** « Fev 2027 » → 2027-02 ; null sinon. */
function shortMonth(text) {
  const [, word, year] = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/([a-z]{3,})\.?\s+(20\d\d)/) ?? [];
  const month = word ? MONTHS.findIndex((name) => word.startsWith(name)) : -1;
  return month < 0 ? null : `${year}-${String(month + 1).padStart(2, '0')}`;
}
const withLots = (lots) => (lots.length ? { lots } : {});
/** Un paragraphe ou un point de liste par ligne. */
const linesOfHtml = (html) => String(html ?? '').split(/<\/(?:li|p|div)>|<br[^>]*>/i).map(plain).filter(Boolean).join('\n');

const ululeLots = (project) => (project.rewards ?? []).filter(({ is_hidden, is_archived }) => !is_hidden && !is_archived).map((reward) => ({
  nom: reward.title?.[project.lang] ?? Object.values(reward.title ?? {})[0] ?? 'Contrepartie', montant: Number.isFinite(reward.price) ? reward.price : null, livraison: null,
  texte: linesOfHtml(reward[`description_${project.lang}`] || reward.description_fr || reward.description_en),
})).filter(({ texte }) => texte).sort((a, b) => (a.montant ?? 0) - (b.montant ?? 0));

const tabletopLots = (html) => html.split(/<a class="reward-thumbnail"/).slice(1).map((rest) => {
  const [block] = rest.split('</a>'); // la dernière contrepartie ne va pas jusqu'au bas de la page
  const paragraphs = [...(block.split(/class="reward-title"/)[1] ?? '').matchAll(/<p([^>]*)>([\s\S]*?)<\/p>/g)];
  const amount = plain(block.match(/reward-header"[^>]*>\s*<span>([\s\S]*?)<\/span>/)?.[1] ?? '').match(/(\d[\d\s]*(?:[.,]\d+)?)\s*€/)?.[1];
  return {
    nom: plain(block.match(/class="reward-title">([\s\S]*?)<\/h4>/)?.[1] ?? ''), montant: amount ? Number(amount.replace(/\s/g, '').replace(',', '.')) : null,
    livraison: shortMonth(plain(paragraphs.find(([, attributes]) => /text-right/.test(attributes))?.[2] ?? '')),
    texte: paragraphs.filter(([, attributes]) => !/text-right/.test(attributes)).map(([, , text]) => linesOfHtml(text)).join('\n'),
  };
}).filter(({ nom, texte }) => nom && texte);

/** D'après la page copiée : { lien, titre, editeur, couvertureUrl, source } ; sans titre lisible, ce que dit l'adresse. */
export function campaignFromPage(html, url) {
  const site = siteOf(url);
  const title = openGraphTag(html, 'og:title');
  if (!site || !title) return campaignFromUrl(url);
  const [, titre = title, editeur = null] = title.match(site.owner ?? /$^/) ?? [];
  return { lien: bare(url), titre, editeur, couvertureUrl: openGraphTag(html, 'og:image'), source: site.source, ...withLots(site.source === 'gameontabletop' ? tabletopLots(html) : []) };
}

/** Fiche d'un projet Ulule (API) → comme campaignFromPage, avec le mois de livraison annoncé ; null sans titre. */
export function campaignFromUlule(project, url) {
  const titre = [project[`name_${project.lang}`], project.name_fr, project.name_en].find(Boolean);
  if (!titre) return null;
  return {
    lien: bare(url), titre, editeur: project.owner?.name || null, couvertureUrl: project.main_image?.full ?? project.image ?? null,
    livraison: /^\d{4}-(0[1-9]|1[0-2])$/.test(project.date_delivery ?? '') ? project.date_delivery : null, source: 'ulule', ...withLots(ululeLots(project)),
  };
}

/** Adresse que le relais peut lire pour cette campagne ; null pour les sites qui refusent la lecture automatique. */
export function campaignTarget(url) {
  const site = siteOf(url);
  const { pathname } = new URL(url);
  const slug = pathname.match(site?.slug ?? /$^/)?.[1];
  if (site?.source === 'gameontabletop' && slug) return `https://www.gameontabletop.com${pathname}`;
  return site?.source === 'ulule' && /^[a-z0-9-]+$/.test(slug ?? '') ? `https://api.ulule.com/v1/projects/${slug}` : null;
}

/** Lit la campagne par le relais ; lève une erreur lisible. */
export async function readCampaign(url, relay) {
  const { source, label } = siteOf(url);
  const text = await relayPage(campaignTarget(url), relay, label, {
    400: 'votre relais ne connaît pas encore ce site, il faut le redéployer (worker/README.md)', 404: 'souscription introuvable',
  });
  if (source !== 'ulule') return campaignFromPage(text, url);
  let project = null;
  try {
    project = JSON.parse(text);
  } catch { /* réponse inattendue : dite ci-dessous */ }
  const found = project && campaignFromUlule(project, url);
  if (!found) throw new Error(`${label} : la réponse reçue n'est pas une fiche de projet`);
  return found;
}
