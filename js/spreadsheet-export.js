// Une bibliothèque dans un tableur (S195) : une ligne par volume, mêmes colonnes que l'import (js/spreadsheet.js), qui sait donc la relire.
// Fonctions pures. Ce que le tableau ne porte pas (photos, prêts rendus, parties, provenance) reste dans la sauvegarde.

import { POSSESSION_LABELS, READING_LABELS, SUPPORT_LABELS, TYPE_LABELS } from './schema.js';
import { ROLES } from './roles.js';
import { ROLE_FIELDS } from './spreadsheet.js';
import { ownNotes, resumeOf } from './summary.js';
import { sortItems } from './order.js';
import { capitalize } from './words.js';

const SEPARATOR = ';'; // celui des tableurs en français, où la virgule est décimale
const decimal = (number) => (number == null ? '' : String(number).replace('.', ','));
const named = (item, role) => (item.meta.contributions ?? []).filter((entry) => entry.role === role).map(({ nom }) => nom).join(', ');
const lentTo = (item) => (item.prets ?? []).filter(({ rendu }) => !rendu).map(({ a, depuis }) => `${a} (${depuis})`).join(', ');

/** [en-tête, valeur]. Chaque en-tête est reconnu par l'import, sauf les deux derniers, donnés pour être lus. */
const COLUMNS = [
  ['Titre', ({ meta }) => meta.titre],
  ['Sous-titre', ({ meta }) => meta.sousTitre],
  ['Auteurices', ({ meta }) => (meta.auteurs ?? []).join(', ')],
  ...ROLE_FIELDS.map((role) => [capitalize(ROLES[role].mot), (item) => named(item, role)]),
  ['Autres rôles', ({ meta }) => (meta.contributions ?? []).filter(({ role }) => ROLES[role] && role !== 'auteur' && !ROLE_FIELDS.includes(role)).map(({ nom, role }) => `${nom} (${ROLES[role].mot})`).join(' ; ')],
  ['ISBN ou EAN', ({ ids }) => ids?.isbn ?? ids?.ean],
  ['Type', ({ type }) => TYPE_LABELS[type]],
  ['Support', ({ supports }) => (supports ?? []).map((support) => SUPPORT_LABELS[support]).filter(Boolean).join(', ')],
  ['Genre', ({ meta }) => meta.genre],
  ['Éditeur', ({ meta }) => meta.editeur],
  ['Collection', ({ meta }) => meta.collection],
  ['Édition', ({ meta }) => meta.edition],
  ['Année', ({ meta }) => meta.annee],
  ['Série', ({ meta }) => meta.serie],
  ['Tome', ({ meta }) => meta.tome],
  ['Gamme', ({ meta }) => meta.gamme],
  ['Univers', ({ univers }) => univers?.valeur],
  ['Pages', ({ meta }) => meta.pages],
  ['Langue', ({ meta }) => meta.langue],
  ['Possession', ({ possession }) => POSSESSION_LABELS[possession]],
  ['Statut de lecture', ({ lecture }) => READING_LABELS[lecture?.statut]],
  ['Commencé le', ({ lecture }) => lecture?.debut],
  ['Lu le', ({ lecture }) => lecture?.fin],
  ['Note', ({ avis }) => avis?.note],
  ['Avis', ({ avis }) => avis?.texte],
  ['Emplacement', ({ manuel }) => manuel?.emplacement],
  ['Étiquettes', ({ etiquettes }) => (etiquettes ?? []).join(', ')],
  ['Prix payé', ({ manuel }) => decimal(manuel?.prixPaye)],
  ['Date d\'achat', ({ manuel }) => manuel?.dateAchat],
  ['Arrivé le', ({ manuel }) => manuel?.arrivee],
  ['Notes', (item) => ownNotes(item)],
  ['Résumé', (item) => resumeOf(item)],
  ['Prêté à', lentTo],
  ['Fiche créée le', ({ dates }) => dates?.ajout?.slice(0, 10)],
];

/** Une cellule qui commence comme une formule en deviendrait une dans le tableur : une apostrophe la garde en texte (l'import la retire). */
function cell(value) {
  const text = String(value ?? '').replace(/\r\n?/g, '\n');
  const safe = /^[=+\-@\t]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) || safe !== safe.trim() ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Le fichier entier, dans l'ordre des étagères. Le premier caractère dit l'encodage aux tableurs, sans quoi les accents s'abîment. */
export function itemsToCsv(items) {
  const rows = [COLUMNS.map(([header]) => header), ...sortItems(items).map((item) => COLUMNS.map(([, valueOf]) => valueOf(item)))];
  return `\ufeff${rows.map((row) => row.map(cell).join(SEPARATOR)).join('\r\n')}\r\n`;
}
