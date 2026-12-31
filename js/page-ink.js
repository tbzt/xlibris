// L'encre d'une page photographiée (S172, repris sur de vraies pages) : ce qu'il reste une fois retirés le papier, son ombre et ses aplats.
// Le papier est estimé par une « fermeture » (le plus clair autour, puis le plus sombre de ces clairs) : un trait plus fin que la fenêtre
// disparaît, un bord d'ombre ou une image non. Fonctions pures, sur des tableaux ; les lignes d'abord, pour rester rapide sur un téléphone.

/** Le plus clair (max) ou le plus sombre dans une fenêtre carrée de rayon r, en temps constant par point (van Herk). */
export function extreme(source, width, height, r, max) {
  if (r < 1) return source.slice();
  const best = max ? (a, b) => (a > b ? a : b) : (a, b) => (a < b ? a : b);
  const size = 2 * r + 1;
  const pad = max ? 0 : 255;
  const rows = new Uint8Array(source.length);
  const length = width + 2 * r;
  const [ahead, back] = [new Uint8Array(length), new Uint8Array(length)];
  const line = new Uint8Array(length).fill(pad);
  for (let y = 0; y < height; y += 1) {
    const start = y * width;
    line.set(source.subarray(start, start + width), r);
    for (let i = 0; i < length; i += 1) ahead[i] = i % size ? best(ahead[i - 1], line[i]) : line[i];
    for (let i = length - 1; i >= 0; i -= 1) back[i] = i === length - 1 || (i + 1) % size === 0 ? line[i] : best(back[i + 1], line[i]);
    for (let x = 0; x < width; x += 1) rows[start + x] = best(back[x], ahead[x + 2 * r]);
  }
  // Même calcul de haut en bas, une ligne entière à la fois
  const out = new Uint8Array(source.length);
  const tall = height + 2 * r;
  const [down, up] = [new Uint8Array(tall * width), new Uint8Array(tall * width)];
  const at = (i, x) => (i < r || i >= height + r ? pad : rows[(i - r) * width + x]);
  for (let i = 0; i < tall; i += 1) for (let x = 0; x < width; x += 1) down[i * width + x] = i % size ? best(down[(i - 1) * width + x], at(i, x)) : at(i, x);
  for (let i = tall - 1; i >= 0; i -= 1) for (let x = 0; x < width; x += 1) up[i * width + x] = i === tall - 1 || (i + 1) % size === 0 ? at(i, x) : best(up[(i + 1) * width + x], at(i, x));
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) out[y * width + x] = best(up[y * width + x], down[(y + 2 * r) * width + x]);
  return out;
}

/** Moyenne dans une fenêtre carrée de rayon r. */
export function mean(source, width, height, r) {
  if (r < 1) return source.slice();
  const rows = new Float32Array(source.length);
  for (let y = 0; y < height; y += 1) {
    const start = y * width;
    let [sum, count] = [0, 0];
    for (let x = -r; x < width; x += 1) {
      if (x + r < width) { sum += source[start + x + r]; count += 1; }
      if (x - r - 1 >= 0) { sum -= source[start + x - r - 1]; count -= 1; }
      if (x >= 0) rows[start + x] = sum / count;
    }
  }
  const out = new source.constructor(source.length);
  const sums = new Float32Array(width);
  let count = 0;
  for (let y = -r; y < height; y += 1) {
    if (y + r < height) { count += 1; for (let x = 0; x < width; x += 1) sums[x] += rows[(y + r) * width + x]; }
    if (y - r - 1 >= 0) { count -= 1; for (let x = 0; x < width; x += 1) sums[x] -= rows[(y - r - 1) * width + x]; }
    if (y >= 0) for (let x = 0; x < width; x += 1) out[y * width + x] = sums[x] / count;
  }
  return out;
}

/** L'encre d'un canal (0 à 255) ajoutée à ink, qui garde pour chaque point le canal où elle se voit le mieux : un orange pâle ne se voit qu'en bleu. */
export function addInk(ink, channel, width, height, r) {
  const soft = mean(channel, width, height, 1); // le grain
  const paper = extreme(extreme(soft, width, height, r, true), width, height, r, false);
  for (let i = 0; i < ink.length; i += 1) {
    const light = paper[i] < 24 ? 24 : paper[i];
    const value = 255 * (1 - soft[i] / light);
    if (value > ink[i]) ink[i] = value;
  }
}

const CELL = 4; // le contraste local se mesure sur une image quatre fois plus petite
const FAINT = 64; // en deçà d'un quart de l'encre pleine, ce serait renforcer le grain du papier
/** Encre → gris pour le lecteur (texte sombre sur blanc), les lignes pâles remontées au niveau des autres. */
export function printed(ink, width, height, r) {
  const [cols, lines] = [Math.ceil(width / CELL), Math.ceil(height / CELL)];
  const peaks = new Uint8Array(cols * lines);
  for (let y = 0; y < height; y += 1) {
    const row = Math.floor(y / CELL) * cols;
    for (let x = 0; x < width; x += 1) {
      const cell = row + Math.floor(x / CELL);
      if (ink[y * width + x] > peaks[cell]) peaks[cell] = ink[y * width + x];
    }
  }
  const reach = Math.max(1, Math.round((2 * r) / CELL));
  const level = mean(extreme(peaks, cols, lines, reach, true), cols, lines, reach);
  const out = new Uint8Array(ink.length);
  for (let y = 0; y < height; y += 1) {
    const row = Math.floor(y / CELL) * cols;
    for (let x = 0; x < width; x += 1) {
      const share = ink[y * width + x] / Math.max(FAINT, level[row + Math.floor(x / CELL)]);
      out[y * width + x] = 255 * (1 - Math.min(1, Math.max(0, (share - 0.12) / 0.75)));
    }
  }
  return out;
}
