// Relais de lecture de pages publiques — Cloudflare Worker (exception de CLAUDE.md, décidée le 2026-12-20, S17).
// Déploiement : voir worker/README.md. Rien d'autre que ce fichier n'est nécessaire (pas de dépendance).
//
// Ce que fait le relais : GET https://<relais>/?url=<adresse encodée> → le HTML de la page, avec l'en-tête CORS
// qui permet à l'application de le lire. Ce qu'il refuse : une autre méthode que GET, une origine autre que
// l'application, un site ou un chemin hors de la liste ci-dessous. Il ne transmet ni cookie ni en-tête du
// navigateur, ne garde aucun journal applicatif et met les pages en cache un jour (une page n'est demandée
// au site qu'une fois par jour au plus, quel que soit le nombre d'essais).

const APP_ORIGINS = ['https://tbzt.github.io'];
// Développement local (serveur du dépôt sur l'ordinateur) : http://localhost:<port> et http://127.0.0.1:<port>.
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Sites admis et chemins lisibles. Les chemins interdits par le robots.txt de chaque site sont exclus (relevé du
 * 2026-12-20) : Philibert interdit ses pages de recherche, Black Book et le GRoG n'interdisent rien aux robots
 * génériques. GRoG : usage non commercial admis par ses conditions (lues par l'utilisateur le 2026-12-20) ;
 * pages des jeux et recherche.
 * Pages de gamme de Philibert (S55, relevé du 2026-12-22) : « /fr/943-appel-de-cthulhu », et leur suite « ?p=2 » ; aucun
 * autre paramètre (tris, filtres et recherches sont interdits par le robots.txt, la pagination ne l'est pas).
 * Financements participatifs (S58, approuvés par l'utilisateur et relevés le 2026-12-22) : une page de campagne de Game On
 * Tabletop, permise par son robots.txt ; pour Ulule, jamais ses pages (ses conditions réservent sa base), mais la fiche
 * d'un projet dans son API publique, dont la documentation ouvre la lecture sans compte ; ni recherche ni liste.
 */
const SITES = {
  'shop.black-book-editions.fr': { allow: /^\/produit\// },
  'www.philibertnet.com': { allow: /^\/fr\/(?:[^?]+\.html|\d+-[^/?.]+(?:\?p=\d{1,2})?)$/, deny: /recherche|search/i },
  'www.gameontabletop.com': { allow: /^\/cf\d+\/[^/?]+\.html$/ },
  'api.ulule.com': { allow: /^\/v1\/projects\/[a-z0-9-]+$/ },
  'www.legrog.org': { allow: /^\/(jeux|recherche)(\/|\?|$)/ },
  // S175 (demandés par l'utilisateur, robots.txt relevés le 2026-12-31) : une série ou un album, et l'index d'une lettre ; ni recherche, ni membres.
  'www.bedetheque.com': { allow: /^\/(?:serie-\d+-BD-[^/?]*\.html|BD-[^/?]+-\d+\.html|bandes_dessinees_[A-Z0]\.html)$/ },
  'www.senscritique.com': { allow: /^\/(?:film|serie|livre|bd|jeuvideo|album)\/[^/?]+\/\d+$/ },
  'letterboxd.com': { allow: /^\/film\/[a-z0-9-]+\/$/ },
};

const USER_AGENT = 'xlibris-relay/1.0 (+https://tbzt.github.io/xlibris/ ; bibliotheque personnelle, une page a la fois)';
const MAX_BYTES = 6 * 1024 * 1024; // l'index d'une lettre de la Bédéthèque approche 3 Mo
const CACHE_SECONDS = 24 * 60 * 60;

const corsHeaders = (origin) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'GET',
  Vary: 'Origin',
});

const reply = (status, text, origin, extra = {}) => new Response(text, {
  status,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', ...(origin ? corsHeaders(origin) : {}), ...extra },
});

/** Adresse demandée, si elle est admise ; sinon un message de refus. */
export function checkTarget(raw) {
  let target;
  try {
    target = new URL(raw);
  } catch {
    return { error: 'adresse illisible' };
  }
  const site = SITES[target.hostname];
  if (target.protocol !== 'https:' || !site) return { error: `site non admis : ${target.hostname}` };
  const path = target.pathname + target.search;
  if (!site.allow.test(path) || site.deny?.test(path)) return { error: 'chemin non admis pour ce site' };
  target.hash = '';
  return { url: target.toString() };
}

export const allowedOrigin = (origin) => (origin && (APP_ORIGINS.includes(origin) || DEV_ORIGIN.test(origin)) ? origin : null);

export default {
  async fetch(request) {
    const origin = allowedOrigin(request.headers.get('Origin'));
    if (!origin) return reply(403, 'origine non admise', null);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (request.method !== 'GET') return reply(405, 'GET uniquement', origin);

    const { url, error } = checkTarget(new URL(request.url).searchParams.get('url') ?? '');
    if (error) return reply(400, error, origin);

    let upstream;
    try {
      upstream = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html', 'Accept-Language': 'fr' },
        redirect: 'follow',
        cf: { cacheEverything: true, cacheTtl: CACHE_SECONDS },
      });
    } catch {
      return reply(502, 'site injoignable', origin);
    }
    // Une redirection ne doit pas faire sortir de la liste.
    if (upstream.url && checkTarget(upstream.url).error) return reply(502, 'redirection hors des sites admis', origin);
    // Refus du site (contrôle anti-robot, trop de demandes) : dit tel quel, pour que l'application s'arrête au lieu d'insister.
    if ([401, 403, 429].includes(upstream.status)) return reply(429, `le site refuse (${upstream.status})`, origin);
    if (!upstream.ok) return reply(upstream.status === 404 ? 404 : 502, `le site a répondu ${upstream.status}`, origin);
    const length = Number(upstream.headers.get('Content-Length') ?? 0);
    if (length > MAX_BYTES) return reply(502, 'page trop volumineuse', origin);
    const body = await upstream.text();
    if (body.length > MAX_BYTES) return reply(502, 'page trop volumineuse', origin);
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': `public, max-age=${CACHE_SECONDS}`,
        'X-Relay-Url': url,
        'Access-Control-Expose-Headers': 'X-Relay-Url',
        ...corsHeaders(origin),
      },
    });
  },
};
