// Le catalogue imprimé du Classique (S137) : une notice par volume, rangée au nom de son auteur, et des feuillets. Fonctions pures.

import { isMusicType, rayonOfType, statusLabelsFor } from './catalog.js';
import { filingOf, filingTitle, letterOfName, sortItems, splitPerson } from './order.js';
import { othersOf } from './roles.js';
import { familyOf, tileScale } from './spine.js';
import { hasCover } from './style.js';

/** Nom d'un auteur : { famille, prenom }, ou null sans auteur. Un artiste garde son nom entier. */
export function headOf({ type, meta }) {
  const name = meta.auteurs?.find((nom) => nom?.trim());
  if (!name) return null;
  return isMusicType(type) ? { famille: name.trim(), prenom: '' } : splitPerson(name);
}

/** Lettre sous laquelle un volume se range ; « # » pour un chiffre ou un signe. */
export const letterOf = (item) => letterOfName(filingOf([item]).get(item).nom);

/** Tête d'une notice (S138) : ce qui range le volume. L'auteur d'un livre, l'artiste d'un disque, sinon la série ou la gamme : « CITÉS OBSCURES (Les) ». */
function entryOf(item, { tete }) {
  if (isMusicType(item.type)) return headOf(item);
  if (item.type === 'livre') return tete;
  const name = (item.type === 'jdr' && item.meta.gamme?.trim()) || item.meta.serie?.trim() || item.meta.gamme?.trim();
  if (!name) return null;
  const famille = filingTitle(name);
  return { famille, prenom: name.endsWith(famille) ? name.slice(0, -famille.length).replace(/[^\p{L}\p{N}'’]+/gu, ' ').trim() : '' };
}
/** Auteurs écrits après le titre, quand ce n'est pas l'un d'eux qui range le volume. */
export const signedBy = (item) => (item.type === 'livre' || isMusicType(item.type) ? [] : (item.meta.auteurs ?? []).filter((nom) => nom?.trim()).slice(0, 2));

/** Où est le volume, s'il n'est pas à sa place ou s'il attend d'être lu : « À lire », « Chez Marie »… ; '' sinon. */
export function whereabouts(item) {
  const loan = item.prets?.find(({ rendu }) => !rendu);
  if (loan) return `Chez ${loan.a}`;
  if (item.possession === 'wishlist') return 'En wishlist';
  if (item.possession === 'attendu') return 'Attendu';
  if (item.possession === 'emprunte') return item.emprunt?.rendu ? 'Rendu' : 'Emprunté';
  return ['pile', 'en_cours'].includes(item.lecture?.statut) ? statusLabelsFor(item)?.[item.lecture.statut] ?? '' : '';
}

/** Ce qui suit le titre : « t. 3 », « trad. Jean Bonnefoy », éditeur, année. */
export function detailsOf(item) {
  const { meta } = item;
  const translators = othersOf(item).find(({ role }) => role === 'traducteur')?.noms ?? [];
  return [meta.tome && `t.\u00a0${meta.tome}`, meta.sousTitre, translators.length && `trad. ${translators.join(' et ')}`, meta.editeur, meta.annee].filter(Boolean).map(String);
}

const LEAF = 18; // notices d'un feuillet : une page de deux colonnes

/**
 * Feuillets d'une catégorie : [{ notices: [{ item, rang, lettre, tete, nom }], lettres, planche, vignettes, de, a }]. lettre : donnée à la première notice
 * d'une lettre ; tete : null quand c'est celle de la notice d'avant, dans le même feuillet ; nom : toujours. planche : le plus grand volume du feuillet qui
 * a une couverture ; vignettes : d'autres, d'autres séries. Un dernier feuillet trop maigre rejoint le précédent.
 */
export function leavesOf(items) {
  const files = filingOf(items);
  const letterIn = (item) => letterOfName(files.get(item).nom);
  const sorted = sortItems(items);
  const count = Math.max(1, Math.round(sorted.length / LEAF));
  const size = Math.ceil(sorted.length / count);
  const leaves = [];
  let letter = null;
  for (let start = 0; start < sorted.length; start += size) {
    const members = sorted.slice(start, start + size);
    let before = null;
    const notices = members.map((item, index) => {
      const tete = entryOf(item, files.get(item));
      const same = tete && before && tete.famille === before.famille && tete.prenom === before.prenom;
      before = tete;
      const lettre = letterIn(item) === letter ? null : letterIn(item);
      letter = letterIn(item);
      return { item, rang: start + index + 1, lettre, tete: same ? null : tete, nom: tete?.famille ?? '' };
    });
    const covered = members.filter(hasCover);
    const planche = covered.reduce((best, item) => (!best || tileScale(item) > tileScale(best) ? item : best), null);
    const families = new Set(planche ? [familyOf(planche)] : []);
    const vignettes = covered.filter((item) => !families.has(familyOf(item)) && families.add(familyOf(item))).slice(0, 5);
    const name = (item) => entryOf(item, files.get(item))?.famille ?? filingTitle(item.meta.titre, item.meta.langue);
    leaves.push({ notices, lettres: new Set(members.map(letterIn)), planche, vignettes, de: name(members[0]), a: name(members.at(-1)) });
  }
  return leaves;
}

/** Ordre annoncé d'une catégorie : ce qui la range. */
export function orderText(items) {
  const all = (test) => items.every(({ type }) => test(type));
  if (all(isMusicType)) return 'par artiste';
  if (all((type) => type === 'livre')) return 'par auteurice';
  if (all((type) => type === 'jdr')) return 'par gamme';
  if (all((type) => type === 'magazine')) return 'par titre, puis numéro';
  return all((type) => rayonOfType(type) === 'livres' || type === 'livrejeu') ? 'par série' : 'par titre';
}
