// Le dessin du gardien (docs/brief-gardien.md § 8) : un livre rond, dont la tranche dessine un croissant ; deux lunes, qui sont ses yeux
// et les points du « ö ». SVG écrit à la main, décoratif : ce qu'il porte est toujours dit à côté. Couleurs dans css/themes.css (--gardien-*).
//
// Le crayonné vient de filtres SVG, coûteux à recalculer. Chaque pièce qui bouge est donc un calque, dessiné une fois : on n'anime que
// les calques (transform, opacity ; css/guardian.css, et orbiter ici), jamais ce qu'ils contiennent. Seules les graduations de l'anneau,
// sans filtre, se redessinent.

import { SALLES } from '../style.js';
import { bend, ovalPath } from './guardian-globe.js';

const SVG = 'http://www.w3.org/2000/svg';
function shape(tag, attrs, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children.flat().filter(Boolean));
  return node;
}
const path = (className, d) => shape('path', { class: className, d });
const disc = (className, cx, cy, r) => shape('circle', { class: className, cx, cy, r });
const oval = (className, cx, cy, rx, ry) => shape('ellipse', { class: className, cx, cy, rx, ry });
const group = (transform, ...children) => shape('g', { transform }, ...children);
const at = (x, y, scale, ...children) => group(`translate(${x} ${y}) scale(${scale})`, ...children);
const round = (number) => Number(number.toFixed(1));
const starPath = (x, y, r) => {
  const near = r * 0.22;
  const points = [[0, -r], [near, -near], [r, 0], [near, near], [0, r], [-near, near], [-r, 0], [-near, -near]];
  return `M${points.map(([dx, dy]) => `${round(x + dx)} ${round(y + dy)}`).join('L')}Z`;
};
const star = (className, x, y, r) => path(className, starPath(x, y, r));

let drawn = 0; // plusieurs dessins dans une page : chacun ses filtres et ses découpes
/** Trait tremblé (trait) et, pour le corps, gouache grenue (matiere) ; leurs teintes viennent du thème. */
function filters(id, painted, zone, manner = 'crayonne') {
  // Une petite pièce donne sa zone, [x, y, largeur, hauteur] : en pourcentage, le tremblé déborderait et serait rogné.
  const area = zone ? { filterUnits: 'userSpaceOnUse', x: zone[0], y: zone[1], width: zone[2], height: zone[3] } : { x: '-5%', y: '-5%', width: '110%', height: '110%' };
  const peint = manner === 'peint'; // un bord presque net, et des coups de pinceau au lieu du grain
  const noise = (baseFrequency, seed, result) => shape('feTurbulence', { type: 'fractalNoise', baseFrequency, numOctaves: 2, seed, result });
  const tint = (from, gain, offset, className, result) => [
    shape('feColorMatrix', { in: from, type: 'matrix', values: `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${gain} ${offset}`, result: `${result}-alpha` }),
    shape('feFlood', { class: className }),
    shape('feComposite', { in2: `${result}-alpha`, operator: 'in', result }),
  ];
  return shape('defs', {},
    shape('filter', { id: `${id}-trait`, ...area }, noise(peint ? '.02' : '.028', 7, 'bruit'),
      shape('feDisplacementMap', { in: 'SourceGraphic', in2: 'bruit', scale: peint ? 2.4 : 4.2, xChannelSelector: 'R', yChannelSelector: 'G' })),
    painted && shape('filter', { id: `${id}-matiere`, ...area }, noise(peint ? '.02 .3' : '.62', 4, 'fin'), tint('fin', peint ? 1.5 : 2.6, peint ? -0.8 : -1.62, 'g-grain', 'grain'), noise(peint ? '.012 .1' : '.022', 9, 'large'), tint('large', peint ? 1.6 : 2.6, peint ? -0.75 : -1.05, 'g-lavis', 'lavis'),
      shape('feMerge', { result: 'tout' }, ...['SourceGraphic', 'lavis', 'grain'].map((from) => shape('feMergeNode', { in: from }))),
      shape('feComposite', { in: 'tout', in2: 'SourceAlpha', operator: 'in' })));
}

/** Un même être, trois mains : crayonné au Cabinet, jouet peint au Rayonnage, estampe au Classique. Mêmes pièces, mêmes places, mêmes
    mouvements ; seule la façon de les dessiner change. La gravure n'a pas de filtre : son trait est net. */
const MANNERS = { cabinet: 'crayonne', rayonnage: 'peint', classique: 'grave' };
const mannerOf = (style) => MANNERS[style] ?? 'crayonne';

/** Une tige : ocre cernée, pour rester visible devant le corps de nuit. */
const stick = (d) => [path('g-tige-bord', d), path('g-tige', d)];
/** Un satellite par goût, autour de (0, 0) : [ce qu'on en dit, son dessin]. */
const SATELLITES = {
  fusee: ['une petite sonde à antennes', () => [...stick('M-5-4L-15-10M-6 0L-17-2M-4 5L-13 11'), disc('g-ivoire g-trait', 0, 0, 6.5), path('g-fin', 'M1 6Q5 3 5-3'), disc('g-ruban', -1.5, -1.5, 1.6)]],
  navire: ['un bateau de papier', () => [path('g-ivoire g-trait', 'M-12 1L-8 9H8L12 1L5 2L0-10L-5 2Z'), path('g-fin', 'M0-10V8M2-3L4 1')]],
  lune: ['un croissant et son étoile', () => [path('g-ocre g-trait', 'M4-11A11 11 0 1 0 4 11A13 13 0 0 1 4-11Z'), path('g-fin', 'M-6-5L-3-4M-7 0H-4M-6 5L-3 4'), star('g-ocre', 8, 0, 4)]],
  tentacule: ['un tentacule', () => [path('g-corps g-trait', 'M-7 11C-9 2-4-1-2-6C0-12 9-12 9-5C9 0 3 0 3-4C3-6 5-7 6-5C5-8 2-6 2-3C2 2 7 4 5 11Z'), disc('g-ivoire', -3, 6, 1.4), disc('g-ivoire', -1, 1, 1.2), disc('g-ivoire', 1, -4, 0.9)]],
  dragon: ['un œuf de dragon', () => [path('g-ruban g-trait', 'M0-12C7-10 10-2 9 4C8 10 4 12 0 12C-4 12-8 10-9 4C-10-2-7-10 0-12Z'), path('g-fin', 'M-7-3Q-4 1 0-3Q4 1 7-3M-9 3Q-5 7-1 3Q4 7 8 3M-3-8Q0-5 4-8')]],
  loupe: ['une loupe', () => [...stick('M4 4L11 12'), disc('g-ivoire g-trait', -2, -3, 8), path('g-trait', 'M-6-5Q-4-8-1-8')]],
  crane: ['un petit crâne', () => [path('g-ivoire g-trait', 'M-5 10V5C-11 3-11-11 0-11C11-11 11 3 5 5V10Z'), disc('g-encre', -4, -2, 2.4), disc('g-encre', 4, -2, 2.4), path('g-trait', 'M0 2V4M-2 7V10M2 7V10')]],
  epee: ['une épée', () => [path('g-ivoire g-trait', 'M-2 4L-2-9L0-13L2-9L2 4Z'), path('g-ocre g-trait', 'M-7 4H7V7H-7Z'), ...stick('M0 8V13')]],
  hibou: ['une chouette', () => [path('g-ocre g-trait', 'M-8-11L-3-8H3L8-11V3C8 9 4 12 0 12C-4 12-8 9-8 3Z'), disc('g-ivoire g-trait', -3.5, -3, 3), disc('g-ivoire g-trait', 3.5, -3, 3), path('g-fin', 'M-1 1L0 3L1 1M-4 6Q-2 8 0 6Q2 8 4 6')]],
  plume: ['une plume', () => [path('g-ivoire g-trait', 'M-8 11C-10-1-2-11 9-12C10-3 4 7-6 8Z'), path('g-fin', 'M-9 13C-5 4 0-4 7-10M-4 4L2 3M-2 0L5-2')]],
  chat: ['un chat', () => [path('g-corps g-trait', 'M-9-11L-4-7H4L9-11V2C9 8 5 11 0 11C-5 11-9 8-9 2Z'), disc('g-ivoire', -4, 0, 1.7), disc('g-ivoire', 4, 0, 1.7), path('g-fin g-clair', 'M-8 5L-3 5M8 5L3 5')]],
  masque: ['un masque', () => [path('g-ivoire g-trait', 'M-9-10Q0-6 9-10V0C9 7 4 11 0 11C-4 11-9 7-9 0Z'), path('g-trait', 'M-6-3Q-4-5-2-3M2-3Q4-5 6-3M-4 3Q0 8 4 3')]],
  fleur: ['une fleur', () => [...[0, 1, 2, 3, 4].map((turn) => disc('g-ruban g-trait', round(6.5 * Math.sin(turn * 1.2566)), round(-6.5 * Math.cos(turn * 1.2566)), 4.4)), disc('g-ocre g-trait', 0, 0, 3.6)]],
  livre: ['un petit livre', () => [path('g-ruban g-trait', 'M-8-10H8V10H-8Z'), path('g-ivoire g-trait', 'M8-10L11-8V11L8 10Z'), path('g-fin', 'M-5-10V10M-2-5H5M-2-2H5')]],
};
const satelliteOf = (motif) => SATELLITES[motif] ?? ['une petite lune', () => [disc('g-ivoire g-trait', 0, 0, 7)]];
export const satelliteText = (motif) => satelliteOf(motif)[0];
export const hasSatellite = (motif) => Object.hasOwn(SATELLITES, motif);

/** L'objet du médaillon, un par salle, à plat autour de (0, 0) : [ce qu'on en dit, ses tracés, que js/ui/guardian-globe.js enroule]. */
export const OBJECTS = {
  livres: ['un livre ouvert', [['g-ivoire g-trait', 'M0-7C-5-11-13-11-17-9V9C-12 7-5 7 0 11C5 7 12 7 17 9V-9C13-11 5-11 0-7Z'], ['g-fin', 'M0-7V11M-14-5Q-8-6-3-3M-14 0Q-8-1-3 2M3-3Q8-6 14-5M3 2Q8-1 14 0']]],
  bd: ['une bulle', [['g-ivoire g-trait', 'M-12-13H12Q17-13 17-8V3Q17 8 12 8H2L-6 16L-5 8H-12Q-17 8-17 3V-8Q-17-13-12-13Z'], ['g-fin', 'M-11-6H11M-11-1H5']]],
  jdr: ['un dé', [['g-ocre g-trait', 'M0-18L16-9V9L0 18L-16 9V-9Z'], ['g-trait', 'M0-18L-10 5H10ZM-10 5L-16-9M10 5L16-9M0 18L-10 5M0 18L10 5'], ['g-fin', 'M11 8L14 6M8 12L13 9M-12 4L-14 2']]],
  musique: ['un disque', [['g-ruban g-trait', ovalPath(0, 0, 17)], ['g-fin', ovalPath(0, 0, 13)], ['g-fin', ovalPath(0, 0, 10)], ['g-ivoire g-trait', ovalPath(0, 0, 5.5)], ['g-encre', ovalPath(0, 0, 1.4)]]],
  films: ['une bobine', [['g-ocre g-trait', ovalPath(0, 0, 17)], ...[0, 1, 2, 3, 4].map((turn) => ['g-creux', ovalPath(round(10 * Math.sin(turn * 1.2566)), round(-10 * Math.cos(turn * 1.2566)), 3.8)]), ['g-encre', ovalPath(0, 0, 2)]]],
  jeux: ['un pion', [['g-ocre g-trait', 'M0-17C4.1-17 7.5-13.6 7.5-9.5C7.5-7.3 6.5-5.4 5-4Q6 6 12 11V16H-12V11Q-6 6-5-4C-6.5-5.4-7.5-7.3-7.5-9.5C-7.5-13.6-4.1-17 0-17Z'], ['g-fin', 'M4 0Q5 7 9 12M-11 13H11']]],
};
export const objectText = (salle) => OBJECTS[salle][0];

const BODY = 'M118 88C152 84 173 108 172 139C173 170 151 190 121 190C90 191 67 170 68 139C67 110 87 91 118 88Z';
/** Un trait de page, du plat de couverture (0) au bord du corps (1) : ensemble, ils font le croissant. */
const leaf = (t) => {
  const [a, b, c, d] = [[152, 181], [108, 97], [155, 186], [168, 178]].map(([from, to]) => round(from + (to - from) * t));
  return `M134 89C${a} ${b} ${c} ${d} 138 189`;
};
const LEAVES = Array.from({ length: 8 }, (_, index) => leaf((index + 0.7) / 8.4)).join('');
const HATCHES = Array.from({ length: 17 }, (_, index) => {
  const y = 104 + index * 5;
  return `M${round(121.5 - 52 * Math.sqrt(1 - ((y - 139) / 52) ** 2 || 0))} ${y}q${5 + ((index * 5) % 4)} 3 ${9 + ((index * 7) % 6)} 2`;
}).join('');

const MOST_STARS = 14;
/** Étoiles du médaillon, teintées par salle : leur nombre évoque les volumes, il ne les compte pas. Elles laissent le centre à l'objet. */
function stars(rooms, held) {
  const total = rooms.reduce((sum, { nombre }) => sum + nombre, 0);
  if (!total) return [];
  const count = Math.min(MOST_STARS, Math.ceil(Math.sqrt(total) * 0.6));
  // Une part à chaque salle, la plus fournie d'abord ; les salles s'entremêlent.
  const left = rooms.map(({ salle, nombre }) => ({ salle, share: nombre / total, given: 0 }));
  return Array.from({ length: count }, (_, index) => {
    const next = left.reduce((best, room) => (room.share * (index + 1) - room.given > best.share * (index + 1) - best.given ? room : best));
    next.given += 1;
    const angle = index * 2.4;
    const away = held ? 18.5 : 18 * Math.sqrt((index + 0.4) / count);
    return path(`g-star g-etoile is-${next.salle}`, bend(starPath(away * Math.cos(angle), away * 1.1 * Math.sin(angle), 2 + (index % 3) * 0.6)));
  });
}

// --- L'anneau : une ellipse vue de biais. Ce qui le parcourt part de la gauche, passe devant, puis revient derrière le corps. ---

const RING = { x: 120, y: 152, rx: 86, ry: 17, tilt: (-9 * Math.PI) / 180 };
const LAP = 60000; // ms pour un tour
const STEPS = 72;
/** Points de l'anneau : [{ x, y, part }], part : le chemin déjà fait, de 0 à 1. Tout y avance à la même allure que les graduations. */
const LOOP = (() => {
  const flat = Array.from({ length: STEPS + 1 }, (_, index) => {
    const turn = Math.PI - (index * 2 * Math.PI) / STEPS;
    return [RING.rx * Math.cos(turn), RING.ry * Math.sin(turn)];
  });
  let done = 0;
  const lengths = flat.map(([x, y], index) => (done += index ? Math.hypot(x - flat[index - 1][0], y - flat[index - 1][1]) : 0));
  return flat.map(([x, y], index) => ({
    x: RING.x + x * Math.cos(RING.tilt) - y * Math.sin(RING.tilt), y: RING.y + x * Math.sin(RING.tilt) + y * Math.cos(RING.tilt), part: lengths[index] / done,
  }));
})();
const HALF = STEPS / 2;

const ring = (half, ...classNames) => group(`rotate(-9 ${RING.x} ${RING.y})`, ...classNames.map((className) => shape('path', {
  class: className, d: `M34 152A86 17 0 0 ${half === 'fond' ? 1 : 0} 206 152`, pathLength: 240,
})));

const SMALL = 44; // côté du calque d'un satellite
const place = ({ x, y }) => `translate(${round(((x - SMALL / 2) / SMALL) * 100)}%, ${round(((y - 22 - SMALL / 2) / SMALL) * 100)}%)`;
/** Fait tourner un satellite, parti à start (0 à 1) : une copie devant le corps, une derrière, chacune visible sur sa moitié du tour. */
function orbiter(node, start, half) {
  const seen = (index) => ((index < HALF) === (half === 'devant') ? 1 : 0);
  const now = LOOP.findLastIndex(({ part }) => part <= start);
  node.style.transform = place(LOOP[now]);
  node.style.opacity = seen(now);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const frame = (index, opacity) => ({ transform: place(LOOP[index]), opacity, offset: LOOP[index].part });
  node.animate([
    ...LOOP.slice(0, HALF + 1).map((_, index) => frame(index, seen(0))),
    ...LOOP.slice(HALF).map((_, index) => frame(HALF + index, seen(HALF))),
  ], { duration: LAP, iterations: Infinity, delay: -start * LAP });
}
/** Départ, sur l'anneau, des grains : un par autre salle garnie, à sa teinte. Les satellites partent des deux bouts. */
const BEADS = [0.1, 0.62, 0.2, 0.84, 0.36];

const WING = () => [path('g-ivoire g-trait', 'M76 122C62 90 34 72 6 74C10 82 15 87 20 90C12 91 8 94 4 98C12 104 19 106 26 107C20 110 17 114 16 119C27 123 36 122 43 121C40 126 40 130 41 134C54 138 66 136 76 134Z'),
  path('g-fin', 'M72 122C58 101 36 86 14 79M71 126C54 112 34 104 13 99M71 129C56 121 40 118 24 117M72 132C62 129 54 129 47 131')];
/** Les barbes de l'aile gravée, en éventail depuis l'épaule. */
const BARBS = [[32, 88], [25, 86], [20, 91], [13, 93], [9, 97], [17, 101], [26, 106], [20, 112], [21, 117], [31, 119], [42, 121], [42, 127], [46, 132], [56, 133], [64, 134]]
  .flatMap(([x, y]) => [0, 4].map((down) => [[0.34, 0.56], [0.64, 0.9]].map(([from, to]) => `M${round(78 + (x - 78) * from)} ${round(124 + (y + down - 124) * from)}L${round(78 + (x - 78) * to)} ${round(124 + (y + down * 0.5 - 124) * to)}`).join(''))).join('');
const wing = (manner) => (manner === 'crayonne' ? WING() : [
  WING()[0],
  manner === 'peint' ? path('g-ocre', 'M76 122C70 108 62 100 51 94C44 106 45 121 53 134.500C62 135 70 135 76 134Z') : path('g-taille', BARBS),
  path('g-fin', manner === 'peint' ? 'M50 107L20 90M46 119L26 107M49 129L43 121' : 'M72 122C58 101 36 86 14 79M71 126C54 112 34 104 13 99M71 129C56 121 40 118 24 117M72 132C62 129 54 129 47 131'),
]);
const sky = (points) => [path('g-lien', `M${points.map((point) => point.join(' ')).join('L')}`), ...points.map(([x, y], index) => star('g-ocre', x, y, index % 2 ? 3 : 5))];

const RIBBON = () => [path('g-ruban g-trait', 'M139 184C157 191 151 204 166 210C181 216 184 230 181 246L173 239L165 245C167 234 166 226 158 221C143 213 146 199 131 190Z'), path('g-fin', 'M148 195Q152 206 164 214M170 219Q175 227 174 236')];
const RIBBON_CUTS = Array.from({ length: 13 }, (_, index) => (index < 6 ? `M${140 + index * 2.4} ${188 + index * 3.1}l${7 - index * 0.4} -1.5` : `M${163 + (index - 6) * 1.1} ${213 + (index - 6) * 4.2}l${8 + (index - 6) * 0.5} -2`)).join('');
const ribbon = (manner) => (manner === 'crayonne' ? RIBBON() : [
  RIBBON()[0],
  manner === 'peint' ? path('g-ocre', 'M168 217C177 222 179 232 176.5 242L173 239L170.5 240.600C173 231 171 224 163 219Z') : path('g-taille', RIBBON_CUTS),
  path('g-fin', 'M151 199Q156 208 166 211'),
]);
// --- Ses perles : un fil qui part du signet, et s'allonge avec elles ---

const STRAND = [[150, 187], [196, 184], [178, 218], [214, 240]]; // courbe de Bézier
const PEARL_STEP = 8.4;
const PEARL_TINTS = ['g-ivoire', 'g-ruban', 'g-ivoire', 'g-ocre'];
const strandAt = (t) => [0, 1].map((axis) => [1, 3, 3, 1].reduce((sum, times, index) => sum + times * (1 - t) ** (3 - index) * t ** index * STRAND[index][axis], 0));
const STRAND_POINTS = Array.from({ length: 61 }, (_, index) => strandAt(index / 60));
/** Points du fil à égale distance ; au-delà de ce qu'il tient, les perles se serrent et rapetissent. */
function pearls(count) {
  if (!count) return [];
  let done = 0;
  const lengths = STRAND_POINTS.map((point, index) => (done += index ? Math.hypot(point[0] - STRAND_POINTS[index - 1][0], point[1] - STRAND_POINTS[index - 1][1]) : 0));
  const step = Math.min(PEARL_STEP, (done - 6) / count);
  const reach = (far) => STRAND_POINTS[Math.max(0, lengths.findIndex((length) => length >= far))];
  const last = 6 + step * (count - 1) + step / 2;
  return [
    path('g-trait g-fil', `M${STRAND_POINTS.filter((_, index) => lengths[index] <= last).map((point) => point.map(round).join(' ')).join('L')}`),
    ...Array.from({ length: count }, (_, index) => {
      const [x, y] = reach(6 + step * (index + 0.5)).map(round);
      const r = round(step * 0.46);
      return [disc(`${PEARL_TINTS[index % PEARL_TINTS.length]} g-trait`, x, y, r), disc('g-eclat', round(x - r * 0.3), round(y - r * 0.35), round(r * 0.25))];
    }).flat(),
  ];
}

// --- Son médaillon : un creux dans la couverture, qui en suit la rondeur (js/ui/guardian-globe.js) ---

const HOLLOW = bend(ovalPath(0, 0, 25, 27));
const HOLLOW_SHADE = bend(ovalPath(2.5, 3, 27, 29)); // le bord du haut, à gauche, y porte son ombre
const COIN = bend(ovalPath(0, 0, 21.5, 23.5));
const COIN_RAYS = Array.from({ length: 44 }, (_, index) => {
  const [x, y] = [Math.cos((index * Math.PI) / 22), Math.sin((index * Math.PI) / 22)];
  return bend(`M${round(22.4 * x)} ${round(24.4 * y)}L${round(24.3 * x)} ${round(26.3 * y)}`);
}).join('');
/** L'ombre du creux gravé : des tailles serrées, courtes, sous le bord du haut à gauche. */
const COIN_SHADE = Array.from({ length: 20 }, (_, index) => {
  const [x, y] = [Math.cos(Math.PI * (0.86 + index * 0.034)), Math.sin(Math.PI * (0.86 + index * 0.034))];
  const deep = 0.8 + 0.12 * Math.abs(index - 9.5) / 9.5;
  return bend(`M${round(21.5 * x)} ${round(23.5 * y)}L${round(21.5 * deep * x)} ${round(23.5 * deep * y)}`);
}).join('');
const DIAMONDS = bend('M0-31L3-27L0-24L-3-27ZM0 24L3 27L0 31L-3 27Z');
/** Le creux et son cerclage. */
const hollow = (id, manner) => (manner === 'grave' ? [path('g-ocre g-trait', HOLLOW), path('g-taille', COIN_RAYS), path('g-creux g-trait', COIN), path('g-taille', COIN_SHADE)] : [
  path('g-creux', HOLLOW),
  shape('g', { 'clip-path': `url(#${id}-creux)` }, path('g-creux-ombre', HOLLOW_SHADE)),
  manner === 'crayonne' ? path('g-cercle-bord', HOLLOW) : null, path('g-cercle', HOLLOW), manner === 'crayonne' ? path('g-ocre', DIAMONDS) : null,
]);
/** Le médaillon entier ; hollow y découpe son ombre par `${id}-creux`, défini une fois par medallionClip. */
const medallionClip = (id) => shape('clipPath', { id: `${id}-creux` }, path('', HOLLOW));
const medallion = (id, manner, { traits, rooms }) => [...hollow(id, manner), ...stars(rooms, traits.objet), ...(traits.objet ? OBJECTS[traits.objet.motif][1].map(([className, d]) => path(className, bend(d, 0.92))) : [])];

const LEGS_ZONE = [84, 180, 70, 66];
const LEGS = { gauche: ['M104 187L100 206L104 230', 'M104 230l-12 3M104 230l-5 6M104 230l7 5'], droite: ['M133 187L138 207L133 230', 'M133 230l-7 5M133 230l5 6M133 230l12 3'] };

/** Peint : une toile bleue, son ombre au dos, deux filets d'or. Le médaillon est repris deux fois : dans la toile, puis par-dessus en
    transparence, pour que les coups de pinceau passent sur lui sans le brouiller. */
const SHADOW = 'M118 88C87 91 67 110 68 139C67 167 90 191 121 190C97 180 83 162 83 139C83 116 96 98 118 88Z';
const paintedBody = (id, { whole, ...worn }) => [
  whole ? medallionClip(id) : null,
  shape('g', { filter: `url(#${id}-matiere)` }, path('g-corps', BODY), path('g-ombre', SHADOW), whole ? medallion(id, 'peint', worn) : []),
  whole ? [
    shape('g', { opacity: 0.6 }, medallion(id, 'peint', worn)),
    shape('g', { 'clip-path': `url(#${id}-creux)`, opacity: 0.3 }, path('g-ombre', SHADOW)),
    shape('clipPath', { id: `${id}-corps` }, path('', BODY)),
    shape('g', { 'clip-path': `url(#${id}-corps)` }, [98, 172].map((y) => path('g-dore', `M66 ${y - 4}Q100 ${y + 6} 146 ${y - 3}`)),
      path('g-ivoire', 'M134 86C152 108 155 168 138 192L200 200V80Z'), [0.3, 0.56, 0.82].map((t) => path('g-paupiere-trait', leaf(t))), path('g-trait g-bord-corps', leaf(0))),
  ] : [],
  path('g-trait g-bord-corps', BODY),
].flat();

/** Gravé : le plat est ombré par des tailles qui suivent sa rondeur, croisées vers le dos ; le médaillon est cerclé comme une monnaie, son
    creux ombré de tailles courtes. */
const PARALLELS = Array.from({ length: 38 }, (_, index) => {
  const y = 90 + index * 2.7;
  return `M62 ${round(y - 2)}Q100 ${round(y + 3 + (y - 139) * 0.13)} 150 ${round(y - 3)}`;
}).join('');
const MERIDIANS = Array.from({ length: 11 }, (_, index) => {
  const out = 51 + index * 3.3;
  return `M${round(112 + index * 0.9)} 90C${round(out)} 104 ${round(out)} 174 ${round(113 + index * 0.9)} 189`;
}).join('');
const FOLIOS = Array.from({ length: 13 }, (_, index) => leaf((index + 0.7) / 13.5)).join('');
const engravedBody = (id, { whole, ...worn }) => [
  path('g-corps', BODY),
  shape('clipPath', { id: `${id}-corps` }, path('', BODY)),
  shape('g', { 'clip-path': `url(#${id}-corps)` }, path('g-taille', PARALLELS), path('g-taille', MERIDIANS),
    whole ? [path('g-ivoire', 'M134 86C152 108 155 168 138 192L200 200V80Z'), path('g-fin', FOLIOS), path('g-trait', leaf(0))] : []),
  path('g-trait', BODY),
  whole ? medallion(id, 'grave', worn) : [],
].flat();

/** Le livre rond, sans rien de ce qui bouge autour de lui. */
const pencilledBody = (id, { whole, ...worn }) => [
  whole ? medallionClip(id) : null,
  shape('g', { filter: `url(#${id}-matiere)` }, path('g-corps', BODY)),
  whole ? [
    shape('clipPath', { id: `${id}-corps` }, path('', BODY)),
    shape('g', { 'clip-path': `url(#${id}-corps)` }, path('g-ivoire', 'M134 86C152 108 155 168 138 192L200 200V80Z'), path('g-fin', LEAVES), path('g-trait', leaf(0)), path('g-fin g-clair', HATCHES),
      [111, 141, 171].flatMap((y) => [path('g-nerf', `M64 ${y - 3}Q76 ${y + 3} 87 ${y + 3}`), path('g-dore', `M66 ${y - 7}Q77 ${y - 2} 87 ${y - 2}M66 ${y + 2}Q77 ${y + 7} 87 ${y + 7}`)])),
  ] : [],
  path('g-trait', BODY),
  whole ? [
    path('g-trait', 'M133 86Q140 85 146 88M137 191Q144 191 149 187'),
    ...medallion(id, 'crayonne', worn),
  ] : [],
].flat();

const BODIES = { crayonne: pencilledBody, peint: paintedBody, grave: engravedBody };

const MOONS = { gauche: { x: 97, y: 58, r: 18, side: -1 }, droite: { x: 141, y: 53, r: 15, side: 1 } };
/** Son regard éveillé, en trois calques pour que la pupille se promène seule : le globe, la pupille, les paupières. Une lune grande ouverte,
    curieuse ; l'autre plissée d'en bas, taquine. Paupières : [bord du haut côté tempe, côté nez, bord du bas], en rayons depuis le centre. */
const LIDS = { gauche: [-0.62, -0.7, null], droite: [-0.62, -0.3, 0.62] };
const AWAKE = {
  globe: (id, where, manner) => moon(id, where, 'globe', manner),
  pupille: (id, { x, y, r }) => [disc('g-encre', x, round(y + r * 0.05), round(r * 0.36)), disc('g-ivoire', round(x - r * 0.13), round(y - r * 0.09), round(r * 0.12)), disc('g-ivoire', round(x + r * 0.13), round(y + r * 0.17), round(r * 0.06))],
  paupieres: (id, { x, y, r, side }) => {
    const [temple, nose, under] = LIDS[side < 0 ? 'gauche' : 'droite'];
    const [out, inner] = [x + side * (r + 3), x - side * (r + 3)];
    return [
      shape('clipPath', { id: `${id}-lune` }, disc('', x, y, r)),
      shape('g', { 'clip-path': `url(#${id}-lune)` },
        path('g-paupiere g-trait', `M${out} ${y - r - 4}H${inner}V${round(y + r * nose)}Q${x} ${round(y + r * ((temple + nose) / 2 - 0.16))} ${out} ${round(y + r * temple)}Z`),
        under === null ? null : path('g-paupiere g-trait', `M${out} ${y + r + 4}H${inner}V${round(y + r * (under + 0.16))}Q${x} ${round(y + r * (under - 0.2))} ${out} ${round(y + r * (under + 0.1))}Z`)),
      shape('circle', { class: 'g-trait', cx: x, cy: y, r }),
    ];
  },
};
/** Une lune entière : 'globe' (sans pupille), 'lourde' (il s'endort : paupière à mi-hauteur), 'close' ou 'ouverte'. */
function moon(id, { x, y, r, side }, look, manner) {
  const [cuts, reach] = manner === 'grave' ? [13, 0.5] : [6, 0.66]; // la gravure ombre plus serré, et plus loin
  const hatches = Array.from({ length: cuts }, (_, index) => {
    const line = y - r * 0.55 + index * r * (1.2 / (cuts - 1));
    const half = Math.sqrt(r * r - (line - y) ** 2);
    return `M${round(x + side * half)} ${round(line)}L${round(x + side * half * (reach + (manner === 'grave' && index % 2 ? 0.2 : 0)))} ${round(line + 1)}`;
  }).join('');
  const lid = round(y + r * 0.04);
  const glint = manner === 'crayonne' ? null : disc('g-ivoire', round(x - r * 0.09), round(y + r * 0.07), round(r * 0.075));
  const shade = manner === 'peint' ? path('g-paupiere', `M${x} ${y - r}A${r} ${r} 0 0 ${side > 0 ? 1 : 0} ${x} ${y + r}A${round(r * 1.25)} ${round(r * 1.25)} 0 0 ${side > 0 ? 0 : 1} ${x} ${y - r}Z`) : null;
  return [
    disc('g-ivoire g-trait', x, y, r), shade,
    ...(look === 'close'
      ? [path('g-trait', `M${round(x - r * 0.62)} ${y + 1}Q${x} ${round(y + r * 0.55)} ${round(x + r * 0.62)} ${y + 1}`), path('g-fin', `M${round(x - r * 0.4)} ${round(y + r * 0.3)}l-1.5 3M${x} ${round(y + r * 0.36)}v3.4M${round(x + r * 0.4)} ${round(y + r * 0.3)}l1.5 3`)]
      : look === 'globe' ? [] : [disc('g-encre', x, round(y + r * (look === 'lourde' ? 0.3 : 0.16)), round(r * (look === 'lourde' ? 0.27 : 0.2))), look === 'lourde' ? null : glint,
        look === 'lourde' ? [shape('clipPath', { id: `${id}-lune` }, disc('', x, y, r)),
          shape('g', { 'clip-path': `url(#${id}-lune)` }, path('g-paupiere g-trait', `M${x - r - 3} ${y - r - 4}H${x + r + 3}V${lid}Q${x} ${round(lid + r * 0.22)} ${x - r - 3} ${lid}Z`),
            manner === 'grave' ? path('g-taille', Array.from({ length: 5 }, (_, index) => `M${x - r} ${round(lid - 2 - index * 2.3)}Q${x} ${round(lid - 2 - index * 2.3 + r * 0.2)} ${x + r} ${round(lid - 2 - index * 2.3)}`).join('')) : null)] : []].flat()),
    manner === 'peint' ? null : path('g-fin', hatches),
    shape('circle', { class: 'g-trait', cx: x, cy: y, r }),
    path('g-fin', `M${round(x - side * r * 0.55)} ${round(y + r * 0.5)}a2 1.6 0 1 0 3 0`),
  ].filter(Boolean);
}

// --- Ses accessoires, quand il passe (js/ui/guardian-gestures.js) : un calque chacun, dans le même repère que lui ; le sol est à 254 ---

const tome = (x, top, wide, className) => () => [path(`${className} g-trait`, `M${x} ${top}H${x + wide}V258H${x}Z`), path('g-dore', `M${x + 3} ${top + 9}H${x + wide - 3}M${x + 3} ${top + 13}H${x + wide - 3}M${x + 3} 246H${x + wide - 3}`)];
const PROPS = {
  drapeau: () => [...stick('M214 258V166'), path('g-ruban g-trait', 'M215 168Q224 164 236 173Q226 178 236 187Q224 184 215 189Z')],
  livre: tome(12, 194, 18, 'g-ruban'),
  tome1: tome(24, 200, 12, 'g-ruban'), tome2: tome(38, 192, 14, 'g-ivoire'), tome3: tome(54, 206, 11, 'g-ocre'),
  ouvert: () => [path('g-ivoire g-trait', 'M120 236C104 224 82 224 66 230V262H174V230C158 224 136 224 120 236Z'), path('g-fin', 'M120 236V260M76 236Q94 232 112 240M76 243Q94 239 112 247M128 240Q146 232 164 236M128 247Q146 239 164 243')],
  loupe: () => [...stick('M159 71L180 95'), path('g-verre', 'M117 53a24 24 0 1 0 48 0a24 24 0 1 0-48 0'), shape('circle', { class: 'g-tige-bord', cx: 141, cy: 53, r: 24 }), shape('circle', { class: 'g-tige is-large', cx: 141, cy: 53, r: 24 })],
  oeil: () => [disc('g-ivoire g-trait', 141, 53, 20), disc('g-encre', 141, 57, 7.5), disc('g-ivoire', 138, 54, 2), path('g-fin', 'M126 42Q140 32 156 42')],
  etoile: () => [star('g-ocre g-trait', 204, 134, 17), star('g-ivoire', 204, 134, 7)],
  partant: () => [path('g-ruban g-trait', 'M84 118H158V142H84Q78 130 84 118Z'), path('g-ivoire g-trait', 'M90 122H158V138H90Q86 130 90 122Z'), path('g-fin', 'M92 127H157M91 131H157M92 135H157'), path('g-ocre g-trait', 'M136 137V154L140 150L144 154V137Z')],
};
export const PROP_NAMES = Object.keys(PROPS);
export function guardianProp(name, style) {
  const manner = mannerOf(style);
  drawn += 1;
  const id = `gardien-${drawn}-${name}`;
  return shape('svg', { viewBox: '0 22 240 232', class: `g-calque g-objet-tenu est-${manner}`, 'aria-hidden': 'true', focusable: 'false' },
    manner !== 'grave' && filters(id, false, [0, 22, 240, 240], manner), shape('g', manner === 'grave' ? {} : { filter: `url(#${id}-trait)` }, PROPS[name]()));
}

/** stage : 'lunes', 'silhouette' ou 'entier' (stageOf) ; traits : { coiffe, objet, ailes }, chacun { motif } ou null ; rooms : [{ salle, nombre }] ; perles : leur nombre ; style : 'cabinet', 'rayonnage' ou 'classique' ;
    hron : une de ses lunes se dédouble (brief § 5, le hrön de Borges : la copie n'est pas tout à fait pareille). */
export function guardianFigure({ stage, traits, rooms = [], perles = 0, hron = false, style }) {
  const manner = mannerOf(style);
  drawn += 1;
  let layers = 0;
  const box = (className, ...children) => {
    const node = document.createElement('div');
    node.className = className;
    node.append(...children.flat().filter(Boolean));
    return node;
  };
  /** Un calque ; draw rend ses pièces, au trait tremblé sauf si rough est faux. */
  const layer = (name, draw, { viewBox = '0 22 240 232', painted = false, rough = manner !== 'grave', zone = null } = {}) => {
    layers += 1;
    const id = `gardien-${drawn}-${layers}`;
    return shape('svg', { viewBox, class: `g-calque ${name}`, 'aria-hidden': 'true', focusable: 'false' },
      rough && filters(id, painted, zone, manner), shape('g', rough ? { filter: `url(#${id}-trait)` } : {}, draw(id)));
  };

  /** Une patte ; peinte, c'est une baguette de bois bordée. */
  const limb = (className, d) => [manner === 'peint' ? path(className.replace('g-patte', 'g-patte-bord'), d) : null, path(className, d)].filter(Boolean);
  const whole = stage === 'entier';
  const known = rooms.filter(({ salle }) => Object.hasOwn(SALLES, salle));
  const travellers = !whole || !traits.coiffe ? [] : [
    ...known.slice(1, 1 + BEADS.length).map(({ salle }, index) => [BEADS[index], () => [disc(`g-star is-${salle} g-trait`, 0, 0, 4.4)]]),
    [0, satelliteOf(traits.coiffe.motif)[1]],
    ...(traits.ailes ? [[0.5, satelliteOf(traits.ailes.motif)[1]]] : []),
  ];
  const orbit = (half) => (travellers.length ? [
    layer('', () => ring(half, 'g-orbe-bord', 'g-orbe')),
    layer(`g-tourne is-${half}`, () => ring(half, 'g-orbe-degres'), { rough: false }),
    ...travellers.map(([start, draw]) => {
      const node = layer('g-satellite', draw, { viewBox: `${-SMALL / 2} ${-SMALL / 2} ${SMALL} ${SMALL}`, zone: [-SMALL / 2, -SMALL / 2, SMALL, SMALL] });
      orbiter(node, start, half);
      return node;
    }),
  ] : []);
  const being = stage === 'lunes' ? null : box('g-etre',
    whole && traits.ailes ? [
      layer('g-ciel', () => [[[14, 40], [34, 26], [52, 36], [44, 56]], [[190, 40], [208, 28], [226, 38], [216, 58]], [[14, 196], [34, 212], [24, 236]]].flatMap(sky)),
      layer('g-aile is-gauche', () => wing(manner)), layer('g-aile is-droite', () => group('translate(240 -8) scale(-1 1)', ...wing(manner))),
    ] : [],
    orbit('fond'),
    whole ? layer('g-signet', () => [...pearls(perles), ...ribbon(manner)]) : null,
    ...Object.entries(LEGS).map(([side, [leg, foot]]) => box(`g-jambe is-${side}`, layer('g-pied', () => limb('g-patte is-fine', foot), { zone: LEGS_ZONE }), layer('', () => limb('g-patte', leg), { zone: LEGS_ZONE }))),
    layer('', (id) => BODIES[manner](id, { whole, traits, rooms: known }), { painted: true }),
    orbit('devant'));
  const eyes = Object.entries(MOONS).map(([side, where]) => box(`g-lune is-${side}`, [
    ...Object.entries(AWAKE).map(([part, draw]) => layer(`g-${part}`, (id) => draw(id, where, manner), { zone: [where.x - 26, where.y - 26, 52, 52] })),
    ...['lourde', 'close', 'ouverte'].map((look) => layer(`is-${look}`, (id) => moon(id, where, look, manner), { zone: [where.x - 26, where.y - 26, 52, 52] })),
  ]));
  const twin = hron ? layer('g-hron', (id) => Object.values(AWAKE).flatMap((draw) => draw(id, { x: 178, y: 58, r: 17, side: 1 }, manner)), { zone: [150, 30, 56, 56] }) : null;
  return box(`guardian-figure is-${stage} est-${manner}`, being, twin, ...eyes);
}
