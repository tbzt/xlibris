// Le guet des trophées (S107, docs/proposition-ressenti-2.md § 2.3) : après chaque geste, les valeurs se recalculent d'après les
// fiches ; un palier nouveau s'enregistre et s'annonce, par surprise, dans une zone role="status" sous l'en-tête (S124) : dans la page,
// jamais posée sur un bouton. Elle attend un changement d'écran, ou quelques secondes sans geste en haut de page ; plusieurs paliers
// font une seule annonce, qui reste jusqu'à l'écran suivant. Annuler le geste juste après retire le palier qu'il avait donné.
//
// Première fois (aucun document) : les paliers déjà acquis s'enregistrent sans date et sans alertes en série ; une seule ligne
// invite à la vitrine, où ils se découvrent (js/ui/trophies.js).
//
// En bibliothèque partagée (tranché le 2026-12-24) : la collection n'avance que dans une bibliothèque dont on est propriétaire ;
// lectures et prêts, partout — pourvu que les lectures affichées soient les siennes (personne sans compte : rien).

import { localDay } from '../day.js';
import { getItems, getLibrary, getLibraryReader, getSeriesTotals, getStatus, getTrophies, getUser, saveTrophies, subscribe } from '../store.js';
import { announceText, cleanTrophies, levelOf, newLevels, progress, withLevel } from '../trophies.js';
import { busy, idleFor } from './calm.js';
import { el } from './dom.js';
import { medal } from './medal.js';

const SETTLE = 1500; // ms sans changement avant de compter : la collection a fini d'arriver
const UNDO_WINDOW = 12000; // ms : un palier tout juste gagné se retire si le geste est annulé
const CALM = 3000; // ms sans geste : l'annonce pousse la page, elle ne le fait pas sous le doigt
const RETRY = 1000;

let timer = 0;
let pump = 0;
const queue = []; // [{ id, text, link, href? }] ; href : une autre annonce que celle d'un trophée, seule à son tour
const recent = new Map(); // id → { before, niveau, at }

/** Sortes qui peuvent avancer ici (aussi pour les expéditions, S108). */
export function kindsHere() {
  const kinds = [];
  if (getLibrary()?.proprietaire === getUser()?.uid) kinds.push('collection');
  if (getLibraryReader().id === '') kinds.push('personnel');
  return kinds;
}

function check() {
  const stored = getTrophies();
  if (getStatus() !== 'ready' || stored === undefined || !getUser()) return;
  const items = getItems();
  if (!items.length) return;
  const kinds = kindsHere();
  if (!kinds.length) return;
  const values = progress(items, getSeriesTotals());
  const saved = cleanTrophies(stored);
  const obtenus = { ...saved.obtenus };
  let changed = false;

  // « Annuler » juste après le geste : le palier qu'il avait donné se retire, son annonce aussi.
  const undoOpen = Boolean(document.querySelector('.undo-bar button'));
  for (const [id, { before, niveau, at }] of recent) {
    if (Date.now() - at > UNDO_WINDOW && !undoOpen) { recent.delete(id); continue; }
    if (levelOf(id, values[id] ?? 0) < niveau) {
      if (before) obtenus[id] = before;
      else delete obtenus[id];
      recent.delete(id);
      queue.splice(0, queue.length, ...queue.filter((entry) => entry.id !== id));
      changed = true;
    }
  }

  const fresh = newLevels(values, obtenus, kinds);
  if (stored === null) {
    // Première fois : une seule cérémonie, à la vitrine ; aucune date inventée.
    for (const { id, niveau } of fresh) obtenus[id] = { niveau, date: null };
    saveTrophies({ obtenus, ceremonie: !fresh.length });
    if (fresh.length) announce({ id: '', text: fresh.length > 1 ? `Vous avez ${fresh.length} trophées.` : 'Vous avez un trophée.', link: 'Les voir' });
    return;
  }
  for (const { id, niveau } of fresh) {
    recent.set(id, { before: obtenus[id] ?? null, niveau, at: Date.now() });
    obtenus[id] = withLevel(obtenus[id], niveau, localDay());
    queue.splice(0, queue.length, ...queue.filter((entry) => entry.id !== id));
    announce({ id, niveau, text: announceText(id, niveau), link: 'Voir' });
    changed = true;
  }
  if (changed) saveTrophies({ obtenus, ceremonie: saved.ceremonie });
}

/** Une annonce dans la même zone, à son tour (aussi pour la première rencontre du gardien, js/ui/guardian-watch.js). */
export function announce(entry) {
  queue.push(entry);
  if (!pump) pump = setInterval(show, RETRY);
}

/** Une annonce affichée ou en attente : le gardien ne passe pas en même temps. */
export const announcing = () => queue.length > 0 || !document.getElementById('trophy-note').hidden;

/** L'écran vient de changer, ou l'on est en haut de page sans rien toucher. */
const calm = () => window.scrollY < 8 && idleFor() > CALM;

function show({ arriving = false } = {}) {
  if (!queue.length) {
    clearInterval(pump);
    pump = 0;
    return;
  }
  const note = document.getElementById('trophy-note');
  if (location.hash.split('?')[0] === '#/trophees') queue.splice(0, queue.length, ...queue.filter(({ href }) => href)); // la vitrine montre déjà les trophées
  if (queue[0]?.href?.split('?')[0] === location.hash.split('?')[0]) queue.shift(); // on y est
  if (!queue.length || busy() || !note.hidden || !(arriving || calm())) return;
  const [first, ...others] = queue[0].href ? queue.splice(0, 1) : queue.filter((entry) => !entry.href);
  const { text, link, href = '#/trophees' } = first;
  if (href === '#/trophees') queue.splice(0, queue.length, ...queue.filter((entry) => entry.href));
  note.hidden = false; // avant le texte, pour qu'il soit annoncé
  const won = [first, ...others].filter((entry) => entry.niveau); // S197 : la médaille elle-même, trois au plus
  note.classList.toggle('has-medal', won.length > 0);
  note.replaceChildren(
    won.length ? el('span', { className: 'note-medals', 'aria-hidden': 'true' }, ...won.slice(0, 3).map(({ id, niveau }) => medal(id, niveau))) : '',
    el('span', {}, others.length ? `${others.length + 1} nouveaux trophées.` : text),
    el('a', { href: first.niveau && !others.length ? `#/trophees?id=${first.id}` : href }, others.length ? 'Les voir' : link),
    el('button', { type: 'button', className: 'link', 'aria-label': 'Fermer l\'annonce', onclick: hide }, 'Fermer'));
  navigator.vibrate?.(40);
}
function hide() {
  const note = document.getElementById('trophy-note');
  note.hidden = true;
  note.replaceChildren();
}

/** Lancé une fois par l'application. */
export function watchTrophies() {
  window.addEventListener('hashchange', () => {
    hide(); // elle a été vue sur l'écran qu'on quitte
    setTimeout(() => show({ arriving: true })); // après le dessin du nouvel écran
  });
  timer = setTimeout(check, SETTLE); // même sans changement à venir
  subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(check, SETTLE);
  });
}
