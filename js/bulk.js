// Actions groupées (S28) : un même changement appliqué à plusieurs volumes sélectionnés. Fonctions pures.
// Chaque action rend les volumes réellement changés ; un volume déjà dans l'état voulu est laissé tel quel.

import { CATEGORIES, SUPPORTS_BY_RAYON, isMusicType, resolveKind, statusChoicesFor, statusLabelsFor } from './catalog.js';
import { applyEdit, canLend, lend, parseTags } from './item-edit.js';
import { markBought, setReadingStatus } from './reading.js';
import { borrow, closeBorrow, giveBackBorrowed, isAtHome } from './borrow.js';
import { isAwaited, placeOrder, receiveOrder } from './orders.js';
import { hasStyles } from './media.js';
import { normalize } from './search.js';

/** Libellés des actions (journal, bandeau « Annuler »). */
export const BULK_ACTIONS = {
  genre: 'Genre',
  styleAdd: 'Style ajouté',
  styleRemove: 'Style retiré',
  tagAdd: 'Étiquette ajoutée',
  tagRemove: 'Étiquette retirée',
  place: 'Emplacement',
  type: 'Catégorie',
  statut: 'Statut',
  possession: 'Possession',
  giveBack: 'Rendu',
  lend: 'Prêt',
  delete: 'Supprimer',
};

/** Statuts proposés en masse quand la sélection mêle lectures, films et jeux : valeurs communes, mots génériques. */
export const BULK_STATUS_LABELS = {
  pile: 'À lire, voir, jouer',
  en_cours: 'En cours',
  lu: 'Lu, vu, joué',
  abandonne: 'Abandonné',
};

/** Mots des statuts pour la sélection : ceux de l'activité si elle est la même partout (À voir, Vu), sinon génériques. */
export function statusWordsFor(items) {
  const words = items.filter((item) => !isMusicType(item.type)).map(statusLabelsFor);
  if (!words.length) return null; // que des disques : pas de statut
  // Que des jeux de société (S87) : À jouer, Joué, et les autres statuts que l'un d'eux porte déjà.
  if (items.every(({ type }) => type === 'jeu' || isMusicType(type))) {
    const offered = new Set(items.flatMap((item) => Object.keys(statusChoicesFor(item) ?? {})));
    return Object.fromEntries(Object.entries(words[0]).filter(([value]) => offered.has(value)));
  }
  return words.every((labels) => labels === words[0]) ? words[0] : BULK_STATUS_LABELS;
}

/** Valeur commune à tous les volumes (getter), ou undefined si elles diffèrent ou s'il n'y a aucun volume. */
export function sharedValue(items, getter) {
  if (!items.length) return undefined;
  const first = getter(items[0]) ?? '';
  return items.every((item) => (getter(item) ?? '') === first) ? first : undefined;
}

/**
 * Étiquettes à proposer pour la sélection : d'abord celles qu'elle porte (count : nombre de volumes qui l'ont),
 * de la plus répandue à la plus rare, puis les autres étiquettes connues (count 0), jusqu'à limit en tout.
 */
export function tagCoverage(items, known = [], limit = 16) {
  const counts = new Map(); // clé normalisée → { tag, count }
  for (const tag of items.flatMap(({ etiquettes }) => etiquettes ?? [])) {
    const key = normalize(tag);
    const entry = counts.get(key) ?? { tag, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  const carried = [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'fr'));
  const others = known.filter((tag) => !counts.has(normalize(tag))).map((tag) => ({ tag, count: 0 }));
  return [...carried, ...others].slice(0, Math.max(limit, carried.length));
}

const sameTags = (a = [], b = []) => a.length === b.length && a.every((tag, index) => tag === b[index]);

function withTags(item, tags) {
  if (sameTags(item.etiquettes, tags)) return item;
  const { etiquettes, ...rest } = item;
  return tags.length ? { ...rest, etiquettes: tags } : rest;
}

/** Catégorie changée ; les supports qui n'existent pas dans le nouveau rayon sont remplacés par celui par défaut. */
function withCategory(item, type, date) {
  const category = CATEGORIES[type];
  if (!category) throw new Error('Catégorie inconnue.');
  if (item.type === type) return item;
  const allowed = SUPPORTS_BY_RAYON[category.rayon];
  const kept = (item.supports ?? []).filter((support) => allowed.includes(support));
  return applyEdit(item, { type, supports: kept.length ? kept : resolveKind(type).supports }, date);
}

/** Un volume → sa version après l'action (le même objet s'il n'y a rien à changer). */
function applyOne(item, action, value, date, several) {
  switch (action) {
    case 'genre': {
      const genre = String(value ?? '').replace(/\s+/g, ' ').trim();
      return (item.meta.genre ?? '') === genre ? item : applyEdit(item, { genre }, date);
    }
    case 'styleAdd': { // S118 : pas de styles pour un film ou un jeu, laissé tel quel
      const current = item.meta.styles ?? [];
      const known = new Set(current.map(normalize));
      const added = hasStyles(item.type) ? parseTags(value).filter((style) => !known.has(normalize(style))) : [];
      return added.length ? applyEdit(item, { styles: [...current, ...added].join(', ') }, date) : item;
    }
    case 'styleRemove': {
      const current = item.meta.styles ?? [];
      const kept = current.filter((style) => normalize(style) !== normalize(String(value ?? '').trim()));
      return kept.length === current.length ? item : applyEdit(item, { styles: kept.join(', ') }, date);
    }
    case 'place': {
      const place = String(value ?? '').replace(/\s+/g, ' ').trim();
      return (item.manuel?.emplacement ?? '') === place ? item : applyEdit(item, { emplacement: place }, date);
    }
    case 'tagAdd': {
      const current = item.etiquettes ?? [];
      const known = new Set(current.map(normalize));
      return withTags(item, [...current, ...parseTags(value).filter((tag) => !known.has(normalize(tag)))]);
    }
    case 'tagRemove': {
      const removed = normalize(String(value ?? '').trim());
      return withTags(item, (item.etiquettes ?? []).filter((tag) => normalize(tag) !== removed));
    }
    case 'type':
      return withCategory(item, value, date);
    case 'statut': {
      if (isMusicType(item.type) || (item.lecture?.statut ?? '') === (value ?? '')) return item; // pas de statut pour un disque
      // S56 : plusieurs volumes d'un coup, c'est du catalogage : seules les lectures en cours se terminent aujourd'hui.
      return setReadingStatus(item, value || null, date, several ? { dated: item.lecture?.statut === 'en_cours' } : {});
    }
    case 'possession': {
      if (item.possession === value) return item;
      // S86 : comme pour « Lu », plusieurs volumes d'un coup n'ont pas été achetés ni commandés ce jour-là.
      if (value === 'possede') return isAwaited(item) ? receiveOrder(item, date) : markBought(item, date, null, { dated: !several });
      if (value === 'attendu') return placeOrder(item, several ? { commandeLe: '' } : {}, date);
      if (value === 'wishlist') {
        const { emprunt, commande, ...rest } = item;
        return { ...rest, ...closeBorrow(item, date), possession: 'wishlist' };
      }
      if (value === 'emprunte') return borrow(item, {}, date); // médiathèque par défaut, à rendre dans trois semaines
      throw new Error('Possession inconnue.');
    }
    case 'giveBack':
      return isAtHome(item) ? giveBackBorrowed(item, date) : item; // emprunts rendus ensemble (S29)
    case 'lend': // S159 : { a, member } ; ce qui ne peut pas se prêter reste tel quel
      return canLend(item) ? lend(item, value.a, date, value.member) : item;
    default:
      throw new Error(`Action inconnue : ${action}.`);
  }
}

/**
 * Applique l'action aux volumes. Retourne { changed: [{ before, after }], unchanged } ;
 * lève une erreur lisible (titre du volume en tête) si un résultat est refusé, sans rien appliquer.
 * La suppression n'est pas traitée ici : elle ne transforme pas les volumes.
 */
export function applyBulk(items, action, value, date) {
  if (action === 'tagAdd' && !parseTags(value).length) throw new Error('Indiquez au moins une étiquette.');
  if (action === 'styleAdd' && !parseTags(value).length) throw new Error('Indiquez au moins un style.');
  if (action === 'tagRemove' && !String(value ?? '').trim()) throw new Error('Choisissez l\'étiquette à retirer.');
  const changed = [];
  let unchanged = 0;
  for (const item of items) {
    let after;
    try {
      after = applyOne(item, action, value, date, items.length > 1);
    } catch (error) {
      throw new Error(`« ${item.meta.titre} » : ${error.message}`);
    }
    if (after === item) unchanged += 1;
    else changed.push({ before: item, after });
  }
  return { changed, unchanged };
}
