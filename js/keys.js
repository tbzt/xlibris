// Clés API (Google Books, Discogs, RPGGeek, Comic Vine) : localStorage de l'appareil uniquement.
// Ne jamais les journaliser, les exporter ni les écrire dans Firestore.

const PREFIX = 'bibliotheque.key.';

export const KEY_SERVICES = [
  { id: 'googlebooks', label: 'Google Books', usage: 'couvertures et notices de livres' },
  { id: 'discogs', label: 'Discogs', usage: 'CD et vinyles' },
  { id: 'rpggeek', label: 'RPGGeek', usage: 'JdR anglophones' },
  { id: 'comicvine', label: 'Comic Vine', usage: 'comics' },
];

export const getKey = (id) => localStorage.getItem(PREFIX + id) ?? '';

export function setKey(id, value) {
  const key = value.trim();
  if (key) localStorage.setItem(PREFIX + id, key);
  else localStorage.removeItem(PREFIX + id);
}

// Adresse du relais de lecture (Cloudflare Worker de l'utilisateur, CLAUDE.md, S17) : réglage de l'appareil.
const RELAY = 'bibliotheque.relay';

export const getRelay = () => localStorage.getItem(RELAY) ?? '';

/** Enregistre l'adresse (https, sans paramètres) ; vide : supprime. Lève une erreur lisible si l'adresse est invalide. */
export function setRelay(value) {
  const text = value.trim();
  if (!text) {
    localStorage.removeItem(RELAY);
    return '';
  }
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Error('Adresse du relais illisible : elle commence par https://');
  }
  if (url.protocol !== 'https:') throw new Error('Le relais doit être en https.');
  const clean = `${url.origin}${url.pathname}`;
  localStorage.setItem(RELAY, clean);
  return clean;
}
