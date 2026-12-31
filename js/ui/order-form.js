// Champs d'une commande (S57), communs au Scanner et à la fiche : campagne, montant, dates, lien.

import { monthText, readOrder } from '../orders.js';
import { el } from './dom.js';

/**
 * prefix : identifiants des champs ; commande : valeurs de départ (sans jour connu, le champ reste vide), absente pour une
 * nouvelle commande, alors proposée à aujourd'hui (S86) ; onName() : le nom de la campagne change (S179) ; campaigns : commandes en cours, dont le nom choisi reprend
 * les informations. Retourne { node, read(), set(valeurs), name() } ; read() rend les valeurs saisies et lève une erreur lisible.
 */
export function orderFields(prefix, known, { campaigns = [], today, onName = () => {} }) {
  const commande = known ?? { commandeLe: today };
  const input = (name, props) => el('input', { id: `${prefix}-${name}`, autocomplete: 'off', ...props });
  const inputs = {
    campagne: input('campagne', { value: commande.campagne ?? '', placeholder: 'facultatif', list: `${prefix}-campagnes` }),
    // Firefox n'a pas de calendrier des mois : le champ y est un texte, « 03/2027 » ou « mars 2027 » (parseMonth).
    livraison: input('livraison', { type: 'month', value: commande.livraison ?? '', placeholder: 'mars 2027' }),
    montant: input('montant', { inputMode: 'decimal', value: commande.montant?.toLocaleString('fr', { useGrouping: false }) ?? '', placeholder: 'facultatif' }),
    commandeLe: input('commande-le', { type: 'date', value: commande.commandeLe ?? '', max: today }),
    lien: input('lien', { type: 'url', inputMode: 'url', value: commande.lien ?? '', placeholder: 'https://…' }),
  };
  // Une campagne déjà connue : ses informations sont les mêmes pour tous ses objets.
  inputs.campagne.addEventListener('change', () => {
    const known = campaigns.find(({ campagne }) => campagne === inputs.campagne.value.trim());
    if (!known) return;
    inputs.livraison.value = known.livraison ?? '';
    inputs.montant.value = known.montant?.toLocaleString('fr', { useGrouping: false }) ?? '';
    inputs.commandeLe.value = known.commandeLe ?? '';
    inputs.lien.value = known.lien ?? '';
  });
  inputs.campagne.addEventListener('input', onName);
  const field = (name, label) => el('div', { className: 'order-field' }, el('label', { htmlFor: inputs[name].id }, label), inputs[name]);
  const node = el('div', { className: 'order-fields' },
    field('campagne', 'Souscription ou commande'),
    el('datalist', { id: `${prefix}-campagnes` }, ...campaigns.map(({ campagne, livraison }) => el('option', { value: campagne }, livraison ? monthText(livraison) : ''))),
    field('livraison', 'Livraison prévue'),
    field('montant', 'Montant total (€)'),
    field('commandeLe', 'Commandé le'),
    field('lien', 'Lien'));
  const values = () => Object.fromEntries(Object.entries(inputs).map(([name, { value }]) => [name, value]));
  return {
    node,
    name: () => inputs.campagne.value.trim(),
    set(next) {
      if (next.montant != null) inputs.montant.value = next.montant.toLocaleString('fr', { useGrouping: false });
      if (next.livraison) inputs.livraison.value = next.livraison;
    },
    read() {
      readOrder(values());
      return values();
    },
  };
}
