// Le guet du gardien (docs/brief-gardien.md § 3) : après chaque geste, un trait nouveau se note avec sa date, sans annonce ; sa page le dit.
// Annuler le geste juste après le retire, comme un palier de trophée (js/ui/trophy-watch.js). Il ne grandit que de sa bibliothèque
// principale et de ses propres lectures.
//
// Première fois (aucun document) : les traits déjà mérités se notent sans date, et une seule ligne, une fois par appareil, invite à le voir.

import { weighed } from '../issues.js';
import { localDay } from '../day.js';
import { cleanGuardian, duePearl, dueTraits, lastingTastes, stageOf, withPearl, withTraits, withoutPearl, withoutTrait } from '../guardian.js';
import { isOnShelf } from '../finds.js';
import { mainLibraryId } from '../libraries.js';
import { getGuardian, getItems, getLibrary, getLibraryReader, getStatus, getUser, saveGuardian, subscribe } from '../store.js';
import { announce } from './trophy-watch.js';

const SETTLE = 1500; // ms sans changement avant de compter : la collection a fini d'arriver
const UNDO_WINDOW = 12000; // ms : un trait tout juste acquis se retire si le geste est annulé
export const SEEN_KEY = 'bibliotheque.gardien'; // propre à l'appareil : { invite: true }, et ses derniers passages (js/visits.js)

let timer = 0;
const recent = new Map(); // « place~motif » (place : aussi « perle ») → { place, motif, at }

/** Est-on dans sa bibliothèque principale, avec ses propres lectures ? Ailleurs, il garde ce qu'il a. */
export const growsHere = () => getStatus() === 'ready' && Boolean(getUser()) && getLibrary()?.id === mainLibraryId(getUser().uid) && getLibraryReader().id === '';

function invite() {
  try {
    const memory = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}');
    if (memory.invite) return;
    localStorage.setItem(SEEN_KEY, JSON.stringify({ ...memory, invite: true }));
  } catch { return; } // sans mémoire, il attend sur sa page plutôt que de se répéter
  announce({ id: 'gardien', text: 'Quelqu\'un veille sur vos livres.', link: 'Le rencontrer', href: '#/chez-vous?gardien' });
}

function check() {
  const stored = getGuardian();
  const items = getItems();
  if (stored === undefined || !growsHere() || !items.length) return;
  const clean = cleanGuardian(stored);
  let next = clean;

  const undoOpen = Boolean(document.querySelector('.undo-bar button'));
  for (const [key, { place, motif, at }] of recent) {
    if (Date.now() - at > UNDO_WINDOW && !undoOpen) { recent.delete(key); continue; }
    if (place === 'perle') {
      if (lastingTastes(items, localDay()).includes(motif)) continue;
      next = withoutPearl(next, motif);
      recent.delete(key);
      continue;
    }
    const without = withoutTrait(next, { place, motif });
    if (dueTraits(items, without).some((due) => due.place === place)) continue; // la place reste méritée
    next = without;
    recent.delete(key);
  }

  const first = !clean.suivi;
  const due = dueTraits(items, next);
  next = withTraits(next, due, first ? null : localDay());
  if (first) next = { ...next, suivi: localDay() };
  else for (const trait of due) recent.set(`${trait.place}~${trait.motif}`, { ...trait, at: Date.now() });
  const pearl = first ? null : duePearl(items, next, localDay()); // elle vient avec le temps, le plus souvent à l'ouverture
  if (pearl) {
    next = withPearl(next, pearl, localDay());
    recent.set(`perle~${pearl}`, { place: 'perle', motif: pearl, at: Date.now() });
  }
  saveGuardian(next); // n'écrit que ce qui change
  if (!next.rencontre && stageOf(next, weighed(items.filter(isOnShelf))) === 'entier') invite();
}

/** Lancé une fois par l'application. */
export function watchGuardian() {
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(check, SETTLE);
  };
  later();
  subscribe(later);
}
