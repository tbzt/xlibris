// Tamponner (S90, docs/proposition-ressenti.md § 3 B) : la fiche de dates d'un volume, comme celle que tamponnait le
// bibliothécaire. Fonctions pures, rien n'est enregistré : chaque tampon vient d'un champ personnel déjà là.
//
// Sources : lectures terminées (lecture et lecture.passees, « Lu », « Vu », « Joué » ou « Abandonné »), parties notées
// (jdr.parties), états « Mené » et « Joué » d'un JdR sans partie de ce rôle (tampon sans jour), jours d'écoute (ecoute).
// Une date inconnue reste inconnue : tampon sans jour, jamais de date devinée (S56, S86). Aucun total.

import { activityOfType, statusLabelsFor } from './catalog.js';
import { playsOf } from './play.js';
import { thoughtsOf } from './progress.js';
import { archived, listeningDays } from './reading.js';

const PLAY_WORDS = { mene: 'Mené', joue: 'Joué' };
const TILT_MAX = 5; // degrés, de part et d'autre
const OFFSET_MAX = 3; // px
const INK_MIN = 0.82; // encrage le plus pâle : contraste AA gardé dans tous les thèmes (S90)

/** Empreinte stable d'un texte (FNV-1a, 32 bits) : même tampon sur tous les appareils. */
function hash(text) {
  let value = 0x811c9dc5;
  for (const char of text) value = Math.imul(value ^ char.codePointAt(0), 0x01000193) >>> 0;
  return value;
}

/** Dessin d'un tampon d'après l'identifiant du volume, la nature et la date (ou le rang, sans date). */
export function stampLook(id, kind, key) {
  const seed = hash(`${id}|${kind}|${key}`);
  const share = (shift, span) => ((seed >>> shift) & 0xff) / 255 * span;
  return {
    tilt: Math.round((share(0, 2 * TILT_MAX) - TILT_MAX) * 10) / 10 || 0,
    offset: Math.round(share(8, 2 * OFFSET_MAX) - OFFSET_MAX) || 0,
    ink: Math.round((INK_MIN + share(16, 1 - INK_MIN)) * 100) / 100,
  };
}

/**
 * Tampons du volume, du plus ancien au plus récent ; ceux sans jour d'abord (un livre lu avant d'être catalogué, S56).
 * → [{ kind: 'lecture' | 'partie' | 'etat' | 'ecoute', word, date | null, tilt, offset, ink }]
 */
export function stampsOf(item) {
  const stamps = [];
  const labels = statusLabelsFor(item);
  if (labels) for (const { statut, fin } of archived(item)) stamps.push({ kind: 'lecture', word: labels[statut], date: fin ?? null });
  if (item.type === 'jdr') {
    const plays = playsOf(item);
    for (const { date, role } of plays) if (PLAY_WORDS[role]) stamps.push({ kind: 'partie', word: PLAY_WORDS[role], date });
    for (const role of ['mene', 'joue']) {
      if (item.jdr?.etats?.includes(role) && !plays.some((play) => play.role === role)) stamps.push({ kind: 'etat', word: PLAY_WORDS[role], date: null });
    }
  }
  if (activityOfType(item.type) === 'ecoute') for (const day of listeningDays(item)) stamps.push({ kind: 'ecoute', word: 'Écouté', date: day });
  const ordered = stamps.map((stamp, rank) => ({ ...stamp, rank }))
    .sort((a, b) => (a.date === null) !== (b.date === null) ? (a.date === null ? -1 : 1) : (a.date ?? '').localeCompare(b.date ?? '') || a.rank - b.rank);
  const undated = new Map();
  return ordered.map(({ rank, ...stamp }) => {
    const key = stamp.date ?? `sans-${undated.set(stamp.word, (undated.get(stamp.word) ?? 0) + 1).get(stamp.word)}`;
    return { ...stamp, ...stampLook(item.id, `${stamp.kind}-${stamp.word}`, key) };
  });
}

/** Mot glissé dans le livre : le passage noté le plus récent (suivi.notes, S75), seulement s'il y a des tampons. */
export function slipOf(item) {
  const notes = thoughtsOf(item);
  return notes.length ? notes.at(-1) : null;
}
