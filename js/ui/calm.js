// Est-ce le moment ? Partagé par les annonces de trophées (js/ui/trophy-watch.js) et les passages du gardien (js/ui/guardian-visit.js) :
// rien ne surgit sous le doigt, ni par-dessus ce qui est ouvert.

let lastGesture = 0;
const listeners = new Set();

const gesture = () => {
  lastGesture = Date.now();
  for (const listener of listeners) listener();
};
if (globalThis.window) for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(type, gesture, { passive: true, capture: true });

/** ms depuis le dernier geste. */
export const idleFor = () => Date.now() - lastGesture;
/** Appelle listener à chaque geste ; rend de quoi arrêter. */
export function onGesture(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Caméra ouverte, bandeau « Annuler », menu ou fiche ouverte : on attend. */
export const busy = () => Boolean(document.querySelector('.undo-bar, dialog[open], .record:not([hidden])'))
  || [...document.querySelectorAll('video')].some((video) => !video.hidden && video.srcObject);
