// L'allure des gestes du gardien (js/ui/guardian-gestures.js). Entre deux poses, le navigateur freinerait puis repartirait à chaque
// fois ; ici une courbe passe par toutes les poses sans à-coup, et ne ralentit que là où le mouvement change de sens ou s'arrête.
// Une pose marquée hit est un choc : on y arrive lancé, comme un livre qui tombe. Fonctions pures.

const REST = { x: 0, y: 0, turn: 0, size: 1 };
const FRAMES = 200; // une image clé par image affichée, à peu près : plus larges, elles se verraient comme de petits crans

/** 'translate(3%, -60%) rotate(-140deg)' → { x, y, turn, size }, en % et en degrés. */
export function readPose(transform = 'none') {
  const pose = { ...REST };
  for (const [, name, inside] of transform.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [a, b = 0] = inside.split(',').map(parseFloat);
    if (name === 'translate') Object.assign(pose, { x: a, y: b });
    else if (name === 'translateY') pose.y = a;
    else if (name === 'rotate') pose.turn = a;
    else if (name === 'scale') pose.size = a;
  }
  return pose;
}

/** Pente à chaque pose (interpolation cubique monotone) : nulle aux bouts, aux paliers, aux demi-tours et autour d'un choc. */
function slopes(times, values, hits) {
  const steps = values.slice(1).map((value, index) => (value - values[index]) / (times[index + 1] - times[index]));
  return values.map((_, index) => {
    const [before, after] = [steps[index - 1], steps[index]];
    if (before === undefined || after === undefined || before * after <= 0 || hits[index] || hits[index + 1] || hits[index - 1]) return 0;
    const [wide, next] = [times[index] - times[index - 1], times[index + 1] - times[index]];
    const [w1, w2] = [2 * next + wide, next + 2 * wide];
    return (w1 + w2) / (w1 / before + w2 / after);
  });
}
function curve(times, values, hits) {
  const slope = slopes(times, values, hits);
  return (time) => {
    const last = times.findLastIndex((known) => known <= time);
    const index = Math.min(last, times.length - 2);
    const span = times[index + 1] - times[index];
    const u = (time - times[index]) / span;
    const [from, to] = [values[index], values[index + 1]];
    if (hits[index + 1]) return from + (to - from) * u * u;
    if (hits[index]) return to + (from - to) * (1 - u) ** 2;
    return from * (1 + 2 * u) * (1 - u) ** 2 + slope[index] * span * u * (1 - u) ** 2 + to * u * u * (3 - 2 * u) + slope[index + 1] * span * u * u * (u - 1);
  };
}

const short = (number) => Number(number.toFixed(3));
/** Les poses d'un geste → ses images clés, assez serrées pour s'enchaîner à vitesse constante. */
export function smooth(poses, frames = FRAMES) {
  const times = poses.map(({ offset }, index) => offset ?? (index ? 1 : 0));
  const hits = poses.map(({ hit }) => Boolean(hit));
  const known = poses.map(({ transform }) => readPose(transform));
  const [x, y, turn, size] = Object.keys(REST).map((name) => curve(times, known.map((pose) => pose[name]), hits));
  const fades = poses.some(({ opacity }) => opacity !== undefined);
  const opacity = fades ? curve(times, poses.map((pose) => pose.opacity ?? 1), hits) : null;
  const moments = [...new Set([...Array.from({ length: frames + 1 }, (_, index) => index / frames), ...times])].sort((a, b) => a - b);
  return moments.map((time) => ({
    offset: time, easing: 'linear', transform: `translate(${short(x(time))}%, ${short(y(time))}%) rotate(${short(turn(time))}deg) scale(${short(size(time))})`,
    ...(opacity ? { opacity: short(opacity(time)) } : {}),
  }));
}
