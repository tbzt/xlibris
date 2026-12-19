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
