// Le contenu d'un lot (S179) : la contrepartie choisie, ou le texte collé, et la liste des volumes qui en sortira, à relire avant de rien créer.

import { alreadyIn, lotVolumes, nameInCampaign } from '../lots.js';
import { el } from './dom.js';

const euros = (amount) => `${amount.toLocaleString('fr', { maximumFractionDigits: 2 })} €`;

/**
 * prefix : identifiants ; lots : contreparties lues ([{ nom, montant, livraison, texte }]) ; campagne() : nom de la souscription ; commun : série ou gamme de
 * départ ; members : volumes déjà notés dans la souscription ; onLot(lot) : contrepartie choisie ; onChange(nombre) : volumes cochés.
 * → { node, read(): volumes cochés (un par exemplaire), commun(), setLots(lots) }.
 */
export function lotEditor(prefix, { lots = [], campagne = () => '', commun = '', members = [], onLot = () => {}, onChange = () => {} } = {}) {
  let volumes = [];
  const shared = el('input', { id: `${prefix}-commun`, autocomplete: 'off', value: commun || nameInCampaign(campagne()) });
  let named = Boolean(commun);
  const area = el('textarea', { id: `${prefix}-contenu`, rows: 5, placeholder: 'Livre de base\nÉcran\nTomes 1 à 4' });
  const list = el('ul', { className: 'lot-volumes' });
  const count = el('p', { className: 'note', role: 'status' });
  const checked = () => volumes.filter(({ coche, titre }) => coche && titre.trim());
  const told = () => {
    const total = checked().reduce((sum, { exemplaires }) => sum + exemplaires, 0);
    count.textContent = volumes.length ? `${total} ${total > 1 ? 'fiches seront créées' : 'fiche sera créée'}. Décochez ce qui n'est pas un volume ; un titre se corrige ici.` : '';
    onChange(total);
  };
  const row = (volume, index) => {
    const box = el('input', { type: 'checkbox', id: `${prefix}-volume-${index}`, checked: volume.coche });
    box.setAttribute('aria-label', `Créer la fiche : ${volume.titre}`);
    box.addEventListener('change', () => { volume.coche = box.checked; told(); });
    const title = el('input', { autocomplete: 'off', value: volume.titre });
    title.setAttribute('aria-label', `Titre du volume ${index + 1}`);
    title.addEventListener('input', () => { volume.titre = title.value; told(); });
    const notes = [volume.tome && (volume.serie === volume.titre ? `tome ${volume.tome}` : `${volume.serie}, tome ${volume.tome}`), volume.exemplaires > 1 && `${volume.exemplaires} exemplaires`, volume.deja && 'déjà noté'].filter(Boolean).join(' · ');
    return el('li', {}, box, el('div', {}, title, notes ? el('span', { className: 'note' }, notes) : ''));
  };
  const show = () => {
    volumes = lotVolumes(area.value, { campagne: campagne(), commun: shared.value });
    for (const volume of volumes) if (alreadyIn(members, volume)) Object.assign(volume, { deja: true, coche: false });
    list.replaceChildren(...volumes.map(row));
    told();
  };
  area.addEventListener('input', show);
  shared.addEventListener('input', () => { named = true; show(); });

  const choices = el('div', { className: 'lot-choices' });
  const setLots = (next) => {
    choices.hidden = !next.length;
    choices.replaceChildren(...(next.length ? [el('fieldset', {}, el('legend', {}, 'Quelle contrepartie avez-vous choisie ?'), ...next.map((lot, index) => {
      const radio = el('input', { type: 'radio', name: `${prefix}-lot`, id: `${prefix}-lot-${index}` });
      radio.addEventListener('change', () => {
        area.value = lot.texte;
        onLot(lot);
        show();
      });
      return el('div', { className: 'radio' }, radio, el('label', { htmlFor: radio.id }, [lot.nom, lot.montant != null && euros(lot.montant)].filter(Boolean).join(', ')));
    }))] : []));
  };
  setLots(lots);

  const node = el('div', { className: 'lot-form' }, choices,
    el('div', { className: 'order-field' }, el('label', { htmlFor: area.id }, 'Ce que contient le lot, un objet par ligne'), area),
    el('div', { className: 'order-field' }, el('label', { htmlFor: shared.id }, 'Série ou gamme de ces volumes'), shared),
    list, count);
  return {
    node, setLots, commun: () => shared.value,
    read: () => checked().flatMap(({ exemplaires, ...volume }) => Array.from({ length: exemplaires }, () => ({ ...volume, plusieurs: exemplaires > 1 }))),
    /** Le nom de la souscription a changé : la gamme le suit, tant que vous ne l'avez pas écrite. */
    follow: () => { if (!named) shared.value = nameInCampaign(campagne()); if (area.value.trim()) show(); },
  };
}
