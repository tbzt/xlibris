// Outils partagés par les adaptateurs de sources.

const TIMEOUT_MS = 12000;

/** Requête GET avec délai maximal ; lève une erreur lisible. */
export async function fetchFrom(source, url, { as = 'json', method = 'GET', headers } = {}) {
  let response;
  try {
    response = await fetch(url, { method, headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    const reason = error.name === 'TimeoutError' ? 'délai dépassé'
      : `réseau indisponible ou appel refusé${headers?.Authorization ? ' (jeton invalide ?)' : ' (CORS)'}`;
    throw new Error(`${source} : ${reason}`);
  }
  if (method === 'HEAD') return response;
  const fail = (message) => Object.assign(new Error(`${source} : ${message}`), { status: response.status });
  if (response.status === 429) throw fail('quota de requêtes dépassé');
  if (response.status === 503) throw fail('service saturé, réessayez dans un instant');
  if (response.status === 400 || response.status === 403) throw fail(`clé refusée ou API non activée (HTTP ${response.status})`);
  if (!response.ok) throw fail(`réponse HTTP ${response.status}`);
  return as === 'text' ? response.text() : response.json();
}

const IMAGE_TIMEOUT_MS = 5000;

/**
 * L'adresse si elle rend bien une image, sinon null (S51). Pour les services qui refusent HEAD ou répondent une page
 * d'erreur ; une image lente ou absente ne retarde pas la fiche au-delà du délai, et ne la fait jamais échouer.
 */
export async function imageAt(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
    return response.ok && response.headers.get('Content-Type')?.startsWith('image/') ? url : null;
  } catch {
    return null;
  }
}

/** Retire les valeurs vides (null, '', [], objets vides), récursivement ; normalise les textes. */
export function compact(value) {
  if (Array.isArray(value)) {
    const items = value.map(compact).filter((item) => item !== undefined);
    return items.length ? items : undefined;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([key, item]) => [key, compact(item)]).filter(([, item]) => item !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  if (value === null || value === '' || Number.isNaN(value)) return undefined;
  // NFC : Open Library envoie des accents décomposés (« e » + accent combinant), invisibles mais gênants pour comparer.
  return typeof value === 'string' ? value.normalize('NFC').trim() : value;
}

/** Candidat au format de l'interface commune (BRIEF.md § 4). */
export const candidate = (source, confidence, fields) => ({ source, confidence, fields: compact(fields) ?? {} });

export const yearFrom = (text) => {
  const year = String(text ?? '').match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1];
  return year ? Number(year) : null;
};

const LANGUAGES = { fre: 'fr', eng: 'en', ger: 'de', spa: 'es', ita: 'it', por: 'pt', dut: 'nl', jpn: 'ja' };
export const languageFrom = (code) => (code ? LANGUAGES[code] ?? code : null);

// ——— Texte des pages produit (S34) : description gardée en note ———

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decodeEntities = (text) => String(text ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);

/**
 * Contenu d'un élément <div> ouvert à la position start (index de « <div »), jusqu'à sa balise fermante,
 * en comptant les <div> imbriqués ; null si la page est tronquée.
 */
export function innerDiv(html, start) {
  const open = html.indexOf('>', start) + 1;
  if (!open) return null;
  const tags = /<div\b|<\/div>/gi;
  tags.lastIndex = open;
  let depth = 1;
  for (let match = tags.exec(html); match; match = tags.exec(html)) {
    depth += match[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(open, match.index);
  }
  return null;
}

/** HTML d'une description → texte en paragraphes (lignes vides entre blocs, puces pour les listes). */
export function htmlToText(html) {
  if (!html) return null;
  const text = decodeEntities(String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|ul|ol|li|section)>/gi, '\n\n')
    .replace(/<[^>]+>/g, ''))
    .split('\n').map((line) => line.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n(• )/g, '\n$1')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/(• [^\n]*)\n\n(?=• )/g, '$1\n')
    .trim();
  return text || null;
}
