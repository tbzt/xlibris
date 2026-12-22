// Personnes qui lisent sans avoir de compte (S61) : un enfant, un proche. Fonctions pures.
//
// Le compte connecté est un lecteur parmi d'autres (ME). Chaque bibliothèque a son lecteur : les statuts, notes et écoutes
// notés dans « Bibliothèque de Léo » sont ceux de Léo, pas ceux du parent qui tient l'appareil.
// users/{uid}/settings/lecteurs : { personnes: [{ id, nom }], parBibliotheque: { idBibliothèque: id } } — propre au compte.
// Lecture d'une personne : même document qu'une lecture personnelle, avec sa clé et le champ lecteur.

import { readingKey } from './libraries.js';
import { normalize } from './search.js';

export const ME = ''; // le compte connecté : ses clés et ses documents n'ont pas changé
const NAME_MAX = 40;
const isReaderId = (id) => typeof id === 'string' && /^p[a-z0-9]{4,20}$/.test(id);

export function cleanReaders(raw) {
  const personnes = (Array.isArray(raw?.personnes) ? raw.personnes : [])
    .filter((person) => isReaderId(person?.id) && typeof person.nom === 'string' && person.nom.trim())
    .map(({ id, nom }) => ({ id, nom: nom.trim() }));
  const known = new Set(personnes.map(({ id }) => id));
  const parBibliotheque = Object.fromEntries(Object.entries(raw?.parBibliotheque ?? {}).filter(([, id]) => known.has(id)));
  return { personnes, parBibliotheque };
}

/** Lecteur d'une bibliothèque : une personne, ou le compte. */
export const readerOf = (readers, libraryId) => readers.parBibliotheque[libraryId] ?? ME;
/** Nom d'une personne ; '' pour le compte lui-même. */
export const readerName = (readers, id) => readers.personnes.find((person) => person.id === id)?.nom ?? '';
export const readerKey = (libraryId, itemId, reader = ME) => `${readingKey(libraryId, itemId)}${reader ? `__${reader}` : ''}`;

function checkedName(readers, name, except = null) {
  const nom = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (!nom) throw new Error('Indiquez un prénom.');
  if (nom.length > NAME_MAX) throw new Error(`Prénom trop long (${NAME_MAX} caractères au plus).`);
  if (readers.personnes.some((person) => person.id !== except && normalize(person.nom) === normalize(nom))) throw new Error(`« ${nom} » existe déjà.`);
  return nom;
}

export const withReader = (readers, id, name) => ({ ...readers, personnes: [...readers.personnes, { id, nom: checkedName(readers, name) }] });
export const renamedReader = (readers, id, name) => ({ ...readers, personnes: readers.personnes.map((person) => (person.id === id ? { id, nom: checkedName(readers, name, id) } : person)) });
export const withoutReader = (readers, id) => cleanReaders({ ...readers, personnes: readers.personnes.filter((person) => person.id !== id) });
export function withLibraryReader(readers, libraryId, id) {
  const { [libraryId]: ignored, ...others } = readers.parBibliotheque;
  return cleanReaders({ ...readers, parBibliotheque: id ? { ...others, [libraryId]: id } : others });
}

/** Personnes d'une sauvegarde ajoutées à celles du compte ; une personne connue garde son nom actuel. */
export const mergeReaders = (readers, others) => cleanReaders({
  ...readers, personnes: [...readers.personnes, ...others.personnes.filter(({ id }) => !readers.personnes.some((person) => person.id === id))],
});

/** Lectures d'une personne (ou du compte) parmi toutes celles du compte. */
export const readingsOf = (records, reader) => records.filter(({ lecteur = ME }) => lecteur === reader);
