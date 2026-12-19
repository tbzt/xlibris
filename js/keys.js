// Clés API (Anthropic, Discogs, RPGGeek, Comic Vine, Google Books) : localStorage de l'appareil uniquement.
// Ne jamais les journaliser, les exporter ni les écrire dans Firestore.

const PREFIX = 'bibliotheque.key.';

export const KEY_SERVICES = [
  { id: 'googlebooks', label: 'Google Books', usage: 'couvertures et notices de livres' },
  { id: 'anthropic', label: 'Anthropic', usage: 'univers et estimation' },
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
