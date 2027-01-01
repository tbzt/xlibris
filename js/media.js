// Ce qui change d'un média à l'autre dans une même fiche (S87, revue d'expérience n° 4, G4, G5) : la ligne de faits sous le
// titre, les champs de « Modifier » et les mots des dates. Fonctions pures ; aucun champ nouveau.

import { SUPPORT_LABELS, activityOfType, rayonOfType } from './catalog.js';
import { ageText, durationText, playersText } from './games.js';
import { capitalize } from './words.js';

const supportWord = (label) => (label === label.toLocaleUpperCase('fr') ? label : label.toLocaleLowerCase('fr'));

/** Ce qui décide, d'un coup d'œil : type et système d'un JdR, joueurs et durée d'un jeu, genre d'un disque ou d'un film. '' si rien n'est connu. */
export function factsText({ type, meta, supports = [] }) {
  const rayon = rayonOfType(type);
  const game = ['jeu', 'jeuvideo'].includes(type);
  const facts = type === 'jdr' ? [meta.typeOuvrage, meta.systeme] : game ? [playersText(meta), durationText(meta), ageText(meta)].map((fact) => fact?.replaceAll(' ', '\u00a0')) : []; // « dès 10 ans » ne se coupe pas
  const known = facts.some(Boolean);
  // La boîte d'un jeu de société va de soi dès qu'il y a mieux à dire.
  const worn = supports.filter((support) => !(type === 'jeu' && known && support === 'boite')).map((support) => SUPPORT_LABELS[support]).filter(Boolean);
  const object = [meta.pages && `${meta.pages} pages`, worn.map(supportWord).join(' et ')].filter(Boolean).join(', ');
  const genre = ['musique', 'films'].includes(rayon) && meta.genre;
  return capitalize([...facts, object, genre].filter(Boolean).join(' · '));
}

const isBook = (type) => rayonOfType(type) === 'livres' || type === 'livrejeu';
const isMusic = (type) => rayonOfType(type) === 'musique';
const isScreen = (type) => rayonOfType(type) === 'films';
const isGame = (type) => ['jeu', 'jeuvideo'].includes(type);
export const printed = (type) => isBook(type) || type === 'jdr';
/** Styles en plus du genre : disques (S22), et tout ce qui se lit (S118). */
export const hasStyles = (type) => isMusic(type) || printed(type);

// Champ du formulaire → médias où il a un sens ; un champ absent d'ici vaut pour tous.
const FIELD_MEDIA = {
  titreOriginal: (type) => (printed(type) && type !== 'magazine') || isScreen(type),
  serie: (type) => printed(type) || type === 'serie',
  tome: (type) => printed(type) || type === 'serie',
  gamme: (type) => ['jdr', 'livrejeu', 'jeu'].includes(type),
  systeme: (type) => type === 'jdr',
  typeOuvrage: (type) => type === 'jdr',
  joueurs: isGame,
  duree: isGame,
  ageMin: isGame,
  mecanismes: isGame,
  collection: (type) => printed(type) && type !== 'magazine',
  forme: (type) => type === 'livre', // S122
  styles: hasStyles,
  pages: printed,
  isbn: (type) => printed(type) && type !== 'magazine',
  auteurs: (type) => type !== 'magazine', // S170
  autres: (type) => type !== 'magazine',
  issn: (type) => type === 'magazine',
  parution: (type) => type === 'magazine',
  pdf: printed,
  // Un film ou une partie tient dans la journée : la date de début n'y dit rien.
  debut: (type) => !['film', 'docu', 'spectacle', 'jeu'].includes(type),
};

/** Champs de « Modifier » qui ne valent pas pour tous les médias. */
export const MEDIA_FIELDS = Object.keys(FIELD_MEDIA);

/** Ce champ a-t-il un sens pour cette catégorie ? L'interface montre quand même un champ rempli. */
export const fieldFits = (name, type) => FIELD_MEDIA[name]?.(type) ?? true;

// S196 : vides, ces champs restent sous les yeux dans « Modifier » ; les autres se demandent. Un champ absent d'ici attend d'être rempli ou demandé.
const FIRST_FIELDS = {
  titre: () => true,
  auteurs: () => true,
  editeur: () => true,
  annee: () => true,
  serie: (type) => type !== 'jdr',
  tome: (type) => type !== 'jdr',
  gamme: (type) => type === 'jdr',
  typeOuvrage: () => true,
  joueurs: () => true,
  duree: () => true,
  parution: () => true,
};
/** Champ d'« Ouvrage » montré même vide, pour cette catégorie. */
export const comesFirst = (name, type) => fieldFits(name, type) && Boolean(FIRST_FIELDS[name]?.(type));

/** Aide du champ Styles (S118). */
export const styleHint = (type) => `Autant que vous voulez, séparés par des virgules (${isMusic(type) ? 'Disco, Synth-pop…' : type === 'jdr' ? 'Lovecraftien, Enquête…' : 'Historique, Dystopie…'}).`;

/** Aide du champ Genre. */
export function genreHint(type) {
  const examples = isMusic(type) ? 'Genre Discogs (Rock, Electronic…)' : isScreen(type) ? 'Comédie, policier, animation…'
    : isGame(type) ? 'Stratégie, ambiance, coopératif…' : type === 'jdr' ? 'Fantastique, science-fiction, enquête…' : type === 'livre' ? 'Policier, science-fiction, horreur…' : 'Aventure, humour, historique…';
  if (type === 'magazine') return 'Jeu de rôle, science, musique… ; sert au filtre et au rangement.';
  return `${examples} ; sert au filtre et au rangement.`;
}

/** S170 : la série d'un magazine est son titre, le tome son numéro. */
export const seriesLabel = (type) => (type === 'magazine' ? 'Magazine' : 'Série');
export const tomeLabel = (type) => (type === 'magazine' ? 'Numéro' : 'Tome');
export const editionLabel = (type) => (isMusic(type) ? 'Pressage' : 'Édition');
export const printedPriceHint = (type) => `Prix ${type === 'magazine' ? 'imprimé sur la couverture' : printed(type) ? 'imprimé sur le livre' : 'du neuf à sa sortie'} ; un nouveau montant est noté en euros.`;

/** Mot de la date de fin : « terminé » un livre, « vu » un film, « joué » à un jeu de société ; « abandonné » partout. */
export function endWord(type, statut) {
  if (statut === 'abandonne') return 'abandonné';
  return type === 'jeu' ? 'joué' : activityOfType(type) === 'film' ? 'vu' : 'terminé';
}
