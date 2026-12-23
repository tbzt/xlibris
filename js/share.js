// Page ou texte reçu du menu « Partager » du téléphone (S74, manifest.webmanifest : share_target). Fonctions pures.

import { parseCode } from './isbn.js';

/** Suivi publicitaire : inutile à la lecture, et le relais refuse les paramètres qu'il ne connaît pas. */
const TRACKING = /^(utm_.*|fbclid|gclid|gbraid|wbraid|msclkid|mc_[ce]id|igshid|ref|ref_|tag|srsltid)$/i;

function cleanUrl(text) {
  try {
    const url = new URL(text);
    if (!/^https?:$/.test(url.protocol)) return null;
    for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name);
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

/** ISBN écrit dans un texte ou une adresse (« …-9782070612758.html », « /dp/2070612759 »), clé de contrôle vérifiée, ou null. */
function isbnIn(text) {
  // Dix chiffres seuls sont le plus souvent un numéro d'article : un ISBN-10 n'est lu que là où il est annoncé.
  for (const [, long, short] of text.matchAll(/(?<!\d)(97[89][\d-]{10,14})(?!\d)|\b(?:dp|product|isbn(?:-?10)?)\s*[/=:]?\s*(\d[\d-]{8,11}[\dX])(?![\dA-Z])/gi)) {
    const parsed = parseCode(long ?? short);
    if (parsed?.kind === 'isbn') return parsed.isbn13;
  }
  return null;
}

/**
 * Paramètres de l'adresse d'ouverture → { url, titre, code }, ou null si rien n'a été partagé. Android met souvent l'adresse
 * dans le texte. titre : sans le nom du site (« Lanternes - Librairie » → « Lanternes »).
 */
export function sharedContent(search) {
  const params = new URLSearchParams(search);
  const [title, text, link] = ['partage_titre', 'partage_texte', 'partage_url'].map((name) => (params.get(name) ?? '').slice(0, 2000).trim());
  if (!title && !text && !link) return null;
  const inText = text.match(/https?:\/\/[^\s<>"»]+/i)?.[0] ?? '';
  const url = cleanUrl(link || inText);
  const words = title || text.replace(inText, '').trim();
  const titre = words.split('\n')[0].split(/\s+[|–—•·-]\s+/)[0].replace(/^[«"“\s]+|[»"”\s:]+$/g, '').slice(0, 120);
  return { url, titre, code: isbnIn([url && decodeURIComponentSafe(url), title, text.replace(inText, '')].filter(Boolean).join(' ')) };
}

function decodeURIComponentSafe(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
