// Le guet des trophées (S107, docs/proposition-ressenti-2.md § 2.3) : après chaque geste, les valeurs se recalculent d'après les
// fiches ; un palier nouveau s'enregistre et s'annonce, par surprise, une annonce à la fois, dans une zone role="status",
// jamais par-dessus la caméra ni le bandeau « Annuler ». Annuler le geste juste après retire le palier qu'il avait donné.
//
// Première fois (aucun document) : les paliers déjà acquis s'enregistrent sans date et sans alertes en série ; une seule ligne
// invite à la vitrine, où ils se découvrent (js/ui/trophies.js).
//
// En bibliothèque partagée (tranché le 2026-12-24) : la collection n'avance que dans une bibliothèque dont on est propriétaire ;
// lectures et prêts, partout — pourvu que les lectures affichées soient les siennes (personne sans compte : rien).

import { localDay } from '../day.js';
import { getItems, getLibrary, getLibraryReader, getSeriesTotals, getStatus, getTrophies, getUser, saveTrophies, subscribe } from '../store.js';
import { announceText, cleanTrophies, levelOf, newLevels, progress } from '../trophies.js';
import { el } from './dom.js';

const SETTLE = 1500; // ms sans changement avant de compter : la collection a fini d'arriver
const UNDO_WINDOW = 12000; // ms : un palier tout juste gagné se retire si le geste est annulé
const SHOWN = 6000; // ms d'affichage d'une annonce
const RETRY = 1000;

let timer = 0;
let pump = 0;
const queue = []; // [{ id, niveau, text, link }]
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
    obtenus[id] = { niveau, date: localDay() };
    queue.splice(0, queue.length, ...queue.filter((entry) => entry.id !== id));
    announce({ id, text: announceText(id, niveau), link: 'Voir' });
    changed = true;
  }
  if (changed) saveTrophies({ obtenus, ceremonie: saved.ceremonie });
}

function announce(entry) {
  queue.push(entry);
  if (!pump) pump = setInterval(show, RETRY);
  show();
}

/** Rien par-dessus la caméra du Scanner ni le bandeau « Annuler » : on attend. */
const busy = () => Boolean(document.querySelector('.undo-bar, .trophy-note'))
  || [...document.querySelectorAll('video')].some((video) => !video.hidden && video.srcObject);

function show() {
  if (!queue.length) {
    clearInterval(pump);
    pump = 0;
    return;
  }
  if (busy()) return;
  const { text, link } = queue.shift();
  const note = el('div', { className: 'trophy-note', role: 'status' },
    el('span', {}, text), el('a', { href: '#/trophees', onclick: () => note.remove() }, link));
  document.body.append(note);
  navigator.vibrate?.(40);
  setTimeout(() => note.remove(), SHOWN);
}

/** Lancé une fois par l'application. */
export function watchTrophies() {
  timer = setTimeout(check, SETTLE); // même sans changement à venir
  subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(check, SETTLE);
  });
}
