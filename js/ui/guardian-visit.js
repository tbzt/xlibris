// Le gardien passe dans la Collection (docs/brief-gardien.md § 5) : absent par défaut, deux ou trois secondes, dans un vide, puis il s'en
// va. Tout toucher le traverse et l'éclipse. Jamais pendant une saisie, une recherche, le défilement, une fiche ouverte, la caméra,
// « Annuler » ou une annonce ; jamais si les animations sont réduites, ni avant de l'avoir rencontré.

import { localDay } from '../day.js';
import { isOnShelf } from '../finds.js';
import { cleanGuardian, rooms, shownPearls, shownTraits, temperament } from '../guardian.js';
import { getGuardian, getItems, getLibrary, getSeriesTotals, getSettings, getStatus, subscribe } from '../store.js';
import { cleanMemory, comes, gestureFor, occasionOf, remember, signsOf, surprises } from '../visits.js';
import { busy, idleFor, onGesture } from './calm.js';
import { findSpot } from './free-spot.js';
import { guardianFigure } from './guardian-figure.js';
import { SEEN_KEY, growsHere } from './guardian-watch.js';
import { announcing } from './trophy-watch.js';

const SETTLE = 1700; // ms sans changement : après la note d'un trait nouveau (js/ui/guardian-watch.js)
const HANDS = 10000; // ms : un changement si près d'un geste est le nôtre, sinon il vient d'un autre appareil
const ARRIVAL = 8000; // ms après l'ouverture d'une bibliothèque : volumes et lectures finissent d'arriver, ce n'est pas un geste
const STILL = 2500; // ms sans geste ni défilement
const RETRY = 1000;
const WAIT = { rare: 300000, ordinaire: 300000, surprise: 45000 }; // ms : passé ce délai, l'occasion est oubliée
const REOPEN = 1800000; // ms entre deux tirages : rouvrir l'écran ne retente pas sa chance
const FIGURE = 232 / 240;
const EYES = 0.42; // part du dessin que montrent ses seuls yeux

const rise = (percent, turn = 0) => `translateY(${percent}%) rotate(${turn}deg)`;
const OUT = { transform: rise(104) };
/** Chaque geste : durée, part du dessin à montrer, et ses poses (offset, transform). */
const GESTURES = {
  guetter: { duration: 2600, shown: EYES, poses: [OUT, { offset: 0.16, transform: rise(60) }, { offset: 0.3, transform: rise(64) }, { offset: 0.5, transform: rise(60, -2) }, { offset: 0.84, transform: rise(60, 2) }, OUT] },
  pencher: { duration: 2900, shown: 1, poses: [OUT, { offset: 0.2, transform: rise(2) }, { offset: 0.42, transform: rise(2, -7) }, { offset: 0.62, transform: rise(2, 6) }, { offset: 0.82, transform: rise(2) }, OUT] },
  grimper: { duration: 3000, shown: 1, poses: [OUT, { offset: 0.1, transform: rise(66, 6) }, { offset: 0.17, transform: rise(70, 4) }, { offset: 0.27, transform: rise(34, -6) }, { offset: 0.34, transform: rise(38, -4) }, { offset: 0.44, transform: rise(2) },
    { offset: 0.72, transform: rise(2) }, { offset: 0.78, transform: rise(8) }, { offset: 0.84, transform: rise(0) }, OUT] },
  flotter: { duration: 3000, shown: 1, poses: [OUT, { offset: 0.28, transform: rise(4) }, { offset: 0.52, transform: rise(0, 180) }, { offset: 0.72, transform: rise(3, 186) }, OUT] },
  saluer: { duration: 3000, shown: 1, greets: true, poses: [OUT, { offset: 0.16, transform: rise(0) }, { offset: 0.24, transform: rise(4) }, { offset: 0.84, transform: rise(3) }, OUT] },
};

let signs = null; // état d'avant le geste ; null : rien à comparer
let ours = false;
let library = null; // { id, at } : celle qui est ouverte, et depuis quand
let settling = 0;
let pump = 0;
let occasion = null; // { kind, until }
let present = null; // de quoi le faire partir
let scrolledAt = 0;
let drawnAt = -Infinity;

const readMemory = () => {
  try { return cleanMemory(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}')); } catch { return cleanMemory(null); }
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const onCollection = () => location.hash.split('?')[0] === '' || location.hash.split('?')[0] === '#/';
const welcome = () => growsHere() && getSettings().gardien === 'passe' && !reduced() && Boolean(cleanGuardian(getGuardian()).rencontre);

function quiet() {
  const typing = document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]');
  const searching = document.querySelector('input[type="search"]')?.value.trim();
  const layered = document.querySelector('.bulk-bar:not([hidden]), .held-ghost, .read-layer, .take-layer, .gather-layer, .is-carrying');
  return document.visibilityState === 'visible' && onCollection() && !typing && !searching && !layered && !busy() && !announcing()
    && idleFor() > STILL && Date.now() - scrolledAt > STILL;
}

function expect(kind) {
  occasion = { kind, until: Date.now() + WAIT[kind] };
  pump ||= setInterval(attempt, RETRY);
}
function forget() {
  occasion = null;
  clearInterval(pump);
  pump = 0;
}

function attempt() {
  if (!occasion || Date.now() > occasion.until || !welcome()) {
    forget();
    signs = null; // l'état d'après devient celui d'avant
    look();
    return;
  }
  if (present || !quiet()) return;
  const memory = readMemory();
  const { kind } = occasion;
  const geste = visit(gestureFor(kind, temperament(getItems()).id, memory.geste));
  if (!geste) return; // pas de vide ici : peut-être plus loin
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(remember(memory, kind, geste, localDay()))); } catch { /* sans mémoire, il viendra un peu plus souvent */ }
  forget();
  signs = null;
  look();
}

/** Le montre une fois, par ce geste, ou par ses seuls yeux si la place manque. → le geste fait, ou null s'il n'y a pas de vide. */
export function visit(geste) {
  const sizes = innerWidth < 640 ? [76, 60] : [104, 80];
  for (const name of new Set([geste, 'guetter'])) {
    for (const width of sizes) {
      const spot = findSpot({ width, height: Math.round(width * FIGURE * GESTURES[name].shown) });
      if (spot) {
        perform(name, spot);
        return name;
      }
    }
  }
  return null;
}

function perform(name, { left, top, width, height }) {
  const { duration, shown, poses, greets } = GESTURES[name];
  const clean = cleanGuardian(getGuardian());
  const figure = guardianFigure({ stage: 'entier', traits: shownTraits(clean), perles: shownPearls(clean).length, rooms: rooms(getItems().filter(isOnShelf)) });
  const whole = Math.round(width * FIGURE);
  const box = document.createElement('div');
  box.className = 'guardian-visit';
  box.setAttribute('aria-hidden', 'true');
  Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  const body = document.createElement('div');
  body.style.height = `${whole}px`;
  // Un geste qui ne montre que ses yeux se joue dans une fenêtre plus basse : même course, comptée depuis le haut.
  const lift = shown < 1 ? (transform) => transform.replace(/translateY\(([\d.]+)%\)/, (_, percent) => `translateY(${Number(percent) >= 100 ? 45 : Number(percent) - 58}%)`) : (transform) => transform;
  body.append(figure);
  box.append(body);
  document.body.append(box);
  const play = body.animate(poses.map((pose) => ({ ...pose, transform: lift(pose.transform), easing: 'ease-in-out' })), { duration, delay: 60, fill: 'both' });
  if (greets) setTimeout(() => box.classList.add('is-greeted'), duration * 0.2);

  let leaving = false;
  const gone = () => {
    stop();
    window.removeEventListener('scroll', leave, true);
    window.removeEventListener('hashchange', gone);
    box.remove();
    present = null;
  };
  /** Un geste, un défilement : il s'éclipse aussitôt. */
  function leave() {
    if (leaving) return;
    leaving = true;
    box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(gone, gone);
  }
  const stop = onGesture(leave);
  window.addEventListener('scroll', leave, true);
  window.addEventListener('hashchange', gone);
  present = leave;
  play.finished.then(() => { if (!leaving) gone(); }, () => {});
}

/** Après un changement : est-ce une occasion ? « Annuler » ramène l'état d'avant, et l'occasion disparaît. */
function look() {
  if (!welcome() || !getItems().length) {
    signs = null;
    return;
  }
  const now = signsOf(getItems(), getSeriesTotals(), getGuardian());
  if (!signs || !ours) {
    if (!occasion || occasion.kind === 'surprise') signs = now;
    return;
  }
  ours = false;
  const kind = occasionOf(signs, now);
  if (kind && comes(kind, readMemory(), localDay())) expect(kind);
  else {
    if (occasion?.kind !== 'surprise') forget();
    signs = now;
  }
}

/** La Collection vient de s'ouvrir : une surprise, rarement. */
function open() {
  if (!onCollection() || !welcome() || occasion || performance.now() - drawnAt < REOPEN) return;
  drawnAt = performance.now();
  if (surprises(readMemory(), localDay(), Math.random())) expect('surprise');
}

/** Lancé une fois par l'application. */
export function watchVisits() {
  window.addEventListener('scroll', () => { scrolledAt = Date.now(); }, { passive: true, capture: true });
  window.addEventListener('hashchange', open);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') open(); else present?.(); });
  const later = () => {
    const id = getStatus() === 'ready' ? getLibrary()?.id ?? null : null;
    if (id !== (library?.id ?? null)) {
      library = id && { id, at: Date.now() };
      signs = null;
      ours = false;
      forget();
    } else if (library && Date.now() - library.at > ARRIVAL && idleFor() < HANDS) ours = true;
    clearTimeout(settling);
    settling = setTimeout(() => { look(); open(); }, SETTLE);
  };
  later();
  subscribe(later);
}
