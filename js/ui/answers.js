// Les deux réponses de l'Entretien (S113), partagées par les écrans où l'on range et complète : « Plus tard », « Laisser tel quel ».

import { localDay } from '../day.js';
import { LATER_DAYS, leaveAsIs, postpone } from '../upkeep.js';
import { getUpkeep, saveUpkeep } from '../store.js';
import { el } from './dom.js';
import { offerUndo } from './undo.js';

/**
 * Explication d'une rubrique (S34, revue n° 2, R9) : visible quand la rubrique a du travail à proposer ;
 * repliée sous « Comment ? » quand tout va bien, pour qu'une rubrique vide tienne en une ligne.
 */
// S40 (revue design n° 3, D12) : une rubrique sans travail (paragraphe .clear-note) tient en une ligne cochée,
// mise en forme dans css/base.css (section:has(> .clear-note)).
export const explain = (text, busy) => (busy
  ? el('p', { className: 'note' }, text)
  : el('details', { className: 'why' }, el('summary', {}, 'Comment ?'), el('p', { className: 'note' }, text)));

/** « Plus tard » : volumes (ou série) mis de côté trente jours, dans toutes les rubriques. */
export function putOff(keys, name) {
  const before = getUpkeep() ?? null;
  saveUpkeep(postpone(before, keys, localDay()));
  offerUndo(`${name} : de retour dans ${LATER_DAYS} jours.`, () => saveUpkeep(before ?? {}));
}
/** « Laisser tel quel » : cette proposition ne revient plus. */
export function leave(key, { id = '', texte }, name) {
  const before = getUpkeep() ?? null;
  saveUpkeep(leaveAsIs(before, key, { id, texte }, localDay()));
  offerUndo(`${name} : laissé tel quel.`, () => saveUpkeep(before ?? {}));
}
export const lineButton = (label, name, onclick) => el('button', { type: 'button', className: 'link', 'aria-label': `${label} : ${name}`, onclick }, label);
