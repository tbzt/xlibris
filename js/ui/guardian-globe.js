// La rondeur du gardien (docs/brief-gardien.md § 8) : ce qui est dessiné à plat sur sa couverture s'enroule sur une boule, vue d'un peu
// au-dessus comme son anneau. Sans quoi un médaillon semble posé devant lui.

const GLOBE = { x: 120, y: 139, r: 52.5 };
const TURN = (-21 * Math.PI) / 180; // la couverture regarde vers la gauche
const RISE = (-19 * Math.PI) / 180; // hauteur du médaillon
const VIEW = (13 * Math.PI) / 180; // on le voit d'un peu au-dessus

/** Un point de la couverture, à (u, v) du centre du médaillon, le long de la boule → [x, y] dans le dessin. */
export function onGlobe(u, v) {
  const latitude = RISE + v / GLOBE.r;
  const longitude = TURN + u / GLOBE.r;
  const depth = Math.cos(longitude) * Math.cos(latitude);
  return [GLOBE.x + GLOBE.r * Math.sin(longitude) * Math.cos(latitude), GLOBE.y + GLOBE.r * (Math.sin(latitude) * Math.cos(VIEW) + depth * Math.sin(VIEW))];
}

const write = (...points) => points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');

/** Enroule un tracé dessiné à plat autour de (0, 0). Commandes absolues M, L, H, V, Q, C et Z ; une droite y devient courbe. */
export function bend(d, scale = 1) {
  const put = ([x, y]) => onGlobe(x * scale, y * scale);
  let here = [0, 0];
  let start = here;
  const line = (to) => {
    const [a, b, middle] = [put(here), put(to), put([(here[0] + to[0]) / 2, (here[1] + to[1]) / 2])];
    here = to;
    return `Q${write([0, 1].map((axis) => 2 * middle[axis] - (a[axis] + b[axis]) / 2), b)}`;
  };
  return (d.match(/[A-Za-z][^A-Za-z]*/g) ?? []).map((part) => {
    const command = part[0];
    const numbers = (part.slice(1).match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    if (command === 'Z') { const back = line(start); return `${back}Z`; }
    if (command === 'H') return numbers.map((x) => line([x, here[1]])).join('');
    if (command === 'V') return numbers.map((y) => line([here[0], y])).join('');
    const points = Array.from({ length: numbers.length / 2 }, (_, index) => [numbers[index * 2], numbers[index * 2 + 1]]);
    if (command === 'M') {
      [here] = points;
      start = here;
      return `M${write(put(here))}${points.slice(1).map(line).join('')}`;
    }
    if (command === 'L') return points.map(line).join('');
    if (command !== 'Q' && command !== 'C') throw new Error(`Tracé non enroulable : ${command}`);
    here = points.at(-1);
    return `${command}${write(...points.map(put))}`;
  }).join('');
}

/** Un ovale à plat, en quatre courbes. */
export function ovalPath(x, y, rx, ry = rx) {
  const [kx, ky] = [rx * 0.5523, ry * 0.5523];
  return `M${x - rx} ${y}C${x - rx} ${y - ky} ${x - kx} ${y - ry} ${x} ${y - ry}C${x + kx} ${y - ry} ${x + rx} ${y - ky} ${x + rx} ${y}C${x + rx} ${y + ky} ${x + kx} ${y + ry} ${x} ${y + ry}C${x - kx} ${y + ry} ${x - rx} ${y + ky} ${x - rx} ${y}Z`;
}
