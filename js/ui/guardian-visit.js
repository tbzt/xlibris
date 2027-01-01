// Le gardien passe dans la Collection (docs/brief-gardien.md § 5) : absent par défaut, deux ou trois secondes, dans un vide, puis il s'en
// va. Tout toucher le traverse et l'éclipse. Jamais pendant une saisie, une recherche, le défilement, une fiche ouverte, la caméra,
// « Annuler » ou une annonce ; jamais si les animations sont réduites, ni avant de l'avoir rencontré.

import { screenHash } from '../volume-link.js';
import { localDay } from '../day.js';
import { isOnShelf } from '../finds.js';
import { cleanGuardian, rooms, shownPearls, shownTraits, temperament } from '../guardian.js';
import { getGuardian, getItems, getLibrary, getSeriesTotals, getSettings, getStatus, subscribe } from '../store.js';
import { causeOf, cleanMemory, comes, gestureFor, moodOf, occasionOf, remember, signsOf, surprises } from '../visits.js';
import { busy, idleFor, onGesture } from './calm.js';
import { findSpot } from './free-spot.js';
import { guardianFigure, guardianProp } from './guardian-figure.js';
import { GESTURES } from './guardian-gestures.js';
import { smooth } from './guardian-motion.js';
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
let signs = null; // état d'avant le geste ; null : rien à comparer
let ours = false;
let library = null; // { id, at } : celle qui est ouverte, et depuis quand
let settling = 0;
let pump = 0;
let occasion = null; // { kind, cause, until }
let present = null; // de quoi le faire partir
let scrolledAt = 0;
let drawnAt = -Infinity;

const readMemory = () => {
  try { return cleanMemory(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}')); } catch { return cleanMemory(null); }
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const onCollection = () => screenHash(location.hash).split('?')[0] === '#/';
const welcome = () => growsHere() && getSettings().gardien === 'passe' && !reduced() && Boolean(cleanGuardian(getGuardian()).rencontre);

function quiet() {
  const typing = document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]');
  const searching = document.querySelector('input[type="search"]')?.value.trim();
  const layered = document.querySelector('.bulk-bar:not([hidden]), .held-ghost, .read-layer, .take-layer, .gather-layer, .is-carrying');
  return document.visibilityState === 'visible' && onCollection() && !typing && !searching && !layered && !busy() && !announcing()
    && idleFor() > STILL && Date.now() - scrolledAt > STILL;
}

function expect(kind, cause = null) {
  occasion = { kind, cause, until: Date.now() + WAIT[kind] };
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
  const { kind, cause } = occasion;
  const geste = visit(gestureFor(kind, moodOf(temperament(getItems()), Math.random()), memory.geste, cause));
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
  const { duration, shown, poses, looks = [], props = [] } = GESTURES[name];
  const clean = cleanGuardian(getGuardian());
  const figure = guardianFigure({ stage: 'entier', traits: shownTraits(clean), perles: shownPearls(clean).length, rooms: rooms(getItems().filter(isOnShelf)), style: getSettings().style });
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
  // Tout attend sur la première pose, caché, le temps d'être dessiné ; puis tout part ensemble.
  const plays = [];
  const move = (node, steps) => {
    const play = node.animate(smooth(steps), { duration, fill: 'both' });
    play.pause();
    plays.push(play);
    return play;
  };
  for (const { name: prop, carried, origin = '50% 50%', poses: steps } of props) {
    const node = guardianProp(prop, getSettings().style);
    node.style.transformOrigin = origin;
    (carried ? body : box).append(node);
    move(node, steps);
  }
  document.body.append(box);
  const play = move(body, poses.map((pose) => ({ ...pose, transform: lift(pose.transform) })));
  let eyes = [];
  const start = () => {
    if (!box.isConnected || leaving) return;
    plays.forEach((each) => each.play());
    eyes = looks.map(([when, look]) => setTimeout(() => {
      box.classList.toggle('is-greeted', look === 'is-greeted');
      box.classList.toggle('is-drowsy', look === 'is-drowsy' || (look && box.classList.contains('is-drowsy')));
      box.classList.toggle('is-dozing', look === 'is-dozing' || (look === 'is-greeted' && box.classList.contains('is-dozing'))); // ses yeux s'ouvrent par-dessus
    }, duration * when));
  };

  let leaving = false;
  const gone = () => {
    eyes.forEach(clearTimeout);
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
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(start)));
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
  if (kind && comes(kind, readMemory(), localDay())) expect(kind, causeOf(signs, now));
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
