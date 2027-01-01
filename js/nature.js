// La nature d'un volume (S169) : ce que l'on en fait décide de l'ordre de sa fiche. Un disque s'écoute, un jeu de rôle se joue, un tome a
// une place dans sa série. Aucun bloc n'est propre à une nature sans raison d'usage, et aucun ne disparaît : seul l'ordre change, avec les
// mots de la notice. Fonctions pures.

import { rayonOfType } from './catalog.js';

/** 'texte' | 'planches' | 'jdr' | 'jeu' | 'disque' | 'film'. */
export function natureOf({ type }) {
  if (['bd', 'manga', 'comics', 'magazine'].includes(type)) return 'planches'; // S170 : un numéro, d'abord sa place parmi les autres
  if (type === 'jdr') return 'jdr';
  if (['jeu', 'jeuvideo'].includes(type)) return 'jeu';
  const rayon = rayonOfType(type);
  return rayon === 'musique' ? 'disque' : rayon === 'films' ? 'film' : 'texte';
}

/**
 * Ordre des blocs. suite : ce qui l'accompagne (série, gamme) ; editions : la même œuvre autrement ; liens : ce qui le relie ;
 * derive : Dériver ; ailleurs : hors de chez vous. avant : ce qui passe devant les notes, quand les blocs se suivent (téléphone).
 */
const ORDERS = {
  texte: { verso: ['suite', 'editions', 'liens', 'derive', 'ailleurs'], avant: [] },
  planches: { verso: ['suite', 'liens', 'editions', 'derive', 'ailleurs'], avant: ['suite'] }, // un tome, d'abord sa place dans la série
  jdr: { verso: ['suite', 'liens', 'editions', 'derive', 'ailleurs'], avant: ['suite'] }, // la gamme : avec quoi on le joue
  jeu: { verso: ['suite', 'liens', 'derive', 'editions', 'ailleurs'], avant: [] },
  disque: { verso: ['editions', 'liens', 'suite', 'derive', 'ailleurs'], avant: ['editions'] }, // le même album en CD et en vinyle, puis l'artiste
  film: { verso: ['liens', 'suite', 'editions', 'derive', 'ailleurs'], avant: [] }, // d'abord qui l'a réalisé
};
export const orderFor = (item) => ORDERS[natureOf(item)];

/** Rubriques de la notice : l'œuvre, puis l'objet que l'on tient. */
const NOTICE = {
  texte: ['L\'œuvre', 'Cette édition'], planches: ['L\'œuvre', 'Cette édition'], jdr: ['Le jeu', 'Cet ouvrage'],
  jeu: ['Le jeu', 'Cette boîte'], disque: ['L\'album', 'Ce pressage'], film: ['L\'œuvre', 'Cette édition'],
};
const TITLES = { magazine: 'Le magazine', single: 'Le disque', compilation: 'La compilation', bo: 'La bande originale' };
export const noticeTitles = (item) => {
  const [work, object] = NOTICE[natureOf(item)];
  return [TITLES[item.type] ?? work, { jeuvideo: 'Cette édition', magazine: 'Ce numéro' }[item.type] ?? object];
};

/** Lignes de la notice qui passent devant, après la catégorie ; les autres gardent leur ordre. */
const LEADS = {
  jdr: ['Gamme', 'Système de jeu', 'Univers', 'Type d\'ouvrage', 'Édition'],
  jeu: ['Joueureuses', 'Durée', 'Âge', 'Mécanismes'],
  planches: ['Série', 'Tome', 'Magazine', 'Numéro', 'Parution'],
  disque: ['Artiste(s)', 'Genre', 'Styles', 'Label', 'Pressage'],
  film: ['Réalisation', 'Genre'],
};
export function sortRows(item, rows) {
  const leads = LEADS[natureOf(item)] ?? [];
  const rank = (label) => (label === 'Catégorie' ? -1 : leads.includes(label) ? leads.indexOf(label) : leads.length);
  return Object.fromEntries(Object.entries(rows).map((row, index) => ({ row, index })).sort((a, b) => rank(a.row[0]) - rank(b.row[0]) || a.index - b.index).map(({ row }) => row));
}

/** « Autres éditions », « Autres pressages » : le mot de l'objet. */
export const editionsTitle = (item) => (natureOf(item) === 'disque' ? 'Autres pressages' : 'Autres éditions');
