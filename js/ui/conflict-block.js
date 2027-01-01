// Deux versions d'un même champ (S129) : la fiche a été modifiée sur deux appareils qui ne se voyaient pas. Rien n'est perdu : la plus
// récente est affichée, l'autre attend ici. Dans la fiche et dans l'Entretien.

import { CATEGORY_LABELS } from '../catalog.js';
import { deviceName } from '../device.js';
import { conflictsOf } from '../revision.js';
import { POSSESSION_LABELS, SUPPORT_LABELS } from '../schema.js';
import { keepVersion, saveItem } from '../store.js';
import { PAGE_FIELDS } from '../item-edit.js';
import { capitalize } from '../words.js';
import { el } from './dom.js';
import { offerUndo } from './undo.js';
import { formatDay } from './view-helpers.js';

const NAMES = { type: 'Catégorie', possession: 'Possession', univers: 'Univers', estimation: 'Estimation', serie: 'Série', tome: 'Tome', collection: 'Collection de l\'éditeur', couvertureUrl: 'Couverture', etat: 'État', notes: 'Notes', emplacement: 'Emplacement', prixPaye: 'Prix payé', dateAchat: 'Date d\'achat', arrivee: 'Arrivée', lien: 'Lien du PDF', forme: 'Forme', contributions: 'Autres contributions', oeuvre: 'Autres éditions' };
export const nameOf = (unit) => { if (unit.startsWith('textes.')) return 'Texte gardé'; const field = unit.split('.').at(-1); return NAMES[field] ?? PAGE_FIELDS[field] ?? 'Autre champ'; };

/** Ce que dit une version, en clair. */
function say(unit, valeurs) {
  const value = valeurs[unit];
  if (unit === 'type') return [CATEGORY_LABELS[value] ?? value, ...(valeurs.supports ?? []).map((support) => SUPPORT_LABELS[support] ?? support)].join(', ');
  if (unit === 'possession') return [POSSESSION_LABELS[value] ?? value, valeurs.emprunt?.lieu, valeurs.commande?.campagne].filter(Boolean).join(', ');
  if (value === undefined || value === null || value === '') return '(vide)';
  if (unit === 'oeuvre') return 'reliée à une autre édition';
  if (unit === 'meta.contributions') return value.map(({ nom }) => nom).join(', ');
  if (unit.startsWith('textes.')) return value.texte.length > 160 ? `${value.texte.slice(0, 160)}…` : value.texte;
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') return value.valeur ?? (value.montant != null ? `${value.montant.toLocaleString('fr')} ${value.devise ?? '€'}` : value.date ? `du ${formatDay(value.date)}` : 'une autre valeur');
  return String(value);
}

/** Les choix à faire, ou '' s'il n'y en a pas. rerender(fiche) : après un choix. */
export function conflictBlock(item, rerender) {
  const conflicts = conflictsOf(item);
  if (!conflicts.length) return '';
  return el('section', { className: 'versions', 'aria-label': 'Deux versions' },
    el('p', {}, 'Cette fiche a été modifiée sur deux appareils à la fois. Laquelle garder\u00a0?'),
    ...conflicts.map(({ unit, versions }) => el('div', { className: 'versions-field', role: 'group', 'aria-label': nameOf(unit) },
      el('h3', {}, nameOf(unit)),
      el('div', { className: 'versions-pair' }, ...versions.map(({ valeurs, le, par }, rank) => el('button', { type: 'button', className: 'version', onclick: () => {
        const next = keepVersion(item, unit, rank);
        offerUndo(`${nameOf(unit)} : version gardée.`, () => saveItem(item));
        rerender(next);
      } }, el('span', { className: 'version-value' }, say(unit, valeurs)), el('span', { className: 'note' }, capitalize(`${deviceName(par)}, le ${formatDay(le.slice(0, 10))}${rank ? '' : ', affichée'}`))))))));
}
