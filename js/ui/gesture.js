// Le socle des gestes (S154, docs/proposition-direction.md) : une valeur de 0 à 1 par geste. Le doigt la tient, le clic et le
// clavier l'envoient à son but ; un ressort l'y mène, et on peut toujours la reprendre ou l'inverser en chemin.

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => reducedMotion.matches;
export const lerp = (from, to, at) => from + (to - from) * at;
export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/**
 * paint(x) dessine l'état ; go(to, done) y mène, set(x) l'y pose (sous le doigt), stop() s'arrête là.
 * done n'est appelé qu'une fois arrivé : un go() suivant l'oublie. Animations réduites : l'état final, tout de suite.
 */
export function spring(value, paint, { force = 190, damping = 26 } = {}) {
  const state = { x: value, speed: 0, to: value };
  let frame = 0;
  let last = 0;
  let after = null;
  const arrive = () => {
    frame = 0;
    Object.assign(state, { x: state.to, speed: 0 });
    paint(state.x);
    const done = after;
    after = null;
    done?.();
  };
  const tick = (now) => {
    const span = Math.min(.032, Math.max(.001, (now - last) / 1000));
    last = now;
    for (let step = 0; step < 4; step += 1) {
      state.speed += (force * (state.to - state.x) - damping * state.speed) * (span / 4);
      state.x += state.speed * (span / 4);
    }
    if (Math.abs(state.to - state.x) < .001 && Math.abs(state.speed) < .02) return arrive();
    frame = requestAnimationFrame(tick); // avant paint : dessiner peut arrêter le geste
    return paint(state.x);
  };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; after = null; state.speed = 0; };
  return {
    state,
    stop,
    set(x) { stop(); Object.assign(state, { x, to: x }); paint(x); },
    go(to, done = null) {
      state.to = to;
      after = done;
      if (calm()) { cancelAnimationFrame(frame); arrive(); return; }
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    },
  };
}
