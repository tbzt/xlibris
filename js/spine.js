// Dos générés (BRIEF.md § 6) : dimensions, titre et couleur. L'ordre de rangement : order.js.

import { SUPPORT_LABELS, isMusicType, rayonOfType, statusLabelsFor } from './catalog.js';
import { authorOf } from './order.js';
import { isMagazine, tomeText } from './issues.js';
import { capitalize, ofName } from './words.js';

export { artistSortName, compareItems } from './order.js';

const LEATHER_COUNT = 7; // --leather-0 à --leather-6 dans css/themes.css
const MIN_WIDTH = 18;
const MAX_WIDTH = 64;
const WIDTH_PER_PAGE = 0.105;

// S27 : par catégorie ; la musique par support (un vinyle dépasse un CD), les films par boîtier.
const HEIGHTS = {
  jdr: 182, bd: 188, comics: 172, livre: 160, manga: 150, livrejeu: 160, magazine: 180, cd: 132, vinyle: 144, cassette: 110,
  dvd: 176, bluray: 152, jeu: 150, jeuvideo: 152,
};
// Utilisée quand le nombre de pages est inconnu.
const DEFAULT_WIDTHS = {
  jdr: 24, bd: 18, comics: 20, livre: 24, manga: 20, livrejeu: 22, magazine: 18, cd: 18, vinyle: 18, cassette: 18,
  dvd: 18, bluray: 16, jeu: 48, jeuvideo: 16,
};

// Couvertures (S48) : rapport largeur / hauteur par format, connu avant le chargement de l'image (rien ne bouge ensuite).
const RATIOS = { livre: .66, livrejeu: .62, magazine: .75, bd: .75, comics: .65, manga: .68, jdr: .71, cd: 1, vinyle: 1, cassette: 1, dvd: .7, bluray: .78, jeu: 1, jeuvideo: .7 };

/** Clé de taille : la catégorie, ou le support pour la musique et les films. */
function sizeKey({ type, supports = [] }) {
  if (isMusicType(type)) return ['vinyle', 'cassette'].find((support) => supports.includes(support)) ?? 'cd';
  if (rayonOfType(type) === 'films') return supports.includes('bluray') ? 'bluray' : 'dvd';
  return HEIGHTS[type] ? type : 'livre';
}

/** Rapport largeur / hauteur de la couverture d'un volume, d'après son format. */
export const coverRatio = (item) => RATIOS[sizeKey(item)];

/** Ensemble auquel appartient l'item : ses dos partagent une même couleur. */
export function familyOf({ id, type, meta }) {
  const name = meta.serie || meta.gamme;
  // S170 : le journal « Spirou » et la série « Spirou » ne font pas une même pile.
  return name ? `famille:${name.toLocaleLowerCase('fr')}${isMagazine({ type }) ? '|magazine' : ''}` : `item:${id}`;
}

const plainWords = (text) => (text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/**
 * Pile du mur (S157) : la série ou la gamme ; pour la musique, l'album, quels que soient le support et le pressage que l'on en a.
 * Les fiches restent distinctes ; un souhait ne s'empile pas avec ce que l'on possède.
 */
export function stackOf(item) {
  const { type, meta, possession } = item;
  if (!isMusicType(type) || meta.serie || meta.gamme || !meta.titre || !meta.auteurs?.[0]) return familyOf(item);
  return `album:${plainWords(meta.auteurs[0])}|${plainWords(meta.titre)}${possession === 'wishlist' ? '|souhait' : ''}`;
}

/** « Vinyle et CD », « 2 vinyles » : les formats d'un même album. */
export function formatsText(items) {
  const counts = new Map();
  for (const { supports = [] } of items) for (const support of supports.length ? supports : ['']) counts.set(support, (counts.get(support) ?? 0) + 1);
  const parts = [...counts].map(([support, count]) => {
    const word = SUPPORT_LABELS[support] ?? 'autre';
    const lower = word === word.toUpperCase() ? word : word.toLocaleLowerCase('fr');
    return count > 1 ? `${count} ${lower}${lower === word ? '' : 's'}` : lower;
  });
  return capitalize(parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0] ?? '');
}

export function spineSize(item) {
  const { meta, dos } = item;
  const key = sizeKey(item);
  const computed = meta.pages > 0 ? Math.round(meta.pages * WIDTH_PER_PAGE) : DEFAULT_WIDTHS[key];
  return {
    width: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, dos?.largeur || computed)),
    height: dos?.hauteur || HEIGHTS[key],
  };
}

const LIVRE = HEIGHTS.livre;
const SHELF_CM = { cd: 12.5, vinyle: 31.5, cassette: 11, dvd: 19, bluray: 17, jeu: 25, jeuvideo: 17 }; // hauteur courante, hors des livres
/**
 * Hauteur d'un dos au Rayonnage (S154) : celle du volume si une notice l'a donnée (S132), sinon la hauteur courante de son format. Une seule
 * échelle pour tous, adoucie : le plus grand volume est toujours le plus haut, et le titre d'un poche garde sa place.
 */
export function spineHeight(item) {
  if (item.dos?.hauteur) return item.dos.hauteur;
  const key = sizeKey(item);
  const { hauteur } = item.meta;
  const cm = hauteur >= 8 && hauteur <= 45 ? hauteur : USUAL_CM[key] ?? SHELF_CM[key] ?? USUAL_CM.livre;
  return Math.round(60 + 4.9 * cm);
}
const USUAL_CM = { jdr: 28, bd: 31, comics: 26, livre: 19, manga: 18, livrejeu: 18, magazine: 28 }; // hauteur courante du format, en centimètres
/**
 * Taille d'une couverture parmi les autres (S68), 1 pour un livre : celle de son format, puis, si une notice a donné sa hauteur (S132), celle
 * du volume dans ce format : un poche est plus petit qu'un grand format. Bornée : une rangée reste lisible.
 */
export function tileScale(item) {
  const usual = USUAL_CM[sizeKey(item)];
  const own = usual && item.meta.hauteur ? Math.min(1.25, Math.max(.85, item.meta.hauteur / usual)) : 1;
  return Math.round((spineSize(item).height / LIVRE) * own * 1000) / 1000;
}

/** Au sein d'une gamme, le sous-titre distingue mieux les volumes que le titre commun. */
export function spineTitle({ meta }) {
  return meta.sousTitre && meta.titre === meta.gamme ? meta.sousTitre : meta.titre;
}

/** Artiste d'un disque, à écrire sur son dos avant le titre (S33, revue n° 2, R6) ; null pour un autre volume. */
export const spineArtist = ({ type, meta }) => (isMusicType(type) && meta.auteurs?.[0]?.trim()) || null;

/** Nom écrit sur le dos avant le titre (S138) : l'artiste d'un disque, le nom de famille d'un auteur ; '' quand le titre range le volume. */
export const spineName = (item) => spineArtist(item) ?? (item.type === 'livre' ? authorOf(item)?.famille ?? '' : '');

export function hash(text) {
  let value = 0;
  for (const char of text) value = (value * 31 + char.codePointAt(0)) >>> 0;
  return value;
}

/** Retourne item → couleur CSS. La première couleur connue vaut pour toute la famille. */
export function createColorLookup(items) {
  const known = new Map();
  for (const item of items) {
    const family = familyOf(item);
    if (item.dos?.couleur && !known.has(family)) known.set(family, item.dos.couleur);
  }
  return (item) => {
    const family = familyOf(item);
    return known.get(family) ?? `var(--leather-${hash(family) % LEATHER_COUNT})`;
  };
}

/** Nom accessible d'un volume : titre, tome, statut de lecture, wishlist. */
export function describeItem(item) {
  const { meta, lecture, possession, prets } = item;
  return [
    meta.titre,
    spineArtist(item) && ofName(spineArtist(item)), // S43 (D33) : « d'Artiste » // S33 : disques
    meta.sousTitre,
    tomeText(meta, item.type),
    statusLabelsFor(item)?.[lecture?.statut]?.toLowerCase(), // S27 : lu, vu, joué
    possession === 'wishlist' && 'en wishlist',
    possession === 'attendu' && 'attendu', // S57
    possession === 'emprunte' && (item.emprunt?.rendu ? 'emprunté, rendu' : 'emprunté'), // S29
    prets?.some(({ rendu }) => !rendu) && 'prêté',
  ].filter(Boolean).join(', ');
}
