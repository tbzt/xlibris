// La carte marine (S111, docs/proposition-ressenti-2.md § 2.7), premier temps : ce que l'on dessinerait sous les cases de
// l'archipel — lignes de profondeur autour des côtes et rose des vents —, d'après la carte calculée par js/drift.js, inchangé.
// Fonctions pures : une description, puis un balisage SVG en texte. Rien n'est encore branché dans l'archipel : la maquette
// (docs/maquette-carte-marine.html) et la mesure du coût (« Relever ma carte ») s'en servent.
//
// Une ligne de profondeur se trace sans calcul de décalage : le contour de chaque île, tracé large à l'encre (2d + 1) puis
// recouvert au papier (2d − 1), laisse un filet à la distance d de la côte. Toutes les îles d'un même niveau sont tracées
// ensemble : là où deux îles sont proches, leurs lignes se fondent en une seule côte.

/** Distances des lignes de profondeur à la côte, en unités de carte (une case fait 52). */
export const DEPTHS = [12, 30];
const ROSE_SHARE = 0.055; // rayon de la rose, en part du petit côté de la carte : lisible en plan général
const ROSE_MIN = 46;
const ROSE_MAX = 150;
const ROSE_ROOM = 1.5; // la place qu'elle demande, son N compris, en rayons

/** Points d'un contour (pour mesurer le coût) : un par commande du chemin. */
export const contourPoints = (contour) => (String(contour).match(/[MQLZ]/g) ?? []).length;

/**
 * La couche de mer d'une carte (archipelago) : { width, height, depths, coasts: [{ id, x, y, d }], rose: { x, y, r } | null,
 * points }. La rose va dans le coin le plus dégagé ; null si la carte est trop petite pour elle.
 */
export function seaLayer(map, { depths = DEPTHS } = {}) {
  const coasts = map.islands.map(({ id, x, y, contour }) => ({ id, x, y, d: contour }));
  return { width: map.width, height: map.height, depths: [...depths].sort((a, b) => b - a), coasts, rose: rosePlace(map), points: coasts.reduce((sum, { d }) => sum + contourPoints(d), 0) };
}

/** Coin le plus dégagé : celui dont le carré de la rose recouvre le moins d'île (rectangles des îles). */
function rosePlace({ width, height, islands }) {
  const r = Math.round(Math.min(ROSE_MAX, Math.max(ROSE_MIN, Math.min(width, height) * ROSE_SHARE)));
  const side = Math.round(2 * r * ROSE_ROOM);
  if (width < side * 2 || height < side * 1.5) return null;
  const corners = [[0, 0], [width - side, 0], [0, height - side], [width - side, height - side]];
  const overlap = ([cx, cy]) => islands.reduce((sum, island) => {
    const w = Math.max(0, Math.min(cx + side, island.x + island.width) - Math.max(cx, island.x));
    const h = Math.max(0, Math.min(cy + side, island.y + island.height) - Math.max(cy, island.y));
    return sum + w * h;
  }, 0);
  const [x, y] = corners.map((corner) => [corner, overlap(corner)]).sort((a, b) => a[1] - b[1])[0][0];
  return { x: x + side / 2, y: y + side / 2, r };
}

const escapeAttribute = (text) => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const fixed = (value) => Math.round(value * 10) / 10;

/** La rose des vents : deux cercles, huit rais, le nord marqué d'un N ; des filets seulement. */
export function roseMarkup({ x, y, r }) {
  const rays = Array.from({ length: 8 }, (_, index) => {
    const angle = (index * Math.PI) / 4;
    const long = index % 2 === 0 ? r : r * 0.62;
    const [sx, sy] = [Math.sin(angle), -Math.cos(angle)];
    const side = (index % 2 === 0 ? r * 0.16 : r * 0.1);
    const [px, py] = [Math.cos(angle) * side, Math.sin(angle) * side];
    return `M${fixed(x + sx * long)} ${fixed(y + sy * long)}L${fixed(x + px)} ${fixed(y + py)}L${fixed(x - px)} ${fixed(y - py)}Z`;
  }).join('');
  return `<g class="sea-rose"><circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r * 0.78)}"/><circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r * 0.7)}"/><path d="${rays}"/><text x="${fixed(x)}" y="${fixed(y - r * 1.08)}" font-size="${fixed(r * 0.36)}">N</text></g>`;
}

/**
 * Le balisage SVG de la couche (texte) : par niveau, du plus loin au plus près, les contours à l'encre puis au papier ; la rose.
 * « --d » : la distance, d'où css/shelf.css tire l'épaisseur selon le zoom (« --z »), pour un filet d'un pixel à toute échelle ;
 * rien à redessiner quand on zoome. hatch : largeur des hachures le long des côtes (gravure du Classique), 0 pour aucune.
 * Les couleurs viennent du thème par les classes (.sea-ink, .sea-paper) : aucune couleur ici.
 */
export function seaMarkup(layer, { hatch = 0 } = {}) {
  const shapes = layer.coasts.map(({ id, x, y, d }) => `<path data-coast="${escapeAttribute(id)}" transform="translate(${fixed(x)} ${fixed(y)})" d="${d}"/>`).join('');
  const levels = layer.depths.map((depth) => `<g class="sea-ink" style="--d:${depth}" stroke-width="${2 * depth + 1}">${shapes}</g><g class="sea-paper" style="--d:${depth}" stroke-width="${2 * depth - 1}">${shapes}</g>`).join('');
  return `<svg class="sea" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="${layer.width}" height="${layer.height}" viewBox="0 0 ${layer.width} ${layer.height}">${levels}${hatch ? `<g class="sea-hatch" stroke-width="${2 * hatch}">${shapes}</g>` : ''}${layer.rose ? roseMarkup(layer.rose) : ''}</svg>`;
}

/* --- L'eau (deuxième maquette) : « que ça fasse plus mer » --- */

/** Largeurs des aplats autour de chaque côte, du large à la plage, en unités de carte. */
export const SHOALS = { slope: 58, surf: 31, shoal: 27, sand: 8 };
const WAVE = 72; // longueur d'une vague dessinée
const WAVE_STEP = [210, 118]; // une vague au plus par maille
const WAVE_CLEAR = SHOALS.slope + 6; // distance gardée aux îles

/** Tirage fixe d'après la maille : la mer est la même à chaque ouverture. */
const drawAt = (i, j, salt) => {
  const value = Math.sin(i * 127.1 + j * 311.7 + salt * 74.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Vagues au large : [{ x, y }], jamais sur une île, ses hauts-fonds ou la rose ; margin : mer au-delà de la carte, de chaque côté. */
export function wavesOf(map, rose = null, { margin = 0 } = {}) {
  const blocks = map.islands.map(({ x, y, width, height }) => [x - WAVE_CLEAR, y - WAVE_CLEAR, x + width + WAVE_CLEAR, y + height + WAVE_CLEAR]);
  if (rose) blocks.push([rose.x - rose.r * 1.2, rose.y - rose.r * 1.6, rose.x + rose.r * 1.2, rose.y + rose.r * 1.2]);
  const waves = [];
  const [stepX, stepY] = WAVE_STEP;
  for (let j = Math.floor(-margin / stepY); j * stepY < map.height + margin; j += 1) {
    for (let i = Math.floor(-margin / stepX); i * stepX < map.width + margin; i += 1) {
      if (drawAt(i >> 1, j >> 1, 3) + drawAt(i, j, 4) < 0.95) continue; // par bancs, avec des plages d'eau calme
      const x = i * stepX + Math.abs(j % 2) * (stepX / 2) + drawAt(i, j, 1) * 70;
      const y = j * stepY + 20 + drawAt(i, j, 2) * 50;
      if (blocks.some(([left, top, right, bottom]) => x + WAVE > left && x < right && y + 10 > top && y - 10 < bottom)) continue;
      waves.push({ x, y });
    }
  }
  return waves;
}

const wavePath = ({ x, y }) => `M${fixed(x)} ${fixed(y)}q${WAVE / 8} -13 ${WAVE / 4} 0t${WAVE / 4} 0t${WAVE / 4} 0t${WAVE / 4} 0`;

/**
 * La mer en aplats : fond qui remonte, écume, haut-fond, plage, puis les vagues en deux houles et la rose. Des aplats
 * seulement (ni dégradé, ni ombre) ; toutes les couleurs viennent du thème par les classes.
 */
export function waterMarkup(layer, waves = []) {
  const shapes = layer.coasts.map(({ id, x, y, d }) => `<path data-coast="${escapeAttribute(id)}" transform="translate(${fixed(x)} ${fixed(y)})" d="${d}"/>`).join('');
  const bands = Object.entries(SHOALS).map(([name, distance]) => `<g class="sea-${name}" stroke-width="${2 * distance}">${shapes}</g>`).join('');
  const swell = [0, 1].map((side) => `<path class="sea-wave" d="${waves.filter((_, index) => index % 2 === side).map(wavePath).join('')}"/>`).join('');
  return `<svg class="sea is-water" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="${layer.width}" height="${layer.height}" viewBox="0 0 ${layer.width} ${layer.height}">${bands}${swell}${layer.rose ? roseMarkup(layer.rose) : ''}</svg>`;
}
