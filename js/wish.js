// Wishlist enrichie (S25) : envie, prix visé, lien « vu chez ». Fonctions pures.
// Section commune du volume (visible des membres, utile aux cadeaux) : souhait: { envie, prixVise, lien }.

export const WISH_LABELS = { 1: 'Très envie', 2: 'Envie', 3: 'Un jour' };

const isWebUrl = (value) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

/** Erreurs de la section souhait (pour validateItem). */
export function wishErrors(souhait) {
  if (souhait == null) return [];
  if (typeof souhait !== 'object' || Array.isArray(souhait)) return ['souhait invalide'];
  const errors = [];
  if (souhait.envie != null && !Object.hasOwn(WISH_LABELS, souhait.envie)) errors.push('envie inconnue');
  if (souhait.prixVise != null && !(Number.isFinite(souhait.prixVise) && souhait.prixVise >= 0)) errors.push('prix visé : nombre attendu');
  if (souhait.lien != null && !isWebUrl(souhait.lien)) errors.push('lien « vu chez » : adresse http(s) attendue');
  return errors;
}

/**
 * Volume avec la section souhait modifiée ; changes : { envie?, prixVise? (texte ou nombre), lien? (texte) }.
 * Une valeur vide retire le champ ; une section vide disparaît. Lève une erreur lisible si une valeur est illisible.
 */
export function withWish(item, changes) {
  const next = { ...item.souhait };
  if ('envie' in changes) {
    const envie = changes.envie == null || changes.envie === '' ? null : Number(changes.envie);
    if (envie == null) delete next.envie;
    else next.envie = envie;
  }
  if ('prixVise' in changes) {
    const text = String(changes.prixVise ?? '').trim().replace(/\s*€$/, '').replace(',', '.');
    if (!text) delete next.prixVise;
    else next.prixVise = Number(text);
  }
  if ('lien' in changes) {
    const lien = String(changes.lien ?? '').trim();
    if (!lien) delete next.lien;
    else next.lien = lien;
  }
  const errors = wishErrors(next);
  if (errors.length) {
    const message = errors.join(', ');
    throw new Error(`${message.charAt(0).toUpperCase()}${message.slice(1)}.`);
  }
  const { souhait, ...rest } = item;
  return Object.keys(next).length ? { ...rest, souhait: next } : rest;
}

/** Nom d'un site d'après le lien (« philibertnet.com ») ; null si illisible. */
export function siteOf(lien) {
  try {
    return new URL(lien).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Tri par envie : très envie d'abord, sans envie à la fin ; à égalité, prix visé croissant (absent à la fin). */
export function compareWish(a, b) {
  const rank = (item) => item.souhait?.envie ?? 9;
  const price = (item) => item.souhait?.prixVise ?? Infinity;
  return rank(a) - rank(b) || price(a) - price(b);
}

/** Texte court pour la liste et les détails : « Très envie · 25 € ». */
export function wishSummary(souhait) {
  if (!souhait) return '';
  return [WISH_LABELS[souhait.envie], souhait.prixVise != null && `${souhait.prixVise.toLocaleString('fr')} €`].filter(Boolean).join(' · ');
}
