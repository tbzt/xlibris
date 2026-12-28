// Ex-libris (S91, docs/proposition-ressenti.md § 3 C) : l'ex-libris apposé dans un volume, et les mains par lesquelles il
// est passé. Fonctions pures.
//
// vignette : { apposee: 'AAAA-MM-JJ' } — apposée à la main (décision de l'utilisateur, 2026-12-23), jamais d'office.
// mains : [{ lien: 'offert' | 'occasion' | 'herite', nom, date? }] — saisies dans « Modifier ». Le mot « provenance » désigne
// déjà les sources (sources[]). prets[].mot : un mot noté au retour d'un prêt.
// Ces mentions nomment des tiers : elles n'entrent ni dans les vitrines, ni dans les florilèges, ni dans la copie du cercle,
// qui ne recopient que des champs nommés.

import { isDay } from './schema.js';
import { ofName } from './words.js';

export const HAND_LINKS = { offert: 'Ex-dono', occasion: 'Acheté d\'occasion', herite: 'Hérité' };
export const HANDS_MAX = 10;
export const HAND_NAME_MAX = 80;
export const RETURN_NOTE_MAX = 300;

/** Une mention lisible : « Ex-dono d'Hélène », « Acheté d'occasion : bouquiniste de Lyon », « Hérité ». */
export function handText({ lien, nom }) {
  const name = nom?.trim();
  if (!name) return HAND_LINKS[lien];
  return lien === 'offert' ? `Ex-dono ${ofName(name)}` : lien === 'herite' ? `Hérité ${ofName(name)}` : `${HAND_LINKS[lien]} : ${name}`;
}

/** Erreurs de vignette, mains et mots de retour (validateItem). */
export function handsErrors(item) {
  const errors = [];
  if (item.vignette != null && !(typeof item.vignette === 'object' && isDay(item.vignette.apposee))) errors.push('vignette : date d\'apposition attendue');
  if (item.mains != null && !(Array.isArray(item.mains) && item.mains.length <= HANDS_MAX && item.mains.every((hand) => hand && typeof hand === 'object'
    && Object.hasOwn(HAND_LINKS, hand.lien) && (hand.nom == null || (typeof hand.nom === 'string' && hand.nom.length <= HAND_NAME_MAX))
    && (hand.date == null || isDay(hand.date))))) errors.push('mains invalides');
  if (Array.isArray(item.prets) && !item.prets.every((pret) => pret?.mot == null || (typeof pret.mot === 'string' && pret.mot.length <= RETURN_NOTE_MAX))) {
    errors.push('mot de retour trop long');
  }
  return errors;
}

/** Appose l'ex-libris ce jour. */
export const affix = (item, date) => ({ ...item, vignette: { apposee: date } });

/** Retire la vignette (erreur de geste) ; le reste du volume est inchangé. */
export function unaffix(item) {
  const { vignette, ...rest } = item;
  return rest;
}

/** Mentions du formulaire, nettoyées : lignes vides retirées, noms resserrés, date vide → absente. */
export function cleanHands(rows) {
  return rows
    .map(({ lien, nom = '', date = '' }) => ({ lien, nom: String(nom).replace(/\s+/g, ' ').trim().slice(0, HAND_NAME_MAX), date: String(date).trim() }))
    .filter(({ lien }) => Object.hasOwn(HAND_LINKS, lien))
    .map(({ lien, nom, date }) => ({ lien, ...(nom ? { nom } : {}), ...(date ? { date } : {}) }));
}

/** Volume avec ses mentions ; aucune → le champ disparaît. */
export function withHands(item, rows) {
  const mains = cleanHands(rows);
  const { mains: ignored, ...rest } = item;
  return mains.length ? { ...rest, mains } : rest;
}

/** Mot noté au retour du prêt de rang index ; vide → retiré. */
export function withReturnNote(item, index, text) {
  const mot = String(text ?? '').trim().slice(0, RETURN_NOTE_MAX);
  return {
    ...item,
    prets: (item.prets ?? []).map((pret, rank) => {
      if (rank !== index) return pret;
      const { mot: ignored, ...rest } = pret;
      return mot ? { ...rest, mot } : rest;
    }),
  };
}

const dayOf = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

/**
 * Lignes « Ex-libris », de la plus ancienne à la plus récente ; celles sans date d'abord (une mention d'avant le
 * catalogue). Aucune date devinée : l'achat si sa date est connue, sinon l'entrée au catalogue (dates.ajout), qui est vraie.
 * → [{ kind: 'mention' | 'achat' | 'catalogue' | 'emprunt' | 'pret', date, … }]
 */
export function handsOf(item) {
  const lines = (item.mains ?? []).map((hand) => ({ kind: 'mention', date: hand.date ?? null, lien: hand.lien, nom: hand.nom ?? '' }));
  const bought = dayOf(item.manuel?.dateAchat);
  if (bought) lines.push({ kind: 'achat', date: bought });
  else if (item.manuel?.arrivee) lines.push({ kind: 'arrivee', date: item.manuel.arrivee }); // S141 : un jour, un mois ou une année
  else if (dayOf(item.dates?.ajout) && item.possession === 'possede') lines.push({ kind: 'catalogue', date: dayOf(item.dates.ajout) });
  for (const { lieu, depuis, rendu } of item.emprunts ?? []) lines.push({ kind: 'emprunt', date: depuis ?? null, lieu, depuis: depuis ?? null, rendu: rendu ?? null });
  if (item.possession === 'emprunte' && item.emprunt) {
    const { lieu, depuis, rendu } = item.emprunt;
    lines.push({ kind: 'emprunt', date: depuis ?? null, lieu, depuis: depuis ?? null, rendu: rendu ?? null });
  }
  (item.prets ?? []).forEach(({ a, uid, depuis, rendu, mot }, index) => lines.push({
    kind: 'pret', date: depuis, a, uid: uid ?? null, depuis, rendu: rendu ?? null, mot: mot ?? '', index,
  }));
  return lines.map((line, rank) => ({ line, rank }))
    .sort((x, y) => (x.line.date === null) !== (y.line.date === null) ? (x.line.date === null ? -1 : 1)
      : (x.line.date ?? '').localeCompare(y.line.date ?? '') || x.rank - y.rank)
    .map(({ line }) => line);
}

/** Le bloc a-t-il lieu ? Un volume possédé ou emprunté ; ni souhait, ni commande en attente. */
export const hasHands = (item) => ['possede', 'emprunte'].includes(item.possession);
