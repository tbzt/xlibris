// Dessin d'un dos d'après sa maison d'édition (S154). Une maison donne toujours le même dessin : ses volumes se reconnaissent entre
// eux sur l'étagère. Le dessin est tiré du nom, il n'imite pas la vraie charte de l'éditeur. Sans éditeur : un dos nu.

const LOOKS = ['filets', 'bande', 'pied', 'piece', 'tete', 'cadre'];

/** « Éditions Gallimard », « Gallimard (Paris) » et « gallimard » sont la même maison. */
export function houseKey(name) {
  return String(name ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ').split(/[,;/]/)[0].replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\b(les|editions?|editeurs?|eds?|publishing|publications?)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/** { look, sans } : un des six dessins, en caractères à empattements ou non. */
export function spineLook({ meta }) {
  const key = houseKey(meta.editeur);
  if (!key) return { look: 'nu', sans: false };
  let value = 2166136261;
  for (const char of key) value = Math.imul(value ^ char.codePointAt(0), 16777619) >>> 0;
  value ^= value >>> 15;
  return { look: LOOKS[(value >>> 0) % LOOKS.length], sans: Boolean((value >>> 7) & 1) };
}
