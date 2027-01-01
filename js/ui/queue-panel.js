// Scanner → file unique (S52, à la place du mode Rafale de S19) : tout objet scanné, photographié ou noté y entre et n'en
// sort qu'ajouté ou retiré. Triée en clair : sûrs (ajout groupé), à confirmer, à identifier, en attente du réseau.
// La file est dans le compte (users/{uid}/rafale) : retrouvée hors ligne et sur les autres appareils.

import { issueTitle, titleWithTome } from '../issues.js';
import { knownPeriodicals } from '../periodicals.js';
import { parsePress, readIssue, titlesForPress } from '../press-code.js';
import { arrivedOn, entryArrival } from '../arrival.js';
import { localDay } from '../day.js';
import { entryToItem, newEntry, newObject, newPress, pressKey, resolveEntry, toResolve } from '../burst.js';
import { ADD_CHOICES, CATEGORY_LABELS, kindLabel } from '../catalog.js';
import { isPeriodical } from '../isbn.js';
import { findByCode } from '../search.js';
import { currentKeys, sourcePhrase, sourcesForCode } from '../sources/index.js';
import {
  addItems, canEditLibrary, deleteBurstEntries, getBurst, getItems, getLibrary, getPeriodicals, getSettings, getUpkeep, getUser, putBurstEntry,
} from '../store.js';
import { triage } from '../triage.js';
import { inFamily } from '../deduce.js';
import { supposedType } from '../filing.js';
import { placeText } from '../finds.js';
import { disagreements } from '../evidence.js';
import { forgetPhotos } from '../page-photos.js';
import { isArriving } from './arrival-choice.js';
import { el, icon } from './dom.js';
import { disagreementText } from './trust-view.js';
import { queueCollectionPick } from './collection.js';
import { volumeHref } from '../volume-link.js';
import { offerUndo, offerUndoAdd } from './undo.js';
import { cutShelving, shelveAdded } from './shelve-scene.js';
import { formatDay, plural } from './view-helpers.js';

const PAUSE_MS = 1100; // MusicBrainz : une requête par seconde au plus

const now = () => new Date().toISOString();
const today = () => localDay();

const entryOf = (code) => getBurst().find((entry) => entry.code === code) ?? null;
/**
 * S171 : magazines de la file avec le titre et le numéro que leur code désigne aujourd'hui. Relus à chaque fois : nommer un magazine nomme aussi
 * ceux du même titre qui attendent.
 */
export function withPressTitles(entries) {
  if (!entries.some(({ kind }) => kind === 'periodique')) return entries;
  const known = knownPeriodicals(getItems(), getPeriodicals());
  return entries.map((entry) => {
    const press = entry.kind === 'periodique' && parsePress(entry.ean, entry.extension);
    const titles = press ? titlesForPress(known, press) : [];
    if (titles.length !== 1) return press && press.numero ? { ...entry, numero: String(press.numero) } : entry;
    const { numero } = readIssue(press, titles[0]);
    return { ...entry, titre: titles[0].nom, numero: numero == null ? null : String(numero) };
  });
}
/** Entrées de la bibliothèque affichée, la plus récente d'abord. */
export const queueEntries = () => withPressTitles(getBurst()).filter(({ bibliotheque }) => bibliotheque === (getLibrary()?.id ?? ''))
  .sort((a, b) => b.ajoute.localeCompare(a.ajoute));
export const queueEntry = entryOf;

/** Modifie une entrée encore présente ; sans effet si elle a été ajoutée ou retirée entre-temps. */
export function patchEntry(code, patch) {
  const entry = entryOf(code);
  if (entry) putBurstEntry({ ...entry, ...patch });
}

// Codes que la carte du Scanner est en train de chercher : la file ne les cherche pas une seconde fois.
const claimed = new Set();
export const claimCode = (code) => claimed.add(code);

/** Réponses des sources reçues (par la carte ou par la file) : l'entrée prend sa fiche et sa place dans le tri. */
export function settleEntry(code, groups, { failures = 0, total }) {
  claimed.delete(code);
  const entry = entryOf(code);
  if (!entry || entry.refusee) return;
  putBurstEntry(resolveEntry(entry, groups, { type: entry.defaut ?? getSettings().ajoutType, date: today(), failures, total }));
}

let processing = false; // une seule interrogation à la fois, quel que soit l'écran

/** Interroge les sources pour les entrées en attente (ou en erreur réseau), une à une. Sans réseau : rien. */
export async function processQueue(onProgress = () => {}) {
  if (processing || !navigator.onLine) return;
  processing = true;
  try {
    // La file est relue à chaque tour : un code arrivé pendant une recherche est pris au tour suivant.
    const tried = new Set();
    for (;;) {
      const entry = toResolve(getBurst()).find(({ code }) => !tried.has(code) && !claimed.has(code));
      if (!entry || !navigator.onLine) break;
      tried.add(entry.code);
      claimed.add(entry.code);
      onProgress(`Recherche de ${entry.code}…`);
      const keys = currentKeys();
      const sources = sourcesForCode(entry.kind === 'isbn' ? 'isbn' : 'ean', keys, entry.code);
      const outcomes = await Promise.allSettled(sources.map((source) => source.lookupByCode(entry.code, keys)));
      const groups = Object.fromEntries(sources.map(({ name }, index) => [name, outcomes[index].value ?? []]));
      settleEntry(entry.code, groups, { failures: outcomes.filter(({ status }) => status === 'rejected').length, total: sources.length });
      await new Promise((resolve) => { setTimeout(resolve, PAUSE_MS); });
    }
  } finally {
    processing = false;
    onProgress('');
  }
}

/**
 * Met un code dans la file. Retourne { ok, text, code } ; ok : nouvelle entrée. Un code déjà dans la bibliothèque ou déjà dans
 * la file n'est pas ajouté.
 */
export function enqueueCode(code) {
  const entry = newEntry(code, getLibrary()?.id ?? '', now());
  if (!entry) return { ok: false, text: `Code non reconnu : ${code}.`, code: null };
  // Le code d'un magazine vaut pour tous ses numéros ; il n'empêche pas d'en garder un autre (S50).
  if (!isPeriodical(entry.code) && findByCode(getItems(), entry.code).length) return { ok: false, text: `${entry.code} : déjà dans la bibliothèque.`, code: entry.code };
  if (entryOf(entry.code)) return { ok: false, text: `${entry.code} : déjà dans la file.`, code: entry.code };
  putBurstEntry({ ...entry, defaut: getSettings().ajoutType, ...(isArriving() ? { arrive: true } : {}) });
  return { ok: true, text: `${entry.code} gardé${navigator.onLine ? '' : ' (hors ligne : cherché au retour du réseau)'}.`, code: entry.code };
}

/** Garde un magazine d'après son code (S171) ; retourne { entry, known } — known : ce numéro y était déjà. */
export function keepPress(press) {
  const already = pressKey(press) && entryOf(pressKey(press));
  if (already) return { entry: already, known: true };
  const entry = { ...newPress(press, getLibrary()?.id ?? '', now(), crypto.randomUUID()), ...(isArriving() ? { arrive: true } : {}) };
  putBurstEntry(entry);
  return { entry, known: false };
}

/** Garde un objet sans code-barres (photo, titre) ; retourne l'entrée. */
export function keepObject({ photo = null, titre = '' }) {
  const entry = { ...newObject({ photo, titre }, getLibrary()?.id ?? '', now(), crypto.randomUUID()), defaut: getSettings().ajoutType, ...(isArriving() ? { arrive: true } : {}) };
  putBurstEntry(entry);
  return entry;
}

/** Retire une entrée, avec annulation. */
export function dropEntry(entry, title) {
  deleteBurstEntries([entry.code]);
  forgetPhotos({ compte: getUser()?.uid, entree: entry.code }); // S172 : la page photographiée pour cet objet est abandonnée avec lui
  offerUndo(`${title} : retiré de la file.`, () => putBurstEntry(entry));
}

export const entryTitle = ({ fiche, titre, code, kind, numero }) => (kind === 'periodique' ? issueTitle(titre ?? 'Magazine', numero) : fiche
  ? titleWithTome(fiche.meta, fiche.type)
  : titre || (kind === 'sans-code' ? 'Objet photographié' : code));

/**
 * Panneau de la file. onOpen(entry) : ouvre l'objet dans la carte du Scanner ; openCode() : code déjà ouvert, laissé hors de
 * la liste ; ownedNote(entry) : « vous l'avez déjà dans une autre édition », ou null. Retourne { render, showProgress }.
 */
export function mountQueuePanel(root, { onOpen, openCode, ownedNote }) {
  const unchecked = new Set(); // sûrs que l'utilisateur a décochés
  const progress = el('p', { className: 'note queue-progress', role: 'status' });

  /** S173 : celle du moment du scan, sauf si la notice ou la série du volume en disent une autre. */
  const supposed = (entry) => supposedType(entry.defaut ?? getSettings().ajoutType, entry.fiche ?? {}, getItems());
  const settledType = (entry) => (entry.kind === 'isbn' && !entry.choix && !entry.type ? { ...entry, defaut: supposed(entry) } : entry);

  /**
   * Catégorie supposée d'un livre (aucune source ne la dit : celle du moment du scan), à corriger sur place ; '' quand une
   * source l'a donnée : elle est alors dite dans la ligne, et se change dans la fiche ouverte.
   */
  function typeField(entry, title) {
    if (entry.kind !== 'isbn' || entry.type) return '';
    const value = entry.choix ?? supposed(entry);
    const select = el('select', { id: `queue-type-${entry.code}`, 'aria-label': `Catégorie de ${title}${entry.choix ? '' : ' (supposée)'}` },
      ...ADD_CHOICES.livre.map(([key, text]) => el('option', { value: key, selected: key === value }, !entry.choix && key === value ? `${text} ?` : text)));
    select.addEventListener('change', () => patchEntry(entry.code, { choix: select.value }));
    return select;
  }

  /** S83 (F8) : une seule catégorie pour tous les livres supposés de la file (« Livre ? » répété sur quinze lignes). */
  function allTypesField(entries) {
    const values = new Set(entries.map((entry) => entry.defaut ?? getSettings().ajoutType));
    const current = values.size === 1 ? [...values][0] : '';
    const select = el('select', { id: 'queue-type-all' },
      current ? '' : el('option', { value: '', selected: true }, 'Plusieurs'),
      ...ADD_CHOICES.livre.map(([key, text]) => el('option', { value: key, selected: key === current }, key === current ? `${text} ?` : text)));
    select.addEventListener('change', () => {
      if (!select.value) return;
      for (const entry of entries) patchEntry(entry.code, { choix: select.value });
      progress.textContent = `${CATEGORY_LABELS[select.value]} pour ${plural(entries.length, 'volume')} de la file ; chacun se change encore sur sa ligne.`;
    });
    return el('p', { className: 'queue-all-types' },
      el('label', { htmlFor: select.id }, `Catégorie supposée de ${entries.length} livres, à changer pour tous :`), ' ', select);
  }

  function row(entry, { etat, raisons, confirme }) {
    const title = entryTitle(entry);
    const meta = entry.fiche?.meta;
    const kind = entry.choix ?? entry.type;
    const facts = meta ? [kind && (entry.kind !== 'isbn' || entry.type) && (entry.kind === 'isbn' ? CATEGORY_LABELS[kind] : kindLabel(kind)), meta.gamme, meta.auteurs?.slice(0, 2).join(', '), meta.editeur, meta.annee].filter(Boolean).join(' · ')
      : entry.kind === 'sans-code' ? '' : entry.kind === 'periodique' ? `code ${entry.ean}` : entry.titre ? entry.code : '';
    const image = meta?.couvertureUrl ?? entry.photo;
    const box = etat === 'sur' ? el('input', { type: 'checkbox', id: `queue-${entry.code}`, checked: !unchecked.has(entry.code), 'aria-label': `Ajouter ${title}` }) : '';
    if (box) {
      box.addEventListener('change', () => {
        if (box.checked) unchecked.delete(entry.code);
        else unchecked.add(entry.code);
        render();
      });
    }
    const type = etat === 'sur' || etat === 'confirmer' ? typeField(entry, title) : '';
    return el('li', { className: `queue-entry queue-${etat}${type || etat === 'confirmer' || etat === 'identifier' ? '' : ' is-compact'}` },
      box,
      image ? el('img', { src: image, alt: '', className: 'queue-cover', loading: 'lazy', referrerPolicy: 'no-referrer' }) : el('span', { className: 'queue-cover', 'aria-hidden': 'true' }, etat === 'identifier' ? '?' : ''),
      el('div', { className: 'queue-text' },
        etat === 'attente' ? el('strong', {}, title)
          : el('button', { type: 'button', className: 'link queue-title', id: `queue-open-${entry.code}`, onclick: () => onOpen(entry) }, title),
        facts && el('span', { className: 'note' }, facts),
        entryArrival(entry) ? el('span', { className: 'note' }, entryArrival(entry) === today() ? 'Arrivé aujourd\'hui' : `Arrivé le ${formatDay(entryArrival(entry))}`) : '', // S141
        ...raisons.map((text) => el('span', { className: 'queue-reason' }, text)),
        !raisons.length && confirme ? el('span', { className: 'note' }, `${confirme}.`) : '',
        // S53 : un désaccord sur un détail n'empêche pas l'ajout ; il est dit ici, et reste à trancher dans la fiche.
        ...(entry.fiche ? disagreements(entry.fiche).map((conflict) => el('span', { className: 'note' }, `${disagreementText(conflict)}.`)) : [])),
      el('div', { className: 'queue-actions' },
        type,
        etat === 'confirmer' ? el('button', { type: 'button', onclick: () => onOpen(entry) }, 'Trancher') : '',
        etat === 'identifier' ? el('button', { type: 'button', onclick: () => onOpen(entry) }, 'Identifier') : '',
        etat === 'identifier' && !['sans-code', 'periodique'].includes(entry.kind) ? el('button', {
          type: 'button',
          'aria-label': `Relancer la recherche de ${title}`,
          onclick: () => { putBurstEntry({ ...entry, statut: 'attente', refusee: false }); processQueue(showProgress); },
        }, 'Relancer') : '',
        el('button', { type: 'button', className: 'queue-drop', 'aria-label': `Retirer ${title} de la file`, onclick: () => dropEntry(entry, title) }, icon('close'))));
  }

  function addSure(entries, possession) {
    const items = entries.map((entry) => arrivedOn(inFamily(entryToItem(settledType(entry), { bookType: getSettings().ajoutType, possession }), getItems(), today(), getUpkeep()), entryArrival(entry))); // S54
    const ids = addItems(items);
    deleteBurstEntries(entries.map(({ code }) => code));
    for (const { code } of entries) forgetPhotos({ compte: getUser()?.uid, entree: code });
    const done = `${plural(items.length, 'volume')} ajouté${items.length > 1 ? 's' : ''} ${possession === 'wishlist' ? 'à la wishlist' : 'à la bibliothèque'}.`;
    // Annuler : volumes retirés, objets remis dans la file (S20).
    offerUndoAdd(done, ids, () => {
      cutShelving();
      entries.forEach((entry) => putBurstEntry(entry));
    });
    // S89 « Ranger » : une seule scène pour le lot (son premier volume posé), une trouvaille au plus ; la place n'est dite
    // que pour un volume seul.
    const shelved = shelveAdded(items.map((item, i) => ({ ...item, id: ids[i] })));
    const told = shelved ? [ids.length === 1 ? placeText(shelved.place) : '', shelved.find?.texte].filter(Boolean).join(' ') : '';
    // S83 (F6) : de la file à la Collection ; plusieurs volumes s'y ouvrent sélectionnés, pour les ranger d'un coup.
    progress.replaceChildren(done, ' ', ...(told ? [told, ' '] : []), ids.length > 1
      ? el('a', { href: '#/', onclick: () => queueCollectionPick(ids, possession) }, 'Les ranger')
      : el('a', { href: volumeHref(ids[0]) }, 'Voir la fiche'));
  }

  function render() {
    const focused = root.contains(document.activeElement) ? document.activeElement.id : null;
    const editable = canEditLibrary();
    const all = queueEntries();
    const shown = all.filter(({ code }) => code !== openCode());
    const elsewhere = getBurst().length - all.length;
    const groups = { sur: [], confirmer: [], identifier: [], attente: [] };
    for (const entry of shown) {
      const verdict = triage(entry, { label: sourcePhrase, owned: ownedNote(entry) });
      groups[verdict.etat].push({ entry, verdict });
    }
    const section = (etat, title, hint, ...before) => (groups[etat].length ? el('section', { className: 'queue-section', 'aria-labelledby': `queue-head-${etat}` },
      el('div', { className: 'queue-head' }, // S48 : l'ajout groupé sur la ligne du titre, avant la liste
        el('h3', { id: `queue-head-${etat}` }, title, ' ', el('span', { className: 'fold-count' }, String(groups[etat].length))), ...before),
      hint && el('p', { className: 'note' }, hint),
      el('ul', { className: 'queue-list' }, ...groups[etat].map(({ entry, verdict }) => row(entry, verdict)))) : '');
    const chosen = groups.sur.map(({ entry }) => entry).filter(({ code }) => !unchecked.has(code));
    // S83 (F8) : livres dont aucune source ne dit la catégorie ; un choix ici vaut pour tous, sauf ceux déjà choisis un à un.
    const supposed = [...groups.sur, ...groups.confirmer].map(({ entry }) => entry).filter((entry) => entry.kind === 'isbn' && !entry.type && !entry.choix);

    root.replaceChildren(
      shown.length ? el('h2', {}, `À ajouter (${shown.length})`) : '',
      progress,
      editable && supposed.length > 1 ? allTypesField(supposed) : '',
      section('sur', 'Prêts à ranger', null, editable ? el('div', { className: 'scan-actions' },
        el('button', { type: 'button', className: 'primary', id: 'queue-add', disabled: !chosen.length, onclick: () => addSure(chosen, 'possede') },
          chosen.length > 1 ? `Ajouter les ${chosen.length} à la bibliothèque` : 'Ajouter à la bibliothèque'),
        el('button', { type: 'button', id: 'queue-wish', disabled: !chosen.length, onclick: () => addSure(chosen, 'wishlist') }, 'À la wishlist')) : ''),
      section('confirmer', 'À confirmer'),
      section('identifier', 'À identifier'),
      section('attente', 'En attente', navigator.onLine ? null : 'Cet appareil est hors ligne : la recherche reprendra au retour du réseau.'),
      elsewhere ? el('p', { className: 'note' }, `${plural(elsewhere, 'autre objet')} dans la file d'une autre bibliothèque (choisie en haut de l'écran).`) : '',
      shown.length && !editable ? el('p', { className: 'note' }, `« ${getLibrary()?.nom ?? ''} » est en consultation : choisissez une de vos bibliothèques pour ajouter.`) : '');
    // La liste se redessine à chaque réponse d'une source : le focus reste où il était.
    if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
  }

  function showProgress(text) {
    progress.textContent = text;
  }

  render();
  return { render, showProgress };
}

/** Prochain objet à trancher, après celui qui vient d'être ajouté ; null s'il n'en reste pas. */
export const nextToConfirm = (ownedNote) => queueEntries().find((entry) => triage(entry, { owned: ownedNote(entry) }).etat === 'confirmer') ?? null;
