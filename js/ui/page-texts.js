// Les textes d'un volume dans sa fiche (S172), et les photos qui attendent d'être relues, au Scanner.

import { photosFor, dropPhotos, onPhotos, MAGAZINE } from '../page-photos.js';
import { getItem, getLibrary, getUser, saveItem } from '../store.js';
import { ORIGIN_LABELS, textsOf, withoutText } from '../texts.js';
import { countOf } from '../words.js';
import { siteOf } from '../wish.js';
import { titleWithTome } from '../issues.js';
import { el } from './dom.js';
import { openTextDesk, waitingPhotos } from './text-desk.js';
import { offerUndo } from './undo.js';
import { formatDay } from './view-helpers.js';

/** Ouvre la table pour une fiche ; onChange(fiche) après chaque texte gardé, corrigé ou annulé. */
export const addTextTo = (item, options = {}) => openTextDesk({ volume: item.id, nom: titleWithTome(item.meta, item.type), ...options });

/** { list, add } : les textes gardés (ou ''), et le bouton qui en ajoute un (ou ''). rerender(fiche). */
export function textsOfRecord(item, { editable, rerender, fold }) {
  const texts = textsOf(item);
  const open = (options) => addTextTo(item, { onChange: rerender, ...options });
  const label = () => (texts.length ? 'Ajouter un autre texte' : item.type === 'magazine' ? 'Ajouter le sommaire' : 'Ajouter du texte');
  const button = editable ? el('button', { type: 'button', className: 'add-text', onclick: () => open() }, label()) : '';
  if (editable) waitingPhotos({ volume: item.id }).then((photos) => { if (photos.length) button.textContent = `Relire ${countOf(photos.length, 'photo')}`; }).catch(() => {});
  const add = editable ? el('div', { className: 'record-page' }, button, texts.length ? '' : el('p', { className: 'note' }, 'Un sommaire collé ou une page photographiée, pour retrouver ce volume par son contenu.')) : '';
  const list = texts.length ? el('div', { className: 'kept-texts' }, ...texts.map((entry) => {
    const first = entry.texte.slice(0, 160).split('\n').filter(Boolean).join(' · ');
    return fold(`texte-${item.id}-${entry.id}`, [el('span', { className: 'kept-first' }, first), el('span', { className: 'note' }, `${ORIGIN_LABELS[entry.origine]} le ${formatDay(entry.date)}`)],
      el('p', { className: 'kept-text' }, entry.texte),
      entry.url ? el('p', { className: 'note' }, 'Copié de ', el('a', { href: entry.url, target: '_blank', rel: 'noopener noreferrer' }, siteOf(entry.url))) : '',
      editable ? el('div', { className: 'card-exits' },
        el('button', { type: 'button', className: 'link', onclick: () => open({ texte: entry }) }, 'Corriger'),
        el('button', { type: 'button', className: 'link', onclick: () => {
          const before = getItem(item.id) ?? item;
          const next = withoutText(before, entry.id);
          saveItem(next);
          offerUndo('Texte effacé.', () => { saveItem(before); rerender(before); });
          rerender(next);
        } }, 'Effacer')) : '');
  })) : '';
  return { list, add };
}

/**
 * Au Scanner : ce qui reste à relire, sur cet appareil. entryName(code) : le nom d'un objet de la file, ou null s'il n'y est plus ;
 * openEntry(code) : l'ouvre dans la carte ; isOpen(code) : il y est déjà. Retourne { node, refresh, stop }.
 */
export function waitingPanel({ entryName, openEntry, isOpen = () => false }) {
  const node = el('section', { className: 'photos-waiting', hidden: true, 'aria-label': 'Photos à relire' });
  let token = 0;
  async function refresh() {
    const mine = token += 1;
    const kept = await photosFor({ compte: getUser()?.uid }).catch(() => []);
    // S178 : la photo d'un objet de la file se retrouve par la file ; un texte joint au formulaire ouvert se voit dans le formulaire
    const all = kept.filter(({ entree, objet, joint }) => !(objet && entryName(entree)) && !(joint && isOpen(entree)));
    if (mine !== token) return;
    const here = all.filter(({ bibliotheque }) => bibliotheque === getLibrary()?.id);
    const groups = Map.groupBy ? Map.groupBy(here, keyOf) : here.reduce((map, photo) => map.set(keyOf(photo), [...(map.get(keyOf(photo)) ?? []), photo]), new Map());
    node.hidden = !all.length;
    if (!all.length) { node.replaceChildren(); return; }
    node.replaceChildren(
      el('h2', {}, `${countOf(all.length, 'photo')} à relire`),
      el('p', { className: 'note' }, 'Elles ne sont que sur cet appareil : effacer les données du navigateur les effacerait aussi.'),
      el('ul', {}, ...[...groups.values()].map((photos) => {
        const [{ volume, entree, nom }] = photos;
        const item = volume && getItem(volume);
        const name = item ? titleWithTome(item.meta, item.type) : entree && entree !== MAGAZINE ? entryName(entree) : null;
        const run = item ? () => addTextTo(item) : name || entree === MAGAZINE ? () => openEntry(entree) : null;
        return el('li', {}, el('span', {}, name ?? nom, run ? '' : el('span', { className: 'note' }, volume ? ' (volume supprimé)' : ' (retiré de la file)')),
          run ? el('button', { type: 'button', 'aria-label': `Relire ${countOf(photos.length, 'photo')} : ${name ?? nom}`, onclick: run }, photos.length > 1 ? `Relire (${photos.length})` : 'Relire') : '',
          el('button', { type: 'button', className: 'link', 'aria-label': `Effacer ${countOf(photos.length, 'photo')} : ${name ?? nom}`, onclick: () => dropPhotos(photos.map(({ id }) => id)) }, 'Effacer'));
      })),
      all.length > here.length ? el('p', { className: 'note' }, `${countOf(all.length - here.length, 'autre photo', 'autres photos')} dans une autre de vos bibliothèques.`) : '');
  }
  const stop = onPhotos(refresh);
  refresh();
  return { node, refresh, stop };
}
const keyOf = ({ volume, entree }) => (volume ? `v ${volume}` : `e ${entree}`);
