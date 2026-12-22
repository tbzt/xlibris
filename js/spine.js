// Dos générés (BRIEF.md § 6) : dimensions, titre, couleur et ordre de rangement.

import { isMusicType, rayonOfType, statusLabelsFor } from './catalog.js';
import { ofName } from './words.js';

const LEATHER_COUNT = 7; // --leather-0 à --leather-6 dans css/themes.css
const MIN_WIDTH = 18;
const MAX_WIDTH = 64;
const WIDTH_PER_PAGE = 0.105;

// S27 : par catégorie ; la musique par support (un vinyle dépasse un CD), les films par boîtier.
const HEIGHTS = {
  jdr: 182, bd: 188, comics: 172, livre: 160, manga: 150, livrejeu: 160, cd: 132, vinyle: 144, cassette: 110,
  dvd: 176, bluray: 152, jeu: 150, jeuvideo: 152,
};
// Utilisée quand le nombre de pages est inconnu.
const DEFAULT_WIDTHS = {
  jdr: 24, bd: 18, comics: 20, livre: 24, manga: 20, livrejeu: 22, cd: 18, vinyle: 18, cassette: 18,
  dvd: 18, bluray: 16, jeu: 48, jeuvideo: 16,
};

// Couvertures (S48) : rapport largeur / hauteur par format, connu avant le chargement de l'image (rien ne bouge ensuite).
const RATIOS = { livre: .66, livrejeu: .62, bd: .75, comics: .65, manga: .68, jdr: .71, cd: 1, vinyle: 1, cassette: 1, dvd: .7, bluray: .78, jeu: 1, jeuvideo: .7 };

/** Clé de taille : la catégorie, ou le support pour la musique et les films. */
function sizeKey({ type, supports = [] }) {
  if (isMusicType(type)) return ['vinyle', 'cassette'].find((support) => supports.includes(support)) ?? 'cd';
  if (rayonOfType(type) === 'films') return supports.includes('bluray') ? 'bluray' : 'dvd';
  return HEIGHTS[type] ? type : 'livre';
}

/** Rapport largeur / hauteur de la couverture d'un volume, d'après son format. */
export const coverRatio = (item) => RATIOS[sizeKey(item)];

const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

/** Ensemble auquel appartient l'item : ses dos partagent une même couleur. */
export function familyOf({ id, meta }) {
  const name = meta.serie || meta.gamme;
  return name ? `famille:${name.toLocaleLowerCase('fr')}` : `item:${id}`;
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

/** Au sein d'une gamme, le sous-titre distingue mieux les volumes que le titre commun. */
export function spineTitle({ meta }) {
  return meta.sousTitre && meta.titre === meta.gamme ? meta.sousTitre : meta.titre;
}

/** Artiste d'un disque, à écrire sur son dos avant le titre (S33, revue n° 2, R6) ; null pour un autre volume. */
export const spineArtist = ({ type, meta }) => (isMusicType(type) && meta.auteurs?.[0]?.trim()) || null;

function hash(text) {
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

/**
 * Nom de classement d'un artiste : sans article en tête (The Beatles → Beatles, Les Rita Mitsouko → Rita Mitsouko),
 * comme chez un disquaire. Prénom et nom gardés dans l'ordre donné par la source (aucune règle sûre pour les inverser).
 */
export const artistSortName = (name = '') => name.trim().replace(/^(?:(?:the|les|le|la)\s+|l['’]\s*)(?=\S)/i, '').trim() || name;

/** Disques (S30) : par artiste (A → Z), puis par année, puis par titre ; sans artiste, après les autres. */
function compareRecords(a, b) {
  const artist = (meta) => artistSortName(meta.auteurs?.[0] ?? '');
  return (!artist(a) - !artist(b))
    || collator.compare(artist(a), artist(b))
    || (a.annee ?? 9999) - (b.annee ?? 9999)
    || collator.compare(a.titre, b.titre);
}

/**
 * Ordre des volumes : série (ou gamme, ou titre), puis, dans une gamme, l'édition (demande de l'utilisateur,
 * 2026-12-21 : « 6e édition », « Anarchy », « Anarchy 2 » regroupées ; sans édition, après les autres), puis le tome,
 * l'année et le titre. Dans une série numérotée, le tome passe avant l'édition : une édition collector d'un tome
 * reste à sa place dans la suite.
 */
export function compareItems({ type: typeA, meta: a }, { type: typeB, meta: b }) {
  if (isMusicType(typeA) && isMusicType(typeB)) return compareRecords(a, b);
  const sortName = (meta) => meta.serie || meta.gamme || meta.titre;
  const edition = (meta) => meta.edition?.trim() ?? '';
  const byEdition = () => (!edition(a) - !edition(b)) || collator.compare(edition(a), edition(b));
  const byTome = () => collator.compare(a.tome ?? '', b.tome ?? '');
  const inSeries = Boolean(a.serie || b.serie);
  return collator.compare(sortName(a), sortName(b))
    || (inSeries ? byTome() || byEdition() : byEdition() || byTome())
    || (a.annee ?? 0) - (b.annee ?? 0)
    || collator.compare(a.titre, b.titre);
}

/** Nom accessible d'un volume : titre, tome, statut de lecture, wishlist. */
export function describeItem(item) {
  const { meta, lecture, possession, prets } = item;
  return [
    meta.titre,
    spineArtist(item) && ofName(spineArtist(item)), // S43 (D33) : « d'Artiste » // S33 : disques
    meta.sousTitre,
    meta.tome && `tome ${meta.tome}`,
    statusLabelsFor(item)?.[lecture?.statut]?.toLowerCase(), // S27 : lu, vu, joué
    possession === 'wishlist' && 'en wishlist',
    possession === 'attendu' && 'attendu', // S57
    possession === 'emprunte' && (item.emprunt?.rendu ? 'emprunté, rendu' : 'emprunté'), // S29
    prets?.some(({ rendu }) => !rendu) && 'prêté',
  ].filter(Boolean).join(', ');
}
