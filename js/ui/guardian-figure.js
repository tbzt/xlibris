// Le dessin du gardien (docs/brief-gardien.md § 8) : un corps rond, deux lunes, et les traits acquis, en pièces séparées. SVG écrit à la
// main, décoratif : ce qu'il porte est toujours dit à côté. Couleurs dans css/themes.css (--gardien-*), mouvements dans css/guardian.css.

import { SALLES } from '../style.js';

const SVG = 'http://www.w3.org/2000/svg';
function shape(tag, attrs, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}
const path = (className, d) => shape('path', { class: className, d });
const disc = (className, cx, cy, r) => shape('circle', { class: className, cx, cy, r });
const oval = (className, cx, cy, rx, ry) => shape('ellipse', { class: className, cx, cy, rx, ry });

/** Coiffes, sur le sommet du corps (y 103) : [ce qu'on en dit, derrière le corps, devant]. Un goût sans dessin à lui a la houppe. */
const HATS = {
  fusee: ['un anneau de planète', () => [path('g-ring', 'M135 122C126 96 246 90 246 116')], () => [path('g-ring', 'M135 122C142 140 250 134 246 116'), disc('g-gem', 243, 111, 6)]],
  navire: ['un bateau de papier', () => [], () => [path('g-paper g-line', 'M152 105L163 121Q190 112 217 121L228 105L207 107L190 84L173 107Z'), path('g-crease', 'M173 107Q190 102 207 107M190 84V104')]],
  lune: ['un bonnet de nuit', () => [], () => [path('g-wing g-line', 'M152 121C156 96 182 84 206 90C228 95 240 108 238 126C228 114 222 112 218 121Q186 106 152 121Z'), disc('g-paper', 238, 130, 6)]],
  tentacule: ['deux tentacules', () => [path('g-wing', 'M158 122C140 108 150 92 138 82C130 76 122 84 128 90C116 86 122 68 138 72C160 78 158 98 174 108ZM222 122C240 108 230 92 242 82C250 76 258 84 252 90C264 86 258 68 242 72C220 78 222 98 206 108Z')], () => []],
  dragon: ['deux cornes', () => [path('g-wing', 'M158 118C140 104 146 90 132 76C152 78 170 92 176 108ZM222 118C240 104 234 90 248 76C228 78 210 92 204 108Z')], () => []],
  loupe: ['une casquette de détective', () => [], () => [path('g-wing g-line', 'M156 118C156 92 224 92 224 118Q190 106 156 118Z'), path('g-object g-line', 'M156 118Q140 116 132 126Q150 130 166 115ZM224 118Q240 116 248 126Q230 130 214 115Z')]],
};
const TUFT = ['une houppe', () => [path('g-body', 'M178 110C168 96 176 88 170 78C184 82 188 90 188 98C192 88 200 86 208 88C200 94 202 104 200 112Z')], () => []];
const hatOf = (motif) => HATS[motif] ?? TUFT;
export const hatText = (motif) => hatOf(motif)[0];

/** L'objet tenu, un par salle : [ce qu'on en dit, son dessin entre les pattes]. */
const OBJECTS = {
  livres: ['un livre ouvert', () => [path('g-object g-line', 'M190 178L160 170V196L190 204L220 196V170Z'), path('g-paper', 'M190 181L165 174V192L190 199L215 192V174Z'), path('g-crease', 'M190 181V199')]],
  bd: ['une bulle', () => [path('g-paper g-line', 'M168 170H212Q220 170 220 178V190Q220 198 212 198H196L186 208L186 198H168Q160 198 160 190V178Q160 170 168 170Z'), path('g-crease', 'M169 180H211M169 188H200')]],
  jdr: ['un dé', () => [path('g-object g-line', 'M190 169L207 178V198L190 207L173 198V178Z'), path('g-crease', 'M190 169L179 192H201ZM179 192L173 178M201 192L207 178M190 207L179 192M190 207L201 192')]],
  musique: ['un disque', () => [disc('g-pupil g-rim', 190, 188, 19), disc('g-groove', 190, 188, 13), disc('g-object', 190, 188, 6.5), disc('g-pupil', 190, 188, 1.5)]],
  films: ['une bobine', () => [disc('g-object g-line', 190, 188, 19), ...[0, 1, 2, 3, 4].map((turn) => disc('g-pupil', 190 + 11 * Math.sin(turn * 1.2566), 188 - 11 * Math.cos(turn * 1.2566), 4)), disc('g-pupil', 190, 188, 2)]],
  jeux: ['un pion', () => [path('g-object g-line', 'M190 168A8 8 0 0 1 195 182Q197 194 205 200V206H175V200Q183 194 185 182A8 8 0 0 1 190 168Z')]],
};
export const objectText = (salle) => OBJECTS[salle][0];

const MOST_STARS = 26;
/** Étoiles de son corps, teintées par salle : leur nombre évoque les volumes, il ne les compte pas. rooms : [{ salle, nombre }]. */
function stars(rooms) {
  const total = rooms.reduce((sum, { nombre }) => sum + nombre, 0);
  if (!total) return [];
  const count = Math.min(MOST_STARS, Math.ceil(Math.sqrt(total) * 1.15));
  // Une part à chaque salle, la plus fournie d'abord ; les salles s'entremêlent.
  const left = rooms.map(({ salle, nombre }) => ({ salle, share: nombre / total, given: 0 }));
  return Array.from({ length: count }, (_, index) => {
    const next = left.reduce((best, room) => (room.share * (index + 1) - room.given > best.share * (index + 1) - best.given ? room : best));
    next.given += 1;
    const angle = index * 2.4;
    const away = 14 + 27 * Math.sqrt((index + 1) / (count + 1));
    return shape('circle', { class: `g-star is-${next.salle}`, cx: (190 + away * Math.cos(angle)).toFixed(1), cy: (148 + away * 0.94 * Math.sin(angle)).toFixed(1), r: 1.1 + (index % 3) * 0.5 });
  });
}

/** stage : 'lunes', 'silhouette' ou 'entier' (stageOf) ; traits : { coiffe, objet, ailes }, chacun { motif } ou null. */
export function guardianFigure({ stage, traits, rooms = [] }) {
  const whole = stage === 'entier';
  const hat = whole && traits.coiffe ? hatOf(traits.coiffe.motif) : null;
  const moons = shape('g', { class: `g-moons${hat ? ' is-high' : ''}` }, shape('g', { class: 'g-moons-float' }, disc('g-moon', 176, 87, 9.5), disc('g-moon', 204, 87, 9.5)));
  const body = stage === 'lunes' ? [] : [
    whole ? path('g-body g-tail', 'M226 158C262 176 274 150 294 160C316 171 304 196 322 200C296 208 288 186 270 190C246 196 228 188 216 174Z') : '',
    ...(whole && traits.ailes ? [path('g-wing is-left', 'M150 142C124 104 98 112 92 132C104 130 104 144 116 146C116 156 132 160 150 156Z'), path('g-wing is-right', 'M230 142C256 104 282 112 288 132C276 130 276 144 264 146C264 156 248 160 230 156Z')] : []),
    ...(hat ? hat[1]() : []),
    oval('g-body', 190, 148, 47, 45),
    ...(whole ? [
      ...stars(rooms.filter(({ salle }) => Object.hasOwn(SALLES, salle))),
      shape('g', { class: 'g-eyes' }, oval('g-eye', 173, 142, 11, 13), oval('g-eye', 207, 142, 11, 13),
        shape('g', { class: 'g-look' }, disc('g-pupil', 175, 143, 6), disc('g-pupil', 205, 143, 6), disc('g-eye', 177, 140, 2), disc('g-eye', 207, 140, 2))),
      oval('g-cheek', 158, 160, 6, 3.5), oval('g-cheek', 222, 160, 6, 3.5), path('g-smile', 'M184 160Q190 166 196 160'),
      ...(hat ? hat[2]() : []),
      ...(traits.objet ? OBJECTS[traits.objet.motif][1]() : []),
      oval('g-paw', 166, 189, 8, 6), oval('g-paw', 214, 189, 8, 6),
    ] : []),
  ].filter(Boolean);
  return shape('svg', { viewBox: '84 46 246 170', class: `guardian-figure is-${stage}`, 'aria-hidden': 'true', focusable: 'false' },
    shape('g', { class: 'g-hop' }, shape('g', { class: 'g-float' }, ...body, moons)));
}
