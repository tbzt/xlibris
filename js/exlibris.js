// Dessin de l'ex-libris (S80) : motifs, cadres, ornements, lettrages, et leur composition. Fonctions pures : une liste de formes, que
// js/ui/exlibris.js pose dans un SVG. Aucune image importée.

/** Dessins au trait, sur une grille de 24, par familles : [nom, tracé]. */
export const MOTIF_FAMILIES = {
  Livres: {
    livre: ['Livre', 'M4 6.5c3-1.3 5.5-1 8 .8 2.500-1.800 5-2.100 8-.8V18c-3-1.200-5.500-1-8 .7-2.500-1.700-5-1.900-8-.7zM12 7.300v11.400'],
    plume: ['Plume', 'M19.500 4.500C12 5 7 9.500 6.500 16.500l-2 3M6.500 16.500c6 .5 11-4 13-12M9 12.800l4-.5M8 15.500l6-.8'],
    lanterne: ['Lanterne', 'M9 7h6l2 3v7l-2 3H9l-2-3v-7zM9.500 7c0-3.500 5-3.500 5 0M12 11c1.500 1.500 1.800 2.500 1.800 3.500a1.800 1.800 0 0 1-3.600 0c0-1 .3-2 1.800-3.500zM8 20.500h8M7 10h10'],
    cle: ['Clé', 'M8.500 4.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11.300 11.300l8.200 8.200M15.500 15.500l2.200-2.200M18 18l2-2'],
    sablier: ['Sablier', 'M6.500 3.500h11M6.500 20.500h11M7.500 3.500c0 5 3 6 4.500 8.500 1.500-2.500 4.500-3.500 4.500-8.500M7.500 20.500c0-5 3-6 4.500-8.500 1.500 2.500 4.500 3.500 4.500 8.500M9.500 18.500h5M12 12v3'],
  },
  Aventure: {
    de: ['Dé', 'M12 3l7.800 4.500v9L12 21l-7.800-4.500v-9zM12 3L7.400 13.500h9.200zM7.400 13.500L12 21l4.600-7.500M4.200 7.500l3.200 6M19.800 7.500l-3.200 6M4.200 16.500l3.200-3M19.800 16.500l-3.200-3'],
    epee: ['Épée', 'M12 2.500l1.800 2.500v9h-3.600V5zM7.500 14h9M12 14v5M10.500 20.500h3'],
    couronne: ['Couronne', 'M4.500 17.500L3.500 8l5 4L12 5.500l3.500 6.500 5-4-1 9.500zM4.500 20.500h15'],
    boussole: ['Boussole', 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM15.500 8.500l-2 5-5 2 2-5zM12 3.500V5M12 19v1.500M3.500 12H5M19 12h1.500'],
    navire: ['Navire', 'M4 14.500h16L17.500 19h-11zM12 14.500v-12M12 3.500c3.500 1.500 5.500 4.500 6 8.500h-6M11 5.500C8.500 7 7 9 6.500 12H11M3 21.500c1.500-1 3-1 4.500 0s3 1 4.500 0 3-1 4.500 0 3 1 4.500 0'],
    phare: ['Phare', 'M9.500 9h5L16 20H8zM9.800 9V6.500h4.400V9M9 6.500L12 4l3 2.500M4.500 5l2.500 1M4.500 9.500L7 9M19.500 5L17 6M19.500 9.500L17 9M8.900 13.500h6.200M6 20h12'],
  },
  Mystère: {
    lune: ['Lune', 'M18.500 14.500A7.500 7.500 0 1 1 10 4.500a6 6 0 0 0 8.500 10zM17 4.500v3M15.500 6h3'],
    oeil: ['Œil', 'M2.500 13C5.500 8.500 8.500 6.500 12 6.500s6.500 2 9.500 6.500c-3 4.500-6 6.500-9.500 6.500S5.500 17.500 2.500 13zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2.500V4M5.500 4.500l.8 1.200M18.500 4.500l-.8 1.200'],
    crane: ['Crâne', 'M12 3.500c-4.700 0-7.500 3-7.500 7 0 2.700 1.300 4.200 3 5.200V20h9v-4.300c1.700-1 3-2.500 3-5.200 0-4-2.800-7-7.500-7zM9 9.300a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400zM15 9.300a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400zM12 13.300l-.8 1.700h1.600zM10.500 20v-2.500M13.500 20v-2.500'],
    tentacule: ['Tentacule', 'M8 21.500c-1.500-6 .5-9 4-11.500 2.500-1.800 3.500-4 2-5.700-1.300-1.400-3.600-.4-3.200 1.300.2.900 1.300 1 1.700.3M15.500 21.500c-2-4.500-.5-7.500 2-9.500 3-2.500 3.300-6.500.5-9M12 17.500h.1M12.500 14.500h.1M14.300 12.300h.1'],
    loupe: ['Loupe', 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.200 15.200l5.300 5.300M7 10.500A3.500 3.500 0 0 1 10.500 7'],
    masque: ['Masque', 'M4 6c5-1.500 11-1.500 16 0 .5 8-2.500 13.500-8 14.500C6.500 19.500 3.500 14 4 6zM7.500 10c1-.8 2.500-.8 3.500 0M13 10c1-.8 2.500-.8 3.500 0M8.500 14c2 2.500 5 2.500 7 0'],
  },
  Bêtes: {
    hibou: ['Hibou', 'M6 9c0-2-.6-3.600-.6-5 1.800 0 3 .7 3.800 1.500a8 8 0 0 1 5.600 0C15.600 4.700 16.800 4 18.600 4c0 1.400-.6 3-.6 5v5c0 4-2.700 6-6 6s-6-2-6-6zM9.300 8.200a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zM14.700 8.200a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zM11.200 13l.8 1.300.8-1.300M9.300 16.700c.9.700 1.800.7 2.700 0 .9.700 1.800.7 2.700 0'],
    chat: ['Chat', 'M6 5l3 2.500a8 8 0 0 1 6 0L18 5v7c0 4-2.700 7-6 7s-6-3-6-7zM9.500 11.300v.8M14.500 11.300v.8M11.200 14.500h1.600l-.8 1zM3.500 13l3 .7M20.500 13l-3 .7'],
    dragon: ['Dragon', 'M4 20.500c5.500 1.500 11.500 0 11-4-.4-3-6-1.700-6-5.500C9 7 12 4.800 15.500 5l4-1.700-.8 3 2 2.200-3.700.2c-2 .1-3.300.9-3 2.300.5 2.200 5.500 1.800 5.300 5.500M16.500 6.800h.1M9.300 9.500L6 7.500M9.100 12l-3.600.3M10.500 14.200l-2.700 2.300'],
    corbeau: ['Corbeau', 'M3 9.500L7 8c1-2.500 3-3.700 5.200-3.300C15 5.200 16 7.300 16 9.800c0 2.200 2 4.200 5 6.700-4 .6-6.500-.3-8-1.500-2 1-4.500.6-6-1.500C6 12 6 10.200 6.500 8.500M10.500 7.500h.1M10 14.800L9 19.500M13 15.200l.5 4.300M7 19.500h8.500M11 10.500c1.500 2 3.500 2.800 6 3'],
  },
  Nature: {
    arbre: ['Arbre', 'M12 21v-8M12 3.500a4.500 4.500 0 0 0-4.300 5.800A3.800 3.800 0 0 0 9 16.500h6a3.800 3.800 0 0 0 1.300-7.200A4.500 4.500 0 0 0 12 3.500zM12 15.500l2.500-2.500M8.500 21h7'],
    fleur: ['Fleur', 'M12 20.500V9.500M12 20.500C6.500 19 4 14.500 4.500 9c5 .3 7.800 3.200 7.500 8.500M12 17.500c-.3-5.300 2.500-8.200 7.500-8.500.5 5.500-2 10-7.500 11.500M12 11c-2.200-2.500-2.200-5.200 0-7.800 2.200 2.600 2.200 5.300 0 7.800'],
    champignon: ['Champignon', 'M4 12.500c0-4.500 3.500-8 8-8s8 3.500 8 8zM9.500 12.500c.3 3-.5 5-1 7.500h7c-.5-2.500-1.300-4.500-1-7.500M9 8.700h.1M13.500 7.500h.1M16 10.200h.1'],
    montagne: ['Montagne', 'M2.500 19.500L9 7l4 7 2.500-4 6 9.500zM7 11l2 1.500L11 11M17.500 4.200a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800z'],
  },
  Ailleurs: {
    fusee: ['Fusée', 'M12 2.500c3 2.500 4.200 5.500 4.200 9V16H7.800v-4.500c0-3.500 1.200-6.500 4.200-9zM12 8a1.800 1.800 0 1 0 0 3.600A1.800 1.800 0 0 0 12 8zM7.800 12l-3 3.500V19l3-1.500M16.200 12l3 3.500V19l-3-1.500M10.500 16v2.500l1.500 3 1.500-3V16'],
    planete: ['Planète', 'M12 6.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zM6.900 14c-2.800 1.800-4.400 3.300-3.900 4.200.8 1.300 6.500-.7 11-3.300s8-5.700 7.200-7.100c-.5-.9-2.700-.5-5.700.7'],
    vinyle: ['Vinyle', 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM12 6.200A5.800 5.800 0 0 0 6.200 12M12 17.800a5.800 5.800 0 0 0 5.800-5.800'],
  },
};
export const MOTIFS = Object.assign({}, ...Object.values(MOTIF_FAMILIES));

const line = (d, width = 1.5) => ({ tag: 'path', attrs: { d, class: 'ex-line', 'stroke-width': width } });
const box = (inset, width, extra = {}) => ({ tag: 'rect', attrs: { x: inset, y: inset, width: 240 - 2 * inset, height: 320 - 2 * inset, class: 'ex-line', 'stroke-width': width, ...extra } });
const LEAF = 'M22 22c14 0 25 6 30 19M27 22.500c3-7 10-9.500 17-7-1.500 7-9 11-17 7M22.500 27c-7 3-9.500 10-7 17 7-1.500 11-9 7-17M38 27c5-4 11-3.500 15 .5-4 4.500-10 4.500-15-.5M27 38c-4 5-3.500 11 .5 15 4.500-4 4.500-10-.5-15';
/** Cadres, dans une vignette de 240 sur 320 : [nom, formes, hauteur du premier texte]. */
export const FRAMES = {
  double: ['Double filet', () => [box(10, 3), box(18, 1)], 56],
  perles: ['Perlé', () => [box(9, 1.5), box(18, 5, { 'stroke-dasharray': '0 11.9', 'stroke-linecap': 'round' }), box(27, 1)], 60],
  arche: ['Arche', () => [line('M12 308V124A108 108 0 0 1 228 124V308Z', 3), line('M21 299V124A99 99 0 0 1 219 124V299Z', 1)], 74],
  cartouche: ['Cartouche', () => [line('M42 11H198L229 42V278L198 309H42L11 278V42Z', 3), line('M45 19H195L221 45V275L195 301H45L19 275V45Z', 1)], 56],
  creuse: ['Angles creusés', () => [line('M38 11H202A27 27 0 0 0 229 38V282A27 27 0 0 0 202 309H38A27 27 0 0 0 11 282V38A27 27 0 0 0 38 11Z', 2.500),
    line('M41 19H199A30 30 0 0 0 221 41V279A30 30 0 0 0 199 301H41A30 30 0 0 0 19 279V41A30 30 0 0 0 41 19Z', 1), ...[[18, 18], [222, 18], [18, 302], [222, 302]].map(([cx, cy]) => ({ tag: 'circle', attrs: { cx, cy, r: 5, class: 'ex-fill' } }))], 58],
  feuilles: ['Feuillage', () => [box(12, 1.500), ...['', 'translate(240) scale(-1 1)', 'translate(0 320) scale(1 -1)', 'translate(240 320) scale(-1 -1)']
    .map((transform) => ({ tag: 'path', attrs: { d: LEAF, class: 'ex-line', 'stroke-width': 1.600, ...(transform ? { transform } : {}) } }))], 62],
};
/** Ornements entre le motif et le nom, centrés sur 0 : [nom, tracé]. */
export const ORNAMENTS = {
  aucun: ['Aucun', ''],
  losange: ['Filet et losange', 'M-48 0h36M12 0h36M0-6l7 6-7 6-7-6z'],
  etoiles: ['Trois étoiles', 'M0-8l2.200 5.300 5.800.4-4.400 3.700 1.400 5.600L0 4l-5 3 1.400-5.600L-8-2.300l5.800-.4zM-28-4l1.300 3 3.200.3-2.400 2.100.7 3.100-2.800-1.600-2.800 1.600.7-3.100-2.400-2.100 3.200-.3zM28-4l1.300 3 3.200.3-2.400 2.100.7 3.100L28 2.900l-2.800 1.600.7-3.100-2.400-2.100 3.200-.3z'],
  vague: ['Vague', 'M-48 0q6-7 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0'],
  rameau: ['Rameau', 'M-46 0H46M-30 0c3-7 9-8 14-6-2 6-8 8-14 6M-30 0c3 7 9 8 14 6M30 0c-3-7-9-8-14-6 2 6 8 8 14 6M30 0c-3 7-9 8-14 6M0-4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
};
/** Lettrages : [nom, largeur moyenne d'une lettre pour 1 de haut, capitales]. */
export const LETTERINGS = {
  elzevir: ['Élzévir', 0.47, false], capitales: ['Capitales', 0.82, true], grasse: ['Égyptienne', 0.56, false], cursive: ['Italique', 0.4, false],
};
export const PAPERS = { teinte: 'Teinté', ivoire: 'Ivoire' };
export const DEVICE_MAX = 44;

/** Devise sur une ligne ou deux, coupée au plus près du milieu. */
export function deviceLines(text) {
  if (text.length <= 24 || !text.includes(' ')) return text ? [text] : [];
  const cuts = [...text.matchAll(/ /g)].map(({ index }) => index);
  const cut = cuts.reduce((best, at) => (Math.abs(at - text.length / 2) < Math.abs(best - text.length / 2) ? at : best));
  return [text.slice(0, cut), text.slice(cut + 1)];
}

const WIDTH = 172; // place d'une ligne de texte
const words = (y, text, most, lettrage, className) => {
  const [, wide, capitals] = LETTERINGS[lettrage];
  const shown = capitals ? text.toLocaleUpperCase('fr') : text;
  const size = Math.min(most, WIDTH / Math.max(1, shown.length * wide));
  return { tag: 'text', attrs: { x: 120, y, 'text-anchor': 'middle', 'font-size': Math.round(size * 10) / 10, class: `${className} ex-${lettrage}` }, text: shown };
};

/** Vignette entière : formes d'un dessin de 240 sur 320. profile : js/profile.js, complet. */
export function plateShapes({ nom, motif, cadre, ornement, devise, lettrage }) {
  const [, frame, top] = FRAMES[cadre];
  const lines = deviceLines(devise);
  const lift = lines.length ? 0 : 8; // sans devise, le reste descend un peu
  const base = 250 + lift;
  const middle = (top + base - (ornement === 'aucun' ? 24 : 38)) / 2;
  const scale = 5;
  const drawing = { tag: 'path', attrs: { d: MOTIFS[motif][1], class: 'ex-line', 'stroke-width': 1.05, transform: `translate(${120 - 12 * scale} ${middle - 12 * scale}) scale(${scale})` } };
  const ornament = ORNAMENTS[ornement][1];
  return [
    { tag: 'rect', attrs: { width: 240, height: 320, class: 'ex-ground' } }, ...frame(),
    { tag: 'text', attrs: { x: 121.500, y: top, 'text-anchor': 'middle', 'font-size': 15, class: `ex-head ex-${lettrage}` }, text: 'EX LIBRIS' },
    drawing,
    ...(ornament ? [{ tag: 'path', attrs: { d: ornament, class: 'ex-line', 'stroke-width': 1.300, transform: `translate(120 ${base - 36})` } }] : []),
    words(base, nom || 'Sans nom', 27, lettrage, 'ex-word'),
    ...lines.map((text, index) => words(base + 20 + index * 15, text, 14, 'cursive', 'ex-word')),
  ];
}

/** Petite vignette (listes, bandeaux) : 40 sur 52, le motif et les initiales. */
export const stampShapes = ({ motif }, letters) => [
  { tag: 'rect', attrs: { width: 40, height: 52, class: 'ex-ground' } }, { tag: 'rect', attrs: { x: 2.500, y: 2.500, width: 35, height: 47, class: 'ex-line', 'stroke-width': 0.750 } },
  { tag: 'path', attrs: { d: MOTIFS[motif][1], class: 'ex-line', 'stroke-width': 1.400, transform: 'translate(6.5 6) scale(1.125)' } },
  { tag: 'text', attrs: { x: 20, y: 45, 'text-anchor': 'middle', 'font-size': 9, class: 'ex-word ex-elzevir' }, text: letters },
];
