// Ranger (S89) : après un ajout, une bande d'étagère où le volume trouve sa place. Ses voisins s'écartent, il descend.
//
// La scène ne porte aucune information : la phrase du Scanner dit tout (« Rangé entre … et … »). Elle est donc cachée
// aux lecteurs d'écran, ne reçoit aucun pointeur, dure moins d'une seconde et cède à tout ce qui suit (scan, annulation).
// Pas de son (décision de l'utilisateur, 2026-12-23) ; une vibration brève quand le volume touche la planche.

import { shelving } from '../finds.js';
import { createColorLookup } from '../spine.js';
import { getItems, getSettings } from '../store.js';
import { toHex } from './collection.js';
import { el } from './dom.js';
import { spine } from './shelf-view.js';

const SPREAD = 280; // ms : les voisins s'écartent
const FALL = 380; // ms : le volume descend, à partir de DROP_AT
const DROP_AT = 120;
const HOLD = 220; // ms : posé, avant de s'effacer
const FADE = 160;
const STILL = 700; // ms : réduction des animations, état final seul
const LANDING_BUZZ = 18; // ms de vibration au contact (le banc d'essai)
const SPINE_GAP = 3; // px, comme l'étagère

let current = null; // { node, timer, animations }

/** Retire la scène en cours, sans attendre sa fin. */
export function cutShelving() {
  if (!current) return;
  clearTimeout(current.timer);
  current.animations.forEach((animation) => animation.cancel());
  current.node.remove();
  current = null;
}

/**
 * Joue la scène : shelved = { item, place: { before, after } } (js/finds.js) ; look = { style, colorOf } comme l'étagère.
 * Sans place connue, rien n'est montré.
 */
export function playShelving(shelved, look) {
  cutShelving();
  if (!shelved?.place) return;
  const { item, place } = shelved;
  const ctx = { style: look.style, colorOf: look.colorOf, hrefOf: () => null, onPick: () => {}, animate: false };
  const draw = (volume) => spine(volume, ctx).node;
  const left = place.before.map(draw);
  const right = place.after.map(draw);
  const arriving = draw(item);
  arriving.classList.add('is-arriving');
  const row = el('div', { className: 'shelve-row' }, ...left, arriving, ...right);
  const node = el('div', { className: 'shelve-scene', 'aria-hidden': 'true' }, row);
  document.body.append(node);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = { node, timer: 0, animations: [] };
  current = scene;
  const end = () => { if (current === scene) cutShelving(); };
  if (reduced || !arriving.animate) {
    scene.timer = setTimeout(end, STILL);
    return;
  }
  // Les voisins partent serrés au milieu de la place à prendre, puis s'écartent.
  const half = ((parseFloat(arriving.style.width) || 0) + SPINE_GAP) / 2; // px de la rangée, avant sa réduction
  const spread = { duration: SPREAD, easing: 'cubic-bezier(.2,.7,.3,1)' };
  for (const node of left) scene.animations.push(node.animate([{ transform: `translateX(${half}px)` }, { transform: 'none' }], spread));
  for (const node of right) scene.animations.push(node.animate([{ transform: `translateX(${-half}px)` }, { transform: 'none' }], spread));
  const fall = arriving.animate([
    { transform: 'translateY(-70%)', opacity: 0 },
    { transform: 'translateY(-70%)', opacity: 1, offset: 0.2 },
    { transform: 'none', opacity: 1 },
  ], { duration: FALL, delay: DROP_AT, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'backwards' });
  scene.animations.push(fall);
  fall.finished.then(() => {
    if (current !== scene) return;
    navigator.vibrate?.(LANDING_BUZZ);
    const fade = node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, delay: HOLD, fill: 'forwards' });
    scene.animations.push(fade);
    fade.finished.then(end, () => {});
  }, () => {});
}

/**
 * Après un ajout (Scanner, file) : added = [{ ...volume, id }], déjà envoyés mais pas encore revenus de la copie locale.
 * Place et trouvaille dans le rangement choisi ; la scène est jouée ; → { item, place, find } ou null (rien n'est arrivé :
 * wishlist, attendus, emprunts rendus). Rien n'est enregistré.
 */
export function shelveAdded(added) {
  const ids = new Set(added.map(({ id }) => id));
  const items = [...getItems().filter(({ id }) => !ids.has(id)), ...added];
  const { rangement = 'type', style } = getSettings();
  const colorOf = createColorLookup(items);
  const shelved = shelving(added, items, rangement, (item) => toHex(colorOf(item)));
  playShelving(shelved, { style, colorOf });
  return shelved;
}
