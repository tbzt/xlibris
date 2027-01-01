// Réglages (S61) : qui lit dans chaque bibliothèque, et à qui sont les lectures déjà notées.

import { titleWithTome } from '../issues.js';
import { ME, readerName, readingsOf } from '../readers.js';
import {
  addReader, getLibraries, getLibraryReader, getReaders, getReadings, moveReadings, removeReader, renameReader, setLibraryReader,
} from '../store.js';
import { countOf, ofName } from '../words.js';
import { el } from './dom.js';
import { offerUndo } from './undo.js';
import { formatDay } from './view-helpers.js';

const NEW = 'nouvelle';
const open = new Set(); // listes dépliées, gardées d'un dessin à l'autre
const kept = new Set(); // lectures décochées : elles restent à leur auteur actuel

/** Ce qui, dans le store, se voit ici : la section n'est redessinée que si cela change. */
export const readersKey = () => [getReaders(), getReadings().map(({ key, volume }) => [key, volume?.titre])];

const attempt = (status, action) => {
  status.textContent = '';
  try {
    status.textContent = action() ?? '';
  } catch (error) {
    status.textContent = error.message;
  }
};

const STATUS = { pile: 'à lire', en_cours: 'en cours', lu: 'lu', abandonne: 'abandonné' };
function describe({ volume, lecture }) {
  const title = titleWithTome({ ...volume, titre: volume?.titre || 'Volume sans titre' }, volume?.type);
  const state = STATUS[lecture?.statut];
  return `${title}${state ? ` (${state}${lecture.fin ? ` le ${formatDay(lecture.fin)}` : ''})` : ''}`;
}

/** Lectures de cette bibliothèque au nom de quelqu'un d'autre que son lecteur : à lui attribuer d'un geste, annulable. */
function transferList(library, from, to, status) {
  const records = readingsOf(getReadings(), from).filter(({ bibliotheque }) => bibliotheque === library.id)
    .sort((a, b) => (a.volume?.titre ?? '').localeCompare(b.volume?.titre ?? '', 'fr', { numeric: true }));
  if (!records.length) return '';
  const id = `${library.id}|${from}`;
  const toMe = to.id === ME;
  const picked = () => records.filter(({ key }) => !kept.has(key));
  const submit = el('button', {
    type: 'button',
    onclick: () => attempt(status, () => {
      const wanted = picked();
      const moved = moveReadings(wanted.map(({ key }) => key), to.id);
      if (moved.length) offerUndo(`${countOf(moved.length, 'lecture attribuée', 'lectures attribuées')} à ${toMe ? 'vous' : to.nom}.`, () => moveReadings(moved, from));
      const left = wanted.length - moved.length;
      return left ? `${countOf(left, 'lecture laissée', 'lectures laissées')} : ${toMe ? 'vous avez' : `${to.nom} a`} déjà une lecture de ${left > 1 ? 'ces volumes' : 'ce volume'}.` : '';
    }),
  });
  const refresh = () => {
    const count = picked().length;
    submit.disabled = !count;
    submit.textContent = count ? `Attribuer ${countOf(count, 'lecture')} à ${toMe ? 'moi' : to.nom}` : 'Aucune lecture cochée';
  };
  refresh();
  const owner = from === ME ? 'à votre nom' : `au nom ${ofName(readerName(getReaders(), from))}`;
  return el('details', { open: open.has(id), ontoggle: (event) => (event.target.open ? open.add(id) : open.delete(id)) },
    el('summary', {}, `${countOf(records.length, 'lecture notée', 'lectures notées')} ici ${owner}`),
    el('p', { className: 'note' }, `Décochez celles qui ${from === ME ? 'sont vraiment les vôtres' : 'ne changent pas de main'} ; les autres passent à ${toMe ? 'vous' : to.nom}, avec dates, note et avis.`),
    el('ul', { className: 'local-list' }, ...records.map((record, index) => {
      const box = el('input', {
        type: 'checkbox', id: `move-${library.id}-${from || 'moi'}-${index}`, checked: !kept.has(record.key),
        onchange: () => { kept[box.checked ? 'delete' : 'add'](record.key); refresh(); },
      });
      return el('li', {}, box, el('label', { htmlFor: box.id }, describe(record)));
    })),
    el('div', { className: 'actions' }, submit));
}

/** Lecteur d'une bibliothèque : moi, une personne sans compte, ou une nouvelle. */
export function readerPanel(library, status) {
  const readers = getReaders();
  const current = getLibraryReader(library.id);
  const id = `reader-of-${library.id}`;
  const select = el('select', { id },
    el('option', { value: ME, selected: !current.id }, 'Moi'),
    ...readers.personnes.map((person) => el('option', { value: person.id, selected: person.id === current.id }, person.nom)),
    el('option', { value: NEW }, 'Une autre personne…'));
  const name = el('input', { id: `${id}-nom`, autocomplete: 'off', maxLength: 40, placeholder: 'Prénom' });
  const form = el('form', { className: 'field-row', hidden: true },
    el('label', { className: 'visually-hidden', htmlFor: name.id }, 'Prénom'), name, el('button', {}, 'Ajouter'));
  const choose = (reader) => {
    if (reader !== ME) open.add(`${library.id}|${ME}`); // ses lectures déjà notées au nom du compte se voient aussitôt
    setLibraryReader(library.id, reader);
    const nom = readerName(getReaders(), reader);
    return `Dans « ${library.nom} », statuts, notes et écoutes sont maintenant ${reader ? `ceux ${ofName(nom)}` : 'les vôtres'}.`;
  };
  select.addEventListener('change', () => {
    form.hidden = select.value !== NEW;
    if (select.value === NEW) name.focus();
    else attempt(status, () => choose(select.value));
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    attempt(status, () => choose(addReader(name.value)));
  });
  // S65 : le seul endroit où cela se règle, replié en une ligne ; ailleurs, le prénom est seulement rappelé.
  const key = `lecteur|${library.id}`;
  return el('details', { className: 'reader-panel', open: open.has(key), ontoggle: (event) => { if (event.target === event.currentTarget) (event.currentTarget.open ? open.add(key) : open.delete(key)); } },
    el('summary', {}, current.id ? `Qui lit ici : ${current.nom}` : 'Qui lit ici : moi'),
    el('div', { className: 'field-row' }, el('label', { htmlFor: id }, 'Les lectures notées ici sont celles de'), select),
    form,
    ...[ME, ...readers.personnes.map((person) => person.id)].filter((reader) => reader !== current.id).map((reader) => transferList(library, reader, current, status)));
}

/** Personnes sans compte : renommer, retirer. */
export function peopleList(status) {
  const { personnes, parBibliotheque } = getReaders();
  if (!personnes.length) return '';
  const names = new Map(getLibraries().map((library) => [library.id, library.nom]));
  return el('div', { className: 'reader-panel' },
    el('h3', {}, 'Personnes sans compte'),
    el('p', { className: 'note' }, 'Leurs lectures ont leur propre Colophon. Elles sont gardées dans votre compte : les autres membres de la famille les voient si vous partagez vos lectures (Menu → Famille), mais ne peuvent pas les modifier.'),
    el('ul', { className: 'record-list' }, ...personnes.map(({ id, nom }) => {
      const input = el('input', { id: `person-${id}`, value: nom, maxLength: 40, 'aria-label': `Prénom ${ofName(nom)}` });
      const where = Object.entries(parBibliotheque).filter(([, reader]) => reader === id).map(([library]) => names.get(library)).filter(Boolean);
      const form = el('form', { className: 'field-row' }, input, el('button', {}, 'Renommer'),
        el('button', { type: 'button', onclick: () => attempt(status, () => { removeReader(id); return `${nom} : retiré de la liste.`; }) }, 'Retirer'));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        attempt(status, () => { renameReader(id, input.value); return 'Prénom modifié.'; });
      });
      const count = readingsOf(getReadings(), id).length;
      return el('li', {}, form, el('span', { className: 'note' }, [countOf(count, 'lecture notée', 'lectures notées', { none: 'aucune lecture notée' }), where.length && where.map((library) => `« ${library} »`).join(', ')].filter(Boolean).join(' ; ')));
    })));
}
