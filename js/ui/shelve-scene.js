// Ranger (S89) : après un ajout, une bande d'étagère où le volume trouve sa place. Ses voisins s'écartent, il descend.
//
// La scène ne porte aucune information : la phrase du Scanner dit tout (« Rangé entre … et … »). Elle est donc cachée
// aux lecteurs d'écran, ne reçoit aucun pointeur, dure moins d'une seconde et cède à tout ce qui suit (scan, annulation).
// Pas de son (décision de l'utilisateur, 2026-12-23) ; une vibration brève quand le volume touche la planche.
//
// Dévoiler (S105, docs/proposition-ressenti-2.md § 2.1) : un volume ajouté seul au Scanner montre d'abord son dos, puis se
// retourne sur sa couverture. Il remplace la bande d'étagère (choix de l'utilisateur, 2026-12-24) : la place reste dite en
// mots. Moins d'une seconde et demie ; une couverture pas encore chargée n'est jamais attendue : le dos reste.

import { sceneFor, shelving } from '../finds.js';
import { createColorLookup } from '../spine.js';
import { getItems, getSettings } from '../store.js';
import { salleOf } from '../style.js';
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
const COVER_WAIT = 120; // ms : au-delà, la couverture n'est pas prête et le dos reste
const TURN = 450; // ms : le volume se retourne
const SHOWN = 700; // ms : la couverture montrée, avant de s'effacer
const BACK_ONLY = 900; // ms : sans couverture, le dos et le titre
const UNVEIL_FADE = 200;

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

/** La couverture est-elle prête à temps ? On n'attend jamais plus de COVER_WAIT ms. */
function coverReady(image) {
  if (!image.src) return Promise.resolve(false);
  const decoded = (image.decode ? image.decode() : Promise.reject()).then(() => image.naturalWidth > 0, () => false);
  return Promise.race([decoded, new Promise((resolve) => { setTimeout(() => resolve(false), COVER_WAIT); })]);
}

/**
 * S105 : le volume se dévoile. look = { style, colorOf } ; cover : adresse de la couverture (photo prise ou image d'une
 * source), ou null. Le dos d'abord, puis la couverture s'il y en a une de prête ; le titre dessous. Caché aux lecteurs
 * d'écran : la ligne d'état du Scanner dit tout.
 */
export function playUnveil(item, look, cover = null) {
  cutShelving();
  const ctx = { style: look.style, colorOf: look.colorOf, hrefOf: () => null, onPick: () => {}, animate: false };
  const back = el('div', { className: 'unveil-face unveil-back' }, spine(item, ctx).node);
  const image = el('img', { className: 'unveil-face unveil-front', alt: '', decoding: 'async', referrerPolicy: 'no-referrer' });
  if (cover) image.src = cover;
  const card = el('div', { className: 'unveil-card' }, back);
  const node = el('div', { className: 'unveil-scene', 'aria-hidden': 'true', 'data-salle': salleOf(item.type) },
    el('div', { className: 'unveil-stage' }, card),
    el('p', { className: 'unveil-title' }, item.meta.titre?.trim() || 'Sans titre'));
  document.body.append(node);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = { node, timer: 0, animations: [] };
  current = scene;
  const end = () => { if (current === scene) cutShelving(); };
  const fadeAfter = (wait) => {
    if (reduced || !node.animate) {
      scene.timer = setTimeout(end, Math.max(wait, STILL));
      return;
    }
    const fade = node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: UNVEIL_FADE, delay: wait, fill: 'forwards' });
    scene.animations.push(fade);
    fade.finished.then(end, () => {});
  };
  coverReady(image).then((ready) => {
    if (current !== scene) return;
    if (!ready) { // pas de couverture, ou pas encore là : le dos reste, sans attendre
      fadeAfter(BACK_ONLY);
      return;
    }
    card.append(image);
    card.classList.add('has-cover');
    if (reduced || !card.animate) {
      card.classList.add('is-turned');
      fadeAfter(SHOWN);
      return;
    }
    const turn = card.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], { duration: TURN, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'backwards' });
    card.classList.add('is-turned');
    scene.animations.push(turn);
    turn.finished.then(() => {
      if (current !== scene) return;
      navigator.vibrate?.(LANDING_BUZZ);
      fadeAfter(SHOWN);
    }, () => {});
  });
}

/**
 * Après un ajout (Scanner, file) : added = [{ ...volume, id }], déjà envoyés mais pas encore revenus de la copie locale.
 * Place et trouvaille dans le rangement choisi ; la scène est jouée ; → { item, place, find, scene } ou null (rien n'est
 * arrivé : wishlist, attendus, emprunts rendus). Rien n'est enregistré. single : ajout seul au Scanner, qui se dévoile
 * (S105) ; cover : sa couverture, la photo prise au besoin.
 */
export function shelveAdded(added, { single = false, cover = null } = {}) {
  const ids = new Set(added.map(({ id }) => id));
  const items = [...getItems().filter(({ id }) => !ids.has(id)), ...added];
  const { rangement = 'type', style } = getSettings();
  const colorOf = createColorLookup(items);
  const shelved = shelving(added, items, rangement, (item) => toHex(colorOf(item)));
  const scene = sceneFor(added, { single });
  if (scene === 'devoiler') playUnveil(shelved.item, { style, colorOf }, cover ?? shelved.item.meta.couvertureUrl ?? null);
  else playShelving(shelved, { style, colorOf });
  return shelved && { ...shelved, scene };
}
