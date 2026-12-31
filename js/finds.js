// Ranger (S89, docs/proposition-ressenti.md § 3 A) : la place d'un volume qui arrive sur l'étagère, et un fait vrai
// à son sujet s'il y en a un. Fonctions pures : rien n'est enregistré.
//
// Une trouvaille ne vient que de champs montrables de la fiche ; un champ absent ou déduit (« deduit: true ») fait tomber
// la règle. On salue ce qui arrive, on n'annonce jamais ce qui manque.

import { arrangeItems } from './arrangement.js';
import { categoryOf } from './catalog.js';
import { fieldState } from './evidence.js';
import { normalize } from './search.js';
import { isMagazine } from './issues.js';
import { seriesId, tomeNumber } from './series.js';

const NEIGHBOURS = 3; // dos montrés de chaque côté dans la scène
const OLDEST_AMONG = 3; // « le plus ancien » n'a de sens qu'avec au moins trois autres années connues

/** Sur l'étagère : possédé, ou emprunté et encore à la maison (« Chez moi »). Ni wishlist, ni attendu, ni rendu. */
export const isOnShelf = (item) => item.possession === 'possede'
  || (item.possession === 'emprunte' && Boolean(item.emprunt) && !item.emprunt.rendu);

/** Titre d'un volume dans une phrase. */
const named = (item) => `« ${item.meta.titre?.trim() || 'Sans titre'} »`;

/** Le champ peut-il fonder une phrase : rempli, et ni déduit ni désigné comme tel par sa provenance ? */
function shown(item, field) {
  const value = item.meta?.[field];
  const filled = Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && String(value).trim() !== '';
  return filled && fieldState(item, field) !== 'deduit';
}

const yearOf = (item) => (shown(item, 'annee') && Number.isFinite(Number(item.meta.annee)) ? Number(item.meta.annee) : null);

/**
 * Place du volume sur l'étagère, dans le rangement choisi (Rayon, Univers, Genre, Teinte) :
 * { group, before: [volumes à gauche, du plus loin au plus proche], after: [à droite] }, ou null s'il n'y est pas.
 */
export function neighboursOf(item, items, arrangement, hexOf = () => '#808080') {
  if (!isOnShelf(item)) return null;
  const shelf = [...items.filter((other) => other.id !== item.id && isOnShelf(other)), item];
  for (const group of arrangeItems(shelf, arrangement, hexOf)) {
    const at = group.items.findIndex((other) => other.id === item.id);
    if (at < 0) continue;
    return {
      group: group.name,
      before: group.items.slice(Math.max(0, at - NEIGHBOURS), at),
      after: group.items.slice(at + 1, at + 1 + NEIGHBOURS),
    };
  }
  return null;
}

/** « Rangé entre « A » et « B ». », d'après les voisins immédiats. */
export function placeText(place) {
  if (!place) return '';
  const [left, right] = [place.before.at(-1), place.after[0]];
  if (left && right) return `Rangé entre ${named(left)} et ${named(right)}.`;
  if (left || right) return `Rangé à côté de ${named(left ?? right)}.`;
  return `Premier volume de l'étagère « ${place.group} ».`;
}

// ——— Trouvailles, dans l'ordre où elles sont essayées ———

/** Série qui se rejoint : le tome arrivé comble un trou entre deux tomes présents ; au moins trois se suivent. */
function seriesJoined(item, others) {
  if (isMagazine(item) || !shown(item, 'serie') || !shown(item, 'tome')) return null;
  const tome = tomeNumber(item.meta.tome);
  const key = seriesId(item);
  if (!tome || !key) return null;
  const present = new Set(others.filter((other) => seriesId(other) === key && shown(other, 'tome'))
    .map((other) => tomeNumber(other.meta.tome)).filter(Boolean));
  if (!present.has(tome - 1) || !present.has(tome + 1)) return null;
  let [first, last] = [tome, tome];
  while (present.has(first - 1)) first -= 1;
  while (present.has(last + 1)) last += 1;
  return { texte: `Les tomes ${first} à ${last} de « ${item.meta.serie.trim()} » se suivent désormais.`, champs: ['serie', 'tome'] };
}

/** Plus ancien de sa catégorie, parmi au moins trois autres années connues. */
function oldestOfShelf(item, others) {
  const year = yearOf(item);
  if (year === null) return null;
  const { key, plural } = categoryOf(item);
  const years = others.filter((other) => categoryOf(other).key === key).map(yearOf).filter((other) => other !== null);
  if (years.length < OLDEST_AMONG || years.some((other) => other <= year)) return null;
  return { texte: `Paru en ${year} : rien n'est plus ancien parmi vos ${plural.toLowerCase()}.`, champs: ['annee'] };
}

/** Un auteur déjà présent, avec un volume qui n'est pas de la même série. */
function authorKnown(item, others) {
  if (!shown(item, 'auteurs')) return null;
  const key = seriesId(item);
  for (const author of item.meta.auteurs) {
    const name = normalize(author ?? '').trim();
    if (!name) continue;
    const other = others.find((candidate) => (!key || seriesId(candidate) !== key) && shown(candidate, 'auteurs')
      && candidate.meta.auteurs.some((theirs) => normalize(theirs ?? '').trim() === name));
    if (other) return { texte: `${author.trim()} est déjà sur vos étagères, avec ${named(other)}.`, champs: ['auteurs'] };
  }
  return null;
}

/** Même année qu'un seul autre volume de la catégorie : rare, donc digne d'être dit (sinon, silence). */
function sameYear(item, others) {
  const year = yearOf(item);
  if (year === null) return null;
  const { key } = categoryOf(item);
  const same = others.filter((other) => categoryOf(other).key === key && yearOf(other) === year);
  if (same.length !== 1) return null;
  return { texte: `Paru en ${year}, la même année que ${named(same[0])}.`, champs: ['annee'] };
}

const RULES = [seriesJoined, oldestOfShelf, authorKnown, sameYear];

/** Trouvaille au sujet de item, parmi les autres volumes de l'étagère : { texte, champs } ou null. */
export function findFor(item, others) {
  const shelf = others.filter((other) => other.id !== item.id && isOnShelf(other));
  for (const rule of RULES) {
    const found = rule(item, shelf);
    if (found) return found;
  }
  return null;
}

/**
 * S105 « Dévoiler » (docs/proposition-ressenti-2.md § 2.1) : quelle scène jouer après un ajout. Un volume ajouté seul au
 * Scanner se dévoile (il se retourne et montre sa couverture) ; un lot, ou un ajout depuis la file, garde la bande
 * d'étagère de S89, une seule scène à la fin. Rien n'est arrivé sur l'étagère (wishlist, attendu, emprunt rendu) : null.
 * Choix de l'utilisateur (2026-12-24) : le dévoilement remplace la bande, la place reste dite en mots.
 */
export function sceneFor(added, { single = false } = {}) {
  if (!added.some(isOnShelf)) return null;
  return single && added.length === 1 ? 'devoiler' : 'ranger';
}

/**
 * Un ajout, à l'unité ou par lot : une seule scène (le premier volume posé sur l'étagère) et une trouvaille au plus.
 * items : la bibliothèque, volumes ajoutés compris. → { item, place, find } ou null (wishlist, attendus, emprunts rendus).
 */
export function shelving(added, items, arrangement, hexOf) {
  const placed = added.filter(isOnShelf);
  if (!placed.length) return null;
  const [item] = placed;
  let find = null;
  for (const candidate of placed) {
    find = findFor(candidate, items);
    if (find) break;
  }
  return { item, place: neighboursOf(item, items, arrangement, hexOf), find };
}
