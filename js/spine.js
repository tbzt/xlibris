// Dos générés (BRIEF.md § 6) : dimensions, titre, couleur et ordre de rangement.

import { READING_LABELS } from './schema.js';

const LEATHER_COUNT = 7; // --leather-0 à --leather-6 dans css/themes.css
const MIN_WIDTH = 18;
const MAX_WIDTH = 64;
const WIDTH_PER_PAGE = 0.105;

const HEIGHTS = { jdr: 182, bd: 188, comics: 172, livre: 160, cd: 132, vinyle: 144 };
// Utilisée quand le nombre de pages est inconnu.
const DEFAULT_WIDTHS = { jdr: 24, bd: 18, comics: 20, livre: 24, cd: 18, vinyle: 18 };

const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

/** Ensemble auquel appartient l'item : ses dos partagent une même couleur. */
export function familyOf({ id, meta }) {
  const name = meta.serie || meta.gamme;
  return name ? `famille:${name.toLocaleLowerCase('fr')}` : `item:${id}`;
}

export function spineSize({ type, meta, dos }) {
  const computed = meta.pages > 0 ? Math.round(meta.pages * WIDTH_PER_PAGE) : DEFAULT_WIDTHS[type];
  return {
    width: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, dos?.largeur || computed)),
    height: dos?.hauteur || HEIGHTS[type],
  };
}

/** Au sein d'une gamme, le sous-titre distingue mieux les volumes que le titre commun. */
export function spineTitle({ meta }) {
  return meta.sousTitre && meta.titre === meta.gamme ? meta.sousTitre : meta.titre;
}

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

export function compareItems({ meta: a }, { meta: b }) {
  const sortName = (meta) => meta.serie || meta.gamme || meta.titre;
  return collator.compare(sortName(a), sortName(b))
    || collator.compare(a.tome ?? '', b.tome ?? '')
    || (a.annee ?? 0) - (b.annee ?? 0)
    || collator.compare(a.titre, b.titre);
}

/** Nom accessible d'un volume : titre, tome, statut de lecture, wishlist. */
export function describeItem({ meta, lecture, possession, prets }) {
  return [
    meta.titre,
    meta.sousTitre,
    meta.tome && `tome ${meta.tome}`,
    READING_LABELS[lecture?.statut]?.toLowerCase(),
    possession === 'wishlist' && 'en wishlist',
    prets?.some(({ rendu }) => !rendu) && 'prêté',
  ].filter(Boolean).join(', ');
}
