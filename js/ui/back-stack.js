// Retour (geste ou bouton du téléphone, touche du navigateur) referme d'abord ce qui est ouvert (S45).
//
// Chaque couche ouverte (menu rapide, sélection, panneau, caméra…) ajoute une étape à l'historique, numérotée
// (history.state.couche) ; Retour revient à l'étape précédente, et les couches au-dessus de son numéro se ferment,
// une par geste. Une couche fermée autrement (bouton, Échap, clic à côté) retire son étape elle-même.
//
// Tout passe par ce module, la fiche de la Collection comprise (collection.js) : les retours qu'il provoque lui-même
// ne sont pas pris pour un geste de l'utilisateur, et ce qui est ajouté pendant un retour attend qu'il soit fait.

import { screenHash } from '../volume-link.js';

const stack = []; // couches ouvertes, de la plus ancienne à la plus récente
const listeners = new Set(); // vues qui suivent les retours de l'utilisateur (la fiche)
let backs = 0; // étapes à retirer d'un coup (plusieurs couches fermées par un même geste)
let ownBack = false; // retour lancé par ce module, en cours
let waiting = []; // ajouts reportés après ce retour
let safety = 0;

const here = () => screenHash(location.hash); // S191 : ouvrir ou fermer une fiche change l'adresse, pas l'écran
const depth = () => history.state?.couche ?? 0;

function flush() {
  ownBack = false;
  clearTimeout(safety);
  const queued = waiting;
  waiting = [];
  for (const run of queued) run();
}

/** Ajoute une étape à l'historique (après un retour en cours, s'il y en a un). state : objet, ou fonction lue au moment de l'ajout ; url : sa nouvelle adresse, sinon la même. */
export function pushStep(state, url) {
  const run = () => history.pushState({ couche: stack.length, ...(typeof state === 'function' ? state() : state) }, '', url);
  if (ownBack || backs) waiting.push(run);
  else run();
}

/** Remplace l'étape courante, en gardant son numéro de couche. */
export function replaceStep(state, url) {
  const run = () => history.replaceState(state && { couche: depth(), ...state }, '', url);
  if (ownBack || backs) waiting.push(run);
  else run();
}

/** Retire n étapes ; plusieurs demandes dans le même geste n'en font qu'un retour. */
export function stepBack(count = 1) {
  if (count <= 0) return;
  if (!backs) {
    queueMicrotask(() => {
      const total = backs;
      backs = 0;
      ownBack = true;
      safety = setTimeout(flush, 600); // le navigateur n'a pas répondu : on ne bloque pas les ajouts
      history.go(-total);
    });
  }
  backs += count;
}

/** Suivre les retours de l'utilisateur (pas ceux de ce module). Retourne la fonction qui arrête. */
export function onUserBack(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Couche que Retour referme. close() la ferme sans toucher à l'historique ; layer.sync(ouverte) est appelé par la vue
 * à chaque changement (ouverture : une étape de plus ; fermeture par un autre moyen : l'étape est retirée).
 */
export function createLayer(close) {
  const layer = { close, open: false };
  return {
    sync(open) {
      if (open === layer.open) return;
      layer.open = open;
      if (open) {
        stack.push(layer);
        const couche = stack.length;
        pushStep(() => ({ ...history.state, couche })); // S72 : l'étape d'une fiche qu'on vient de fermer n'est pas recopiée
        return;
      }
      const index = stack.indexOf(layer);
      if (index < 0) return;
      // Les couches ouvertes par-dessus se ferment avec elle (leur étape est plus récente).
      const above = stack.splice(index);
      for (const other of above.slice(1).reverse()) {
        other.open = false;
        other.close();
      }
      stepBack(above.length);
    },
  };
}

/**
 * Retire l'étape posée quand la couche comptait n couches (la fiche de la Collection) : les couches ouvertes depuis
 * se ferment avec elle.
 */
export function dropStep(n) {
  const above = stack.splice(n);
  for (const layer of above.reverse()) {
    layer.open = false;
    layer.close();
  }
  stepBack(above.length + 1);
}

let leaveGuard = null;
/** Garde posée par la vue affichée : false si l'on ne doit pas la quitter tout de suite (saisie en cours) ; elle pose alors la question, et appelle proceed() si l'on abandonne (S160). */
export function setLeaveGuard(guard) {
  leaveGuard = guard;
}
export const mayLeave = (proceed) => !leaveGuard || leaveGuard(proceed);

/** Nombre de couches ouvertes. */
export const openLayers = () => stack.length;

/** Un autre écran a été affiché depuis l'ouverture de l'application : Retour y ramène (S191). */
let moved = false;
export const cameFromScreen = () => moved;
window.addEventListener('hashchange', ({ oldURL }) => {
  if (oldURL && screenHash(new URL(oldURL).hash) !== here()) moved = true;
  screen = here();
});

/** Changement d'écran : les couches de la vue quittée sont oubliées (leurs étapes, vides, seront sautées). */
export function forgetLayers() {
  for (const layer of stack) layer.open = false;
  stack.length = 0;
}

// Écran de la dernière étape vue. Chrome émet aussi popstate quand un lien change d'écran (#/ → #/bilan) : ce n'est pas
// un Retour sur l'écran affiché, la fiche et les couches de la vue quittée n'ont pas à y répondre.
let screen = here();

window.addEventListener('popstate', () => {
  if (ownBack) {
    flush();
    return;
  }
  const target = depth();
  if (here() !== screen) {
    screen = here();
    forgetLayers(); // la vue quittée est remplacée (app.js)
    if (target > 0) {
      // Retour sur un écran quitté avec des couches ouvertes : leurs étapes sont sautées.
      ownBack = true;
      safety = setTimeout(flush, 600);
      history.go(-target);
    }
    return;
  }
  if (target > stack.length) {
    // Étapes de couches qui n'existent plus (écran quitté entre-temps) : sautées, pour ne pas faire un Retour à vide.
    ownBack = true;
    safety = setTimeout(flush, 600);
    history.go(-(target - stack.length));
    return;
  }
  while (stack.length > target) {
    const layer = stack.pop();
    layer.open = false;
    layer.close();
  }
  for (const listener of listeners) listener(history.state);
});
