// Une fiche abîmée ne doit pas empêcher de voir les autres (S193). Fonctions pures.
//
// validateItem (js/schema.js) dit ce qu'on a le droit d'enregistrer ; ici, on n'écarte que ce qui ferait échouer un écran entier : une fiche sans
// titre, un texte ou une liste d'une autre nature. Une date mal écrite ou une catégorie inconnue se voit et se corrige dans la fiche.

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const TEXTS = { sousTitre: 'sous-titre', titreOriginal: 'titre original', serie: 'série', tome: 'tome', gamme: 'gamme', editeur: 'éditeur', collection: 'collection', langue: 'langue', genre: 'genre', edition: 'édition' };
const LISTS = { auteurs: 'auteurices', styles: 'styles', mecanismes: 'mécanismes' };
const isTextList = (value) => Array.isArray(value) && value.every((entry) => typeof entry === 'string');
const isObjectList = (value) => Array.isArray(value) && value.every(isObject);

/** Pourquoi cette fiche ne peut pas s'afficher (« sans titre », « série illisible »), ou null si elle le peut. */
export function flawOf(item) {
  if (!isObject(item?.meta) || typeof item.meta.titre !== 'string') return 'sans titre';
  const { meta } = item;
  const text = Object.keys(TEXTS).find((field) => meta[field] != null && typeof meta[field] !== 'string');
  if (text) return `${TEXTS[text]} illisible`;
  const list = Object.keys(LISTS).find((field) => meta[field] != null && !isTextList(meta[field]));
  if (list) return `${LISTS[list]} illisibles`;
  if (typeof item.type !== 'string') return 'sans catégorie';
  if (!Array.isArray(item.supports)) return 'support illisible';
  if (meta.contributions != null && !isObjectList(meta.contributions)) return 'rôles illisibles';
  if (item.univers != null && typeof item.univers.valeur !== 'string') return 'univers illisible';
  if (item.etiquettes != null && !isTextList(item.etiquettes)) return 'étiquettes illisibles';
  if (item.sources != null && !isObjectList(item.sources)) return 'sources illisibles';
  if (['prets', 'emprunts'].some((field) => item[field] != null && !isObjectList(item[field]))) return 'prêts illisibles';
  if (item.suivi?.notes != null && !isObjectList(item.suivi.notes)) return 'notes de lecture illisibles';
  return null;
}
