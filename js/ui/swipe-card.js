// Trancher d'un glissement (S110, docs/proposition-ressenti-2.md § 2.6) : la carte suit le doigt, penche un peu, montre son
// tampon ; relâchée au-delà du seuil (js/upkeep.js, swipeOutcome), elle sort de son côté, sinon elle revient. Le défilement
// vertical reste au navigateur (touch-action: pan-y) : un geste vertical annule tout. Les boutons font la même chose
// (decide) ; jamais pour une suppression.

import { swipeOutcome } from '../upkeep.js';

const FLY_MS = 240;
const LEAN_SHARE = 1 / 6; // le tampon paraît avant le seuil, pour annoncer le côté
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * card : l'élément qui glisse ; onDecide('garder' | 'ecarter') est appelé une fois la carte sortie.
 * → decide(outcome), pour les boutons : même sortie que le geste.
 */
export function attachSwipe(card, onDecide) {
  let start = null; // { x, y, t, id }
  let dragging = false;
  let last = null;
  let done = false;
  const place = (dx, animate) => {
    card.style.transition = animate ? `transform ${FLY_MS}ms ease-out` : 'none';
    card.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 40}deg)` : '';
    const width = card.offsetWidth || 1;
    card.dataset.lean = dx >= width * LEAN_SHARE ? 'garder' : dx <= -width * LEAN_SHARE ? 'ecarter' : '';
  };
  const decide = (outcome) => {
    if (done || !outcome) return;
    done = true;
    card.dataset.lean = outcome;
    if (reduced()) {
      onDecide(outcome);
      return;
    }
    const away = (outcome === 'garder' ? 1 : -1) * (card.offsetWidth + 80);
    place(away, true);
    card.dataset.lean = outcome;
    setTimeout(() => onDecide(outcome), FLY_MS);
  };
  card.addEventListener('pointerdown', (event) => {
    if (done || event.button !== 0 || event.target.closest('button, a, input, textarea, select')) return;
    start = { x: event.clientX, y: event.clientY, t: event.timeStamp, id: event.pointerId };
    last = { x: event.clientX, t: event.timeStamp };
  });
  card.addEventListener('pointermove', (event) => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { start = null; return; } // on fait défiler
      if (Math.abs(dx) < 6) return;
      dragging = true;
      try { card.setPointerCapture(event.pointerId); } catch { /* pointeur déjà levé : on suit sans capture */ }
      card.classList.add('is-dragging');
    }
    const speed = (event.clientX - last.x) / Math.max(1, event.timeStamp - last.t);
    last = { x: event.clientX, t: event.timeStamp, speed };
    place(dx, false);
  });
  const end = (event, cancelled) => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dragged = dragging;
    start = null;
    dragging = false;
    card.classList.remove('is-dragging');
    if (!dragged) return;
    const outcome = cancelled ? null : swipeOutcome(dx, card.offsetWidth, last?.speed ?? 0);
    if (outcome) decide(outcome);
    else place(0, !reduced()); // en deçà : elle revient
  };
  card.addEventListener('pointerup', (event) => end(event, false));
  card.addEventListener('pointercancel', (event) => end(event, true));
  return decide;
}
