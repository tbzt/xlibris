// Les lignes de la notice qui se corrigent sur place (S198) : quel champ, quel texte au départ, et la fiche corrigée. Fonctions pures.

import { peopleLabel, publisherLabel } from './catalog.js';
import { rangeText } from './games.js';
import { genreSuggestions } from './genre.js';
import { parseCode } from './isbn.js';
import { periodText } from './issues.js';
import { applyEdit, knownUniverses } from './item-edit.js';
import { editionLabel, seriesLabel, tomeLabel } from './media.js';
import { knownPlaces } from './search.js';

const COMMAS = 'À séparer par des virgules.';
const usedIn = (items, field) => [...new Set(items.map(({ meta }) => meta[field]?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));

/** Lignes de la notice qui se corrigent : libellé → { champ, texte, aide, numerique, connus }. Les autres (dates, possession…) ont leurs commandes. */
export function correctable(item, items) {
  const used = (field) => usedIn(items, field);
  const { meta, ids, manuel } = item;
  const list = (values) => values?.join(', ');
  const numerique = true;
  return new Map(Object.entries({
    Titre: { champ: 'titre', texte: meta.titre },
    [peopleLabel(item)]: { champ: 'auteurs', texte: list(meta.auteurs), aide: COMMAS },
    [seriesLabel(item.type)]: { champ: 'serie', texte: meta.serie, connus: () => used('serie') },
    [tomeLabel(item.type)]: { champ: 'tome', texte: meta.tome },
    Gamme: { champ: 'gamme', texte: meta.gamme, connus: () => used('gamme') },
    'Titre original': { champ: 'titreOriginal', texte: meta.titreOriginal },
    Univers: { champ: 'univers', texte: item.univers?.valeur, connus: () => knownUniverses(items) },
    Genre: { champ: 'genre', texte: meta.genre, connus: () => genreSuggestions(items, item.type) },
    Styles: { champ: 'styles', texte: list(meta.styles), aide: COMMAS },
    'Système de jeu': { champ: 'systeme', texte: meta.systeme, connus: () => used('systeme') },
    Joueureuses: { champ: 'joueurs', texte: rangeText(meta.joueursMin, meta.joueursMax), aide: 'Par exemple « 2 à 4 ».' },
    Durée: { champ: 'duree', texte: rangeText(meta.dureeMin, meta.dureeMax), aide: 'En minutes, ou « 1h ».' },
    Âge: { champ: 'ageMin', texte: meta.ageMin, numerique },
    Mécanismes: { champ: 'mecanismes', texte: list(meta.mecanismes), aide: COMMAS },
    [publisherLabel(item)]: { champ: 'editeur', texte: meta.editeur, connus: () => used('editeur') },
    'Collection de l\'éditeur': { champ: 'collection', texte: meta.collection, connus: () => used('collection') },
    [editionLabel(item.type)]: { champ: 'edition', texte: meta.edition },
    'Type d\'ouvrage': { champ: 'typeOuvrage', texte: meta.typeOuvrage, connus: () => used('typeOuvrage') },
    Parution: { champ: 'parution', texte: periodText(meta.parution), aide: 'Par exemple « juin 2019 ».' },
    Année: { champ: 'annee', texte: meta.annee, numerique },
    Pages: { champ: 'pages', texte: meta.pages, numerique },
    Langue: { champ: 'langue', texte: meta.langue, aide: 'Code à deux lettres : fr, en…' },
    ISBN: { champ: 'isbn', texte: ids?.isbn, numerique },
    EAN: { champ: 'ean', texte: ids?.ean, numerique },
    ISSN: { champ: 'issn', texte: ids?.issn },
    'Prix d\'origine': { champ: 'prixInitial', texte: meta.prixInitial?.montant, aide: `En ${meta.prixInitial?.devise ?? 'EUR'}.` },
    État: { champ: 'etat', texte: manuel?.etat },
    Emplacement: { champ: 'emplacement', texte: manuel?.emplacement, connus: () => knownPlaces(items) },
    'Prix payé': { champ: 'prixPaye', texte: manuel?.prixPaye, aide: 'En euros.' },
    Étiquettes: { champ: 'etiquettes', texte: list(item.etiquettes), aide: COMMAS },
  }));
}

/** La fiche avec cette seule valeur changée ; lève une erreur lisible. */
export function correct(item, champ, valeur, date) {
  const code = valeur.replace(/[\s-]/g, '');
  if (['isbn', 'ean'].includes(champ) && code && !parseCode(code)) throw new Error('Ce code n\'est pas valide : un chiffre est sans doute faux.');
  if (['annee', 'pages', 'ageMin'].includes(champ) && valeur.trim() && !Number.isFinite(Number(valeur.replace(',', '.')))) throw new Error('Un nombre est attendu.');
  return applyEdit(item, { [champ]: valeur }, date);
}
