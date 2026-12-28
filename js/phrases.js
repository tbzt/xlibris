// Vos phrases (S142, docs/brief-recit.md § 7) : une phrase facultative sur n'importe quel fait du Récit. Personnelle, même en
// bibliothèque partagée. Un document par phrase (users/{uid}/phrases/{id}). L'application ne la réécrit ni ne la complète. Fonctions pures.
//
// { bibliotheque, lecteur?, fait: { cle, rang, sur, repere, titre, date }, texte, le, maj }

import { anchorOf } from './threads.js';

export const PHRASE_MAX = 300;
export const cleanPhrase = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, PHRASE_MAX);

/** Nouvelle phrase sur un fait, ou la même corrigée ; null si le texte est vide. */
export function phraseOn(fact, text, { bibliotheque, lecteur = '', now, known = null }) {
  const texte = cleanPhrase(text);
  if (!texte) return null;
  return { ...known, bibliotheque, ...(lecteur ? { lecteur } : {}), fait: anchorOf(fact), texte, le: known?.le ?? now, maj: now };
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isPhrase = (value) => isObject(value) && isObject(value.fait) && typeof value.fait.cle === 'string' && typeof value.texte === 'string'
  && value.texte.trim().length > 0 && value.texte.length <= PHRASE_MAX;
