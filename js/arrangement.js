// Rangements (Type, Univers, Teinte), piles de séries du mur, tris de la liste.

import { READING_LABELS, TYPE_LABELS } from './schema.js';
import { compareItems, familyOf } from './spine.js';

export const VIEW_LABELS = { etagere: 'Étagère', mur: 'Mur', liste: 'Liste' };
export const ARRANGEMENT_LABELS = { type: 'Type', univers: 'Univers', teinte: 'Teinte' };

const TYPE_GROUPS = [
  { name: 'Jeux de rôle', types: ['jdr'] },
  { name: 'BD', types: ['bd'] },
  { name: 'Comics', types: ['comics'] },
  { name: 'Livres', types: ['livre'] },
  { name: 'Musique', types: ['cd', 'vinyle'] },
];
const NO_UNIVERSE = 'Sans univers';
const GREY_SATURATION = 0.12;
const HUE_STEP = 20; // degrés : deux teintes voisines sont rangées ensemble, puis du clair au foncé

const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

/** Clé de tri d'une couleur #rrggbb : par famille de teinte, les gris à la fin. */
export function hueKey(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const light = (max + min) / 2;
  const saturation = delta ? delta / (1 - Math.abs(2 * light - 1)) : 0;
  if (Number.isNaN(light)) return Infinity;
  if (saturation < GREY_SATURATION) return 1000 - light;
  let hue = 0;
  if (max === r) hue = 60 * (((g - b) / delta + 6) % 6);
  else if (max === g) hue = 60 * ((b - r) / delta + 2);
  else hue = 60 * ((r - g) / delta + 4);
  return Math.floor(hue / HUE_STEP) * 10 + (1 - light);
}

/**
 * Regroupe les items pour l'étagère et le mur.
 * hexOf(item) → couleur #rrggbb du dos, utilisée par le rangement Teinte.
 */
export function arrangeItems(items, arrangement, hexOf) {
  if (arrangement === 'teinte') {
    const keyed = items.map((item) => ({ item, key: hueKey(hexOf(item)) }));
    keyed.sort((a, b) => a.key - b.key || compareItems(a.item, b.item));
    return keyed.length ? [{ name: 'Par teinte', items: keyed.map(({ item }) => item) }] : [];
  }
  if (arrangement === 'univers') {
    const groups = new Map();
    for (const item of items) {
      const name = item.univers?.valeur?.trim() || NO_UNIVERSE;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(item);
    }
    return [...groups.keys()]
      .sort((a, b) => (a === NO_UNIVERSE) - (b === NO_UNIVERSE) || collator.compare(a, b))
      .map((name) => ({ name, items: groups.get(name).sort(compareItems) }));
  }
  return TYPE_GROUPS
    .map(({ name, types }) => ({ name, items: items.filter((item) => types.includes(item.type)).sort(compareItems) }))
    .filter((group) => group.items.length);
}

/** Pour le mur : volumes consécutifs d'une même série ou gamme réunis en une pile, dans l'ordre reçu. */
export function stackFamilies(items) {
  const stacks = new Map();
  for (const item of items) {
    const family = familyOf(item);
    if (!stacks.has(family)) stacks.set(family, { family, items: [] });
    stacks.get(family).items.push(item);
  }
  return [...stacks.values()];
}

const READING_ORDER = Object.keys(READING_LABELS);
const TYPE_ORDER = Object.keys(TYPE_LABELS);
const fullTitle = ({ meta }) => [meta.titre, meta.tome, meta.sousTitre].filter(Boolean).join(' ');
const compareText = (a, b) => (a ? (b ? collator.compare(a, b) : -1) : (b ? 1 : 0)); // vides à la fin

export const LIST_COLUMNS = {
  titre: { label: 'Titre', compare: (a, b) => collator.compare(fullTitle(a), fullTitle(b)) },
  auteurs: { label: 'Auteur(s)', compare: (a, b) => compareText(a.meta.auteurs?.join(', '), b.meta.auteurs?.join(', ')) },
  type: { label: 'Type', compare: (a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) },
  univers: { label: 'Univers', compare: (a, b) => compareText(a.univers?.valeur, b.univers?.valeur) },
  annee: { label: 'Année', compare: (a, b) => (a.meta.annee ?? Infinity) - (b.meta.annee ?? Infinity) },
  statut: {
    label: 'Lecture',
    compare: (a, b) => {
      const rank = (item) => (item.lecture?.statut ? READING_ORDER.indexOf(item.lecture.statut) : READING_ORDER.length);
      return rank(a) - rank(b);
    },
  },
};

/** Tri de la liste ; à égalité, ordre de l'étagère. Les valeurs vides restent à la fin, même en ordre décroissant. */
export function sortForList(items, column, descending = false) {
  const { compare } = LIST_COLUMNS[column];
  const isEmpty = {
    auteurs: (item) => !item.meta.auteurs?.length,
    univers: (item) => !item.univers?.valeur,
    annee: (item) => item.meta.annee == null,
    statut: (item) => !item.lecture?.statut,
  }[column] ?? (() => false);
  return [...items].sort((a, b) => (isEmpty(a) - isEmpty(b))
    || (descending ? -compare(a, b) : compare(a, b))
    || compareItems(a, b));
}
