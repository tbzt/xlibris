// Styles de l'application (S68) : Classique (le cabinet de bibliophile d'origine), Bibliothèque (un meuble peint, une table
// devant) et Cabinet (une salle de couleur par famille d'objets). Chacun a ses ambiances. Fonctions pures ; les couleurs sont
// dans css/themes.css, les compositions dans css/rayonnage.css et css/cabinet.css.

import { isMusicType, rayonOfType } from './catalog.js';
import { familyOf, hash, stackOf } from './spine.js';

export const STYLE_LABELS = { classique: 'Classique', rayonnage: 'Rayonnage', cabinet: 'Cabinet' };

/** Ambiances d'un style : réglage qui les retient, et leurs noms. Le premier choix est celui de départ. */
export const AMBIANCES = {
  classique: { setting: 'theme', labels: { velin: 'Vélin', acajou: 'Acajou', nuit: 'Nuit' }, sombres: ['nuit', 'acajou'] },
  rayonnage: { setting: 'rayonnageAmbiance', labels: { rayonnage: 'Jour', 'rayonnage-nuit': 'Nuit' }, sombres: ['rayonnage-nuit'] },
  cabinet: { setting: 'cabinetAmbiance', labels: { cabinet: 'Couleur', 'cabinet-clair': 'Clair', 'cabinet-nuit': 'Nuit' }, sombres: ['cabinet-nuit'] },
};

/** L'appareil est-il en mode sombre ? */
export const deviceDark = () => Boolean(globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches);

/**
 * Valeur de data-theme pour des réglages. S196 : quand on suit l'appareil, l'ambiance choisie reste tant qu'elle lui convient ;
 * sinon, celle de départ du style le jour, sa première ambiance sombre la nuit.
 */
export function themeOf(settings, dark = deviceDark()) {
  const { setting, labels, sombres } = AMBIANCES[settings.style];
  const chosen = settings[setting];
  if (settings.clarte !== 'appareil' || sombres.includes(chosen) === dark) return chosen;
  return dark ? sombres[0] : Object.keys(labels)[0];
}

/**
 * Chaque style retient sa vue (S137), comme son ambiance : le Rayonnage s'ouvre sur l'étagère, le Classique sur le Catalogue, qui
 * n'existe que là. Le Cabinet garde le réglage d'avant (« vue »).
 */
export const viewSetting = (style) => ({ rayonnage: 'vueRayonnage', classique: 'vueClassique' }[style] ?? 'vue');
export const viewOf = (settings) => settings[viewSetting(settings.style)];
export const withView = (settings, vue) => ({ ...settings, [viewSetting(settings.style)]: vue });

/** Salles : les familles d'objets, dans l'ordre où on les traverse. Un rayon du catalogue peut en ouvrir deux (Livres, BD). */
export const SALLES = { livres: 'Livres', bd: 'Bandes dessinées', jdr: 'Jeux de rôle', musique: 'Musique', films: 'Films', jeux: 'Jeux' };

export function salleOf(type) {
  if (['bd', 'comics', 'manga'].includes(type)) return 'bd';
  if (['jdr', 'livrejeu'].includes(type)) return 'jdr';
  if (isMusicType(type)) return 'musique';
  // S170 : les magazines sont avec les livres
  return { films: 'films', ludotheque: 'jeux' }[rayonOfType(type)] ?? 'livres';
}

/** Groupes du rangement par rayon → les mêmes, réunis par salle. Le nom de la salle tient lieu de rayon. */
export function intoSalles(groups) {
  const order = Object.keys(SALLES);
  return groups.map((group) => ({ ...group, salle: salleOf(group.items[0].type) }))
    .map((group) => ({ ...group, rayon: SALLES[group.salle] }))
    .sort((a, b) => order.indexOf(a.salle) - order.indexOf(b.salle)); // tri stable : l'ordre du catalogue reste dans une salle
}

export const hasCover = ({ meta, manuel }) => Boolean(meta.couvertureUrl || manuel?.photoCouverture);

const latest = (a, b) => (b.dates?.ajout ?? '').localeCompare(a.dates?.ajout ?? '');

/** Volume montré en grand dans une salle : une lecture en cours, sinon le dernier arrivé ; toujours avec une couverture. */
export const heroOf = (items) => hungOf(items, 1)[0] ?? null;

/** Accrochage d'une salle (S135) : les lectures en cours, puis les derniers arrivés ; un seul volume par série ou gamme. */
export function hungOf(items, count) {
  const covered = items.filter((item) => hasCover(item) && ['possede', 'emprunte'].includes(item.possession)).sort(latest);
  const reading = ({ lecture }) => lecture?.statut === 'en_cours';
  const families = new Set();
  return [...covered.filter(reading), ...covered.filter((item) => !reading(item))]
    .filter((item) => !families.has(stackOf(item)) && families.add(stackOf(item))).slice(0, count);
}

const TABLE_COVERS = 3;
const TABLE_PILE = 5;

/** « Sur la table » : lectures en cours (de face) et haut de la pile à lire (à plat), les derniers arrivés d'abord. */
export function onTable(items) {
  const at = (statut) => items.filter(({ lecture, possession }) => lecture?.statut === statut && possession !== 'wishlist' && possession !== 'attendu').sort(latest);
  const [current, pile] = [at('en_cours'), at('pile')];
  return { covers: current.filter(hasCover).slice(0, TABLE_COVERS), pile: pile.slice(0, TABLE_PILE), current: current.length, waiting: pile.length };
}

const FACE_EVERY = 4; // volumes isolés : un sur quatre environ est tourné de face

/**
 * Volumes tournés de face sur l'étagère, comme chez un libraire : le premier d'une série, et de loin en loin un volume isolé.
 * Jamais deux de suite, jamais sans couverture. Retourne un Set d'identifiants.
 */
export function facesOf(items) {
  const sizes = new Map();
  for (const item of items) sizes.set(familyOf(item), (sizes.get(familyOf(item)) ?? 0) + 1);
  const faces = new Set();
  let since = 2;
  let previous = null;
  for (const item of items) {
    const family = familyOf(item);
    const wanted = sizes.get(family) > 1 ? family !== previous : since >= FACE_EVERY - 1;
    if (wanted && since > 0 && hasCover(item) && item.possession === 'possede') {
      faces.add(item.id);
      since = 0;
    } else since += 1;
    previous = family;
  }
  return faces;
}

/**
 * Lectures de l'année par salle (Bilan du Cabinet, S69) : [{ salle, nom, volumes: [{ volume, mois }] }], la salle la plus lue
 * d'abord ; dans une salle, de la première à la dernière lecture. mois (1 à 12) n'est donné qu'à la première lecture du mois.
 * read : lectures terminées, la plus récente d'abord (yearStats) ; volumeOf(lecture) : le volume, avec sa couverture.
 */
export function readBySalle(read, volumeOf = (reading) => reading) {
  const salles = new Map();
  for (const reading of read.toReversed()) {
    const salle = salleOf(reading.type);
    if (!salles.has(salle)) salles.set(salle, []);
    const volumes = salles.get(salle);
    const month = Number(reading.lecture.fin.slice(5, 7));
    volumes.push({ volume: volumeOf(reading), month, mois: volumes.at(-1)?.month === month ? null : month });
  }
  const order = Object.keys(SALLES);
  return [...salles].sort((a, b) => b[1].length - a[1].length || order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([salle, volumes]) => ({ salle, nom: SALLES[salle], volumes: volumes.map(({ volume, mois }) => ({ volume, mois })) }));
}

const channels = (hex) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
const luminance = (rgb) => rgb.map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
export const contrast = (a, b) => {
  const [high, low] = [luminance(channels(a)), luminance(channels(b))].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

/** Teinte « cuir » enregistrée (sombre, éteinte) → toile vive, proche de la couverture ; encre claire lisible (≥ 4,5:1). */
export function toCloth(leather) {
  if (!/^#[\da-f]{6}$/i.test(leather ?? '')) return leather; // variable du thème : déjà choisie pour lui
  const rgb = channels(leather);
  const middle = (Math.max(...rgb) + Math.min(...rgb)) / 2;
  let best = leather;
  for (let gain = 1; gain <= 1.9; gain += 0.05) { // du cuir vers la toile, tant que le titre reste lisible
    const next = `#${rgb.map((value) => Math.min(1, Math.max(0, middle * gain + (value - middle) * gain * 1.35)))
      .map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('')}`;
    if (contrast(next, SPINE_INK) < 4.6) break;
    best = next;
  }
  return best;
}
const CLOTH_COUNT = 12; // --cloth-0 à --cloth-11 (css/themes.css) ; les premières sont claires
const LIGHT_CLOTHS = 5;
export const DARK_INK = '#1D1708'; // --cloth-ink
const hexOf = (hue, saturation, light) => `#${[0, 8, 4].map((n) => {
  const k = (n + hue / 30) % 12;
  return Math.round((light - saturation * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0');
}).join('')}`;

/**
 * Dos du Rayonnage (S137) : { cloth, clair }, clair demandant l'encre sombre. La teinte enregistrée est un cuir, plafonné à 27 % de clarté (js/cover-color.js) : au plafond, la
 * couverture était claire. Éteinte, elle donne une toile crème ou gris pâle ; jaune ou orangée, une toile jaune ; toutes deux à l'encre sombre.
 */
export function spineCloth(item, color) {
  if (!/^#[\da-f]{6}$/i.test(color ?? '')) {
    const index = hash(familyOf(item)) % CLOTH_COUNT;
    return { cloth: `var(--cloth-${index})`, clair: index < LIGHT_CLOTHS };
  }
  const rgb = channels(color);
  const [max, min] = [Math.max(...rgb), Math.min(...rgb)];
  const delta = max - min;
  const light = (max + min) / 2;
  if (light >= .262) {
    const saturation = delta / (max + min);
    const hue = !delta ? 45 : 60 * (max === rgb[0] ? ((rgb[1] - rgb[2]) / delta + 6) % 6 : max === rgb[1] ? (rgb[2] - rgb[0]) / delta + 2 : (rgb[0] - rgb[1]) / delta + 4);
    if (saturation < .12) return { cloth: hexOf(hue, Math.min(.38, saturation * 1.7 + .06), .84), clair: true };
    if (hue >= 30 && hue <= 64) return { cloth: hexOf(hue, .8, .59), clair: true };
  }
  return { cloth: toCloth(color), clair: false };
}
export const SPINE_INK = '#F7F3EA'; // --spine-ink des thèmes cabinet et rayonnage (css/themes.css)
