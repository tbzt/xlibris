// Rangements (Type, Univers, Teinte), piles de séries du mur, tris de la liste.

import { RAYON_LABELS, categoryOf } from './catalog.js';
import { READING_LABELS } from './schema.js';
import { filingOf, sortItems } from './order.js';
import { artistSortName, compareItems, familyOf, spineArtist, stackOf } from './spine.js';
import { compareWish } from './wish.js';

export const VIEW_LABELS = { etagere: 'Étagère', mur: 'Mur', archipel: 'Archipel', liste: 'Liste', catalogue: 'Catalogue' }; // archipel : S93 ; catalogue (S137) : au Classique seulement (style.js, viewOf)
// S27 : la valeur « type » est gardée dans les réglages ; elle range désormais par rayon, puis catégorie.
export const ARRANGEMENT_LABELS = { type: 'Rayon', univers: 'Univers', genre: 'Genre', teinte: 'Teinte' };
const NO_UNIVERSE = 'Sans univers';
const NO_GENRE = 'Sans genre';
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
 * Groupes par nom (univers, genre), casse et accents ignorés pour regrouper ; le volume sans nom va dans « none », à la fin.
 * Le nom affiché est la première orthographe rencontrée.
 */
function byName(items, nameOf, none) {
  const groups = new Map();
  for (const item of items) {
    const raw = nameOf(item)?.replace(/\s+/g, ' ').trim() || none;
    const key = raw.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (!groups.has(key)) groups.set(key, { name: raw, items: [] });
    groups.get(key).items.push(item);
  }
  return [...groups.values()]
    .sort((a, b) => (a.name === none) - (b.name === none) || collator.compare(a.name, b.name))
    .map(({ name, items: members }) => ({ name, items: sortItems(members) }));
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
  if (arrangement === 'univers') return byName(items, (item) => item.univers?.valeur, NO_UNIVERSE);
  if (arrangement === 'genre') return byName(items, (item) => item.meta.genre, NO_GENRE);
  return byCategory(items);
}

/**
 * Rangement par rayon (S27) : un groupe par catégorie, dans l'ordre du catalogue (Livres, Musique, Films, Ludothèque) ;
 * les livres par forme (Romans, Essais…). rayon : nom du rayon, affiché au-dessus du titre du groupe.
 */
function byCategory(items) {
  const groups = new Map();
  for (const item of items) {
    const { key, plural, rayon, rank } = categoryOf(item);
    // Surtitre omis quand il redirait le titre (« Films » > « Films »).
    if (!groups.has(key)) groups.set(key, { name: plural, rayon: RAYON_LABELS[rayon], rank, items: [] }); // S33 (R12) : surtitre toujours, même « Films › Films »
    groups.get(key).items.push(item);
  }
  return [...groups.values()].sort((a, b) => a.rank - b.rank)
    .map(({ name, rayon, items: members }) => ({ name, rayon, items: sortItems(members) }));
}

/** Pour le mur : volumes consécutifs d'une même série ou gamme réunis en une pile, dans l'ordre reçu. */
/**
 * Serre-livres de l'étagère (S23) : les volumes d'un groupe, déjà triés, découpés en suites d'une même série ou gamme.
 * [{ name, items }] : name est le nom de la série pour une suite d'au moins deux volumes, null sinon.
 * Un groupe fait d'une seule série n'a pas de serre-livres (son titre suffit) : une seule suite, sans nom.
 */
export function shelfRuns(items) {
  const runs = [];
  const files = filingOf(items);
  for (const item of items) {
    // Disques (S33, revue n° 2, R6) : suites d'un même artiste ; les autres volumes, d'une même série ou gamme.
    const artist = spineArtist(item);
    // Livres (S138) : suites d'un même auteur, qui disent l'ordre du rayon ; une série à plusieurs mains garde son propre nom.
    const { tete, mixed } = files.get(item);
    const family = artist ? `artiste:${artistSortName(artist).toLocaleLowerCase('fr')}` : tete && !mixed ? `auteur:${tete.famille}|${tete.prenom}`.toLocaleLowerCase('fr') : familyOf(item);
    const last = runs.at(-1);
    if (last && last.family === family) last.items.push(item);
    else runs.push({ family, items: [item] });
  }
  // Le titre d'un groupe dit la série, pas l'artiste (« Albums ») : un artiste garde sa plaque même seul dans le groupe.
  if (runs.length < 2 && !/^(?:artiste|auteur):/.test(runs[0]?.family ?? '')) return [{ name: null, items }];
  return runs.map(({ family, items: members }) => {
    let name = null;
    if (members.length > 1 && family.startsWith('artiste:')) name = spineArtist(members[0]);
    else if (members.length > 1 && family.startsWith('auteur:')) name = files.get(members[0]).tete.famille;
    else if (members.length > 1 && family.startsWith('famille:') && runs.length > 1) name = (members[0].meta.serie || members[0].meta.gamme).trim();
    return { name, items: members };
  });
}

export function stackFamilies(items) {
  const stacks = new Map();
  for (const item of items) {
    const family = stackOf(item);
    if (!stacks.has(family)) stacks.set(family, { family, items: [] });
    stacks.get(family).items.push(item);
  }
  return [...stacks.values()];
}

const READING_ORDER = Object.keys(READING_LABELS);
const fullTitle = ({ meta }) => [meta.titre, meta.tome, meta.sousTitre].filter(Boolean).join(' ');
const compareText = (a, b) => (a ? (b ? collator.compare(a, b) : -1) : (b ? 1 : 0)); // vides à la fin

export const LIST_COLUMNS = {
  titre: { label: 'Titre', compare: (a, b) => collator.compare(fullTitle(a), fullTitle(b)) },
  auteurs: { label: 'Auteurice(s)', compare: (a, b) => compareText(a.meta.auteurs?.join(', '), b.meta.auteurs?.join(', ')) },
  type: { label: 'Catégorie', compare: (a, b) => categoryOf(a).rank - categoryOf(b).rank },
  univers: { label: 'Univers', compare: (a, b) => compareText(a.univers?.valeur, b.univers?.valeur) },
  annee: { label: 'Année', compare: (a, b) => (a.meta.annee ?? Infinity) - (b.meta.annee ?? Infinity) },
  statut: {
    label: 'Statut', // S27 : lu, vu, joué
    compare: (a, b) => {
      const rank = (item) => (item.lecture?.statut ? READING_ORDER.indexOf(item.lecture.statut) : READING_ORDER.length);
      return rank(a) - rank(b);
    },
  },
  // S25 : seulement quand tout ce qui est listé est en wishlist (à la place de « Lecture »).
  envie: { label: 'Envie', compare: compareWish },
  // S44 : retrouver ce qu'on vient d'ajouter ; le plus récent d'abord au premier tri.
  ajout: { label: 'Ajout', compare: (a, b) => compareText(a.dates?.ajout, b.dates?.ajout), newestFirst: true },
};

/** Colonnes affichées : « Envie » remplace « Lecture » pour une liste faite de wishlist seulement. */
export const listColumns = (items) => {
  const wishOnly = items.length > 0 && items.every(({ possession }) => possession === 'wishlist');
  return Object.keys(LIST_COLUMNS).filter((column) => (wishOnly ? column !== 'statut' : column !== 'envie'));
};

/** Tri de la liste ; à égalité, ordre de l'étagère. Les valeurs vides restent à la fin, même en ordre décroissant. */
export function sortForList(items, column, descending = false) {
  const { compare } = LIST_COLUMNS[column];
  const isEmpty = {
    auteurs: (item) => !item.meta.auteurs?.length,
    univers: (item) => !item.univers?.valeur,
    annee: (item) => item.meta.annee == null,
    statut: (item) => !item.lecture?.statut,
    ajout: (item) => !item.dates?.ajout,
    envie: (item) => item.souhait?.envie == null && item.souhait?.prixVise == null,
  }[column] ?? (() => false);
  return [...items].sort((a, b) => (isEmpty(a) - isEmpty(b))
    || (descending ? -compare(a, b) : compare(a, b))
    || compareItems(a, b));
}
