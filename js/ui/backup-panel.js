// Sauvegarde et restauration (Réglages). S59 : l'export dit ce qu'il n'a pas pu garder ; l'import montre ce qu'il changera
// avant de rien enregistrer, attend la confirmation du serveur, et s'annule.

import { localDay } from '../day.js';
import { backupProblems, createBackup, lastBackupDay, parseBackup, planRestore } from '../backup.js';
import {
  canEditLibrary, getAllPhotos, getItems, getLibraries, getLibrary, getLibraryItems, getPersonalData, getReadings, getSettings, getStatus, getExpeditions, getGuardian, getIslandPlaces, getTrophies, getUnreadable, getUpkeep, restoreBackup, restoreIdentity,
  saveExpeditions, getWatch, saveWatch, saveIslandPlaces, saveSettings, saveTrophies, saveGuardian, saveUpkeep,
} from '../store.js';
import { mergeWatch } from '../watch.js';
import { mergeGuardian } from '../guardian.js';
import { mergeTrophies } from '../trophies.js';
import { mergeUpkeep } from '../upkeep.js';
import { readerKey } from '../readers.js';
import { agree, countOf } from '../words.js';
import { el } from './dom.js';
import { formatDay } from './view-helpers.js';

const LAST_KEY = 'bibliotheque.sauvegardes'; // { idBibliothèque: jour }, sur cet appareil
const SHOWN = 5;
const volumes = (count) => countOf(count, 'volume', 'volumes', { none: 'aucun volume' });

export function lastBackups() {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY)) ?? {};
  } catch {
    return {};
  }
}

function download(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Enregistre le fichier d'une bibliothèque ; retourne ce qu'il contient et ce qui lui manque. */
async function exportLibrary(library, suffix = '') {
  const [items, photos] = await Promise.all([getLibraryItems(library.id), getAllPhotos(library.id)]);
  const kept = [...items, ...getUnreadable(library.id).map(({ item }) => item)]; // S193 : la sauvegarde garde aussi une fiche abîmée, telle quelle
  const personal = getPersonalData(library.id, items);
  const day = localDay();
  const slug = library.nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  download(createBackup(kept, getSettings(), photos, { id: library.id, nom: library.nom }, personal), `${slug || 'bibliotheque'}-sauvegarde-${day}${suffix}.json`);
  const problems = backupProblems(kept, photos);
  if (!problems.photosAbsentes) {
    localStorage.setItem(LAST_KEY, JSON.stringify({ ...lastBackups(), [library.id]: day }));
    saveSettings({ ...getSettings(), sauvegardes: { ...getSettings().sauvegardes, [library.id]: { faite: day } } }); // S74 : le rappel vaut pour tous les appareils
  }
  return { library, items, photos, ...problems, gammes: Object.keys(personal.gammes).length };
}

const contents = ({ items, photos, gammes }) => [
  volumes(items.length), Object.keys(photos).length && countOf(Object.keys(photos).length, 'photo'),
  gammes && countOf(gammes, 'liste de gamme', 'listes de gammes'),
].filter(Boolean).join(', ');

/** Volumes nommés avec la raison, les premiers seulement. */
const refusedList = (refused) => el('ul', { className: 'record-list' },
  ...refused.slice(0, SHOWN).map(({ nom, raisons }) => el('li', {}, `${nom} : ${raisons.join(', ')}`)),
  refused.length > SHOWN ? el('li', {}, `… et ${countOf(refused.length - SHOWN, 'autre')}`) : '');

export function renderBackupPanel(root) {
  const ready = getStatus() === 'ready';
  const editable = ready && canEditLibrary();
  const libraries = getLibraries().filter(({ pending }) => !pending);
  const status = el('div', { role: 'status', className: 'backup-status' });
  const preview = el('div', { tabIndex: -1 });
  const last = el('p', { className: 'note' });
  let busy = false;

  const showLast = () => {
    const id = getLibrary()?.id;
    const day = lastBackupDay(getSettings().sauvegardes?.[id], lastBackups()[id]); // S85 : tous appareils, comme le rappel
    last.textContent = !ready ? 'Connectez-vous pour exporter ou importer.'
      : day ? `Dernière sauvegarde de « ${getLibrary().nom} » : ${formatDay(day)}.` : `« ${getLibrary()?.nom ?? ''} » n'a encore jamais été sauvegardée.`;
  };

  /** Une action à la fois ; une erreur se lit ici. */
  async function run(waiting, action) {
    if (busy) return;
    busy = true;
    for (const button of root.querySelectorAll('button')) button.disabled = true;
    status.replaceChildren(el('p', {}, waiting));
    try {
      status.replaceChildren(...[await action()].flat().filter(Boolean));
    } catch (error) {
      status.replaceChildren(el('p', {}, error.message));
    }
    busy = false;
    enable();
    showLast();
  }

  const exportAll = (list) => run('Préparation du fichier…', async () => {
    const done = [];
    for (const library of list) {
      done.push(await exportLibrary(library));
      if (list.length > 1) await new Promise((resolve) => { setTimeout(resolve, 400); }); // plusieurs téléchargements : l'un après l'autre
    }
    return done.flatMap((result) => [
      el('p', {}, `« ${result.library.nom} » : ${contents(result)}. Rangez ce fichier ailleurs que sur cet appareil.`),
      result.photosAbsentes ? el('p', {}, `${countOf(result.photosAbsentes, 'photo de couverture n\'a pas pu être lue', 'photos de couverture n\'ont pas pu être lues')} : ${navigator.onLine ? 'recommencez dans un instant' : 'cet appareil est hors ligne, refaites la sauvegarde en ligne'}.`) : '',
      result.invalides.length ? el('p', {}, `${countOf(result.invalides.length, 'volume a une valeur illisible et ne pourrait pas être restauré', 'volumes ont une valeur illisible et ne pourraient pas être restaurés')}. À corriger dans la fiche :`) : '',
      result.invalides.length ? refusedList(result.invalides) : '',
    ]);
  });

  /** Restaure, puis propose de revenir en arrière tant que l'écran reste ouvert. */
  function restore(backup, mode, plan) {
    preview.replaceChildren();
    return run('Envoi au serveur… gardez l\'application ouverte.', async () => {
      const library = getLibrary();
      const keysHere = () => getReadings().filter(({ bibliotheque }) => bibliotheque === library.id).map(({ key }) => key);
      const keysBefore = new Set(keysHere());
      const before = { items: getItems(), settings: getSettings(), photos: await getAllPhotos(), ...getPersonalData() };
      if (mode === 'replace' && before.items.length) await exportLibrary(library, '-avant-remplacement');
      const wanted = (id) => mode === 'replace' || !Object.hasOwn(before.gammes, id);
      const gammes = Object.fromEntries(Object.entries(backup.gammes).filter(([id]) => wanted(id)));
      const queued = new Set(before.file.map(({ code }) => code));
      const file = backup.file.filter(({ code }) => !queued.has(code));
      const florileges = Object.fromEntries(Object.entries(backup.florileges).filter(([id]) => mode === 'replace' || !Object.hasOwn(before.florileges, id)));
      const series = Object.fromEntries(Object.entries(backup.series ?? {}).filter(([id]) => mode === 'replace' || !Object.hasOwn(before.series, id))); // S106
      const [departs, phrases, periodiques] = ['departs', 'phrases', 'periodiques'].map((name) => Object.fromEntries(Object.entries(backup[name] ?? {}).filter(([id]) => mode === 'replace' || !Object.hasOwn(before[name], id)))); // S142, S143
      // S192 : lectures sans fiche ; celles de la bibliothèque du fichier vont dans celle-ci, celles d'une bibliothèque quittée gardent la leur.
      const held = new Set(getReadings().map(({ key }) => key));
      const lecturesSansVolume = backup.lecturesSansVolume.map((record) => (record.bibliotheque === backup.bibliotheque?.id ? { ...record, bibliotheque: library.id } : record))
        .filter((record) => !held.has(readerKey(record.bibliotheque, record.item, record.lecteur)));
      const strays = new Set(lecturesSansVolume.map((record) => readerKey(record.bibliotheque, record.item, record.lecteur)));
      await restoreBackup({ lecturesSansVolume, departs, phrases, periodiques, florileges, series, items: backup.items, photos: backup.photos, removed: plan.retires, gammes, file, lecteur: backup.lecteur ?? undefined, personnes: backup.personnes, autresLectures: backup.autresLectures });
      if (backup.expeditions?.liste.length && (mode === 'replace' || !getExpeditions()?.[library.id]?.liste?.length)) saveExpeditions(library.id, backup.expeditions); // S108
      if (backup.veille) saveWatch(library.id, mergeWatch(backup.veille, getWatch(library.id) ?? {})); // S180 : vos réponses d'ici passent avant
      if (backup.archipel && (mode === 'replace' || !getIslandPlaces()?.[library.id])) saveIslandPlaces(library.id, backup.archipel); // S111
      if (backup.entretien) saveUpkeep(mergeUpkeep(getUpkeep(), backup.entretien)); // S110, S113 : aucun choix ne se perd
      if (backup.trophees) saveTrophies(mergeTrophies(getTrophies(), backup.trophees)); // S107 : un palier gagné ne se perd pas
      if (backup.gardien) saveGuardian(mergeGuardian(getGuardian(), backup.gardien)); // ni un trait, ni son nom
      if (mode === 'replace' && backup.settings) saveSettings({ ...backup.settings, sauvegardes: getSettings().sauvegardes, bibliotheque: library.id });

      const identity = await restoreIdentity(backup, { same: backup.bibliotheque?.id === library.id, empty: !before.items.length });

      const touched = new Set([...backup.items.map(({ id }) => id), ...plan.retires]);
      const here = new Set(before.items.map(({ id }) => id));
      const undo = el('button', { type: 'button' }, 'Revenir à l\'état d\'avant');
      undo.addEventListener('click', () => run('Retour en arrière…', async () => {
        if (getLibrary()?.id !== library.id) throw new Error(`Affichez d'abord « ${library.nom} ».`);
        await restoreBackup({
          items: before.items.filter(({ id }) => touched.has(id)),
          photos: Object.fromEntries(Object.entries(before.photos).filter(([id]) => touched.has(id))),
          removed: backup.items.map(({ id }) => id).filter((id) => !here.has(id)),
          photosRemoved: Object.keys(backup.photos).filter((id) => here.has(id) && !before.photos[id]),
          gammes: Object.fromEntries(Object.keys(gammes).filter((id) => before.gammes[id]).map((id) => [id, before.gammes[id]])),
          gammesRemoved: Object.keys(gammes).filter((id) => !before.gammes[id]),
          florileges: Object.fromEntries(Object.keys(florileges).filter((id) => before.florileges[id]).map((id) => [id, before.florileges[id]])),
          florilegesRemoved: Object.keys(florileges).filter((id) => !before.florileges[id]),
          series: Object.fromEntries(Object.keys(series).filter((id) => before.series[id]).map((id) => [id, before.series[id]])),
          seriesRemoved: Object.keys(series).filter((id) => !before.series[id]),
          ...Object.fromEntries([['departs', departs], ['phrases', phrases], ['periodiques', periodiques]].flatMap(([name, given]) => [
            [name, Object.fromEntries(Object.keys(given).filter((id) => before[name][id]).map((id) => [id, before[name][id]]))],
            [`${name}Removed`, Object.keys(given).filter((id) => !before[name][id])],
          ])),
          fileRemoved: file.map(({ code }) => code),
          lecteur: before.lecteur,
          autresLectures: before.autresLectures.filter(({ item }) => touched.has(item)),
          lecturesRemoved: [...new Set([...keysHere().filter((key) => !keysBefore.has(key)), ...strays])],
        });
        await identity.undo();
        if (mode === 'replace') saveSettings(before.settings);
        return el('p', {}, 'Bibliothèque revenue à l\'état d\'avant.');
      }));
      return [
        el('p', {}, `Restauré et confirmé par le serveur : ${contents({ ...backup, gammes: Object.keys(gammes).length })}${plan.retires.length ? ` ; ${volumes(plan.retires.length)} ${agree(plan.retires.length, 'retiré')}` : ''}.`),
        identity.repris.length ? el('p', {}, `Repris aussi : ${identity.repris.join(', ')}.`) : '',
        el('div', { className: 'actions' }, undo),
      ];
    });
  }

  /** Ce que contient le fichier et ce que ferait chaque choix ; rien n'est encore enregistré. */
  function showPreview(backup) {
    const library = getLibrary();
    const merge = planRestore(getItems(), backup, 'merge');
    const replace = planRestore(getItems(), backup, 'replace');
    const other = backup.bibliotheque && (backup.bibliotheque.id ? backup.bibliotheque.id !== library.id : backup.bibliotheque.nom !== library.nom);
    const effect = ({ ajoutes, misAJour, retires }) => [
      ajoutes && `${volumes(ajoutes)} ${agree(ajoutes, 'ajouté')}`, misAJour && `${volumes(misAJour)} ${agree(misAJour, 'remis', 'remis')} dans l'état du fichier`,
      retires.length && `${volumes(retires.length)} ${agree(retires.length, 'retiré')}`,
    ].filter(Boolean).join(', ') || 'rien ne change';
    preview.replaceChildren(el('article', { className: 'proposal' },
      el('h3', {}, `Sauvegarde${backup.bibliotheque ? ` de « ${backup.bibliotheque.nom} »` : ''}${backup.date ? `, ${formatDay(localDay(backup.date))}` : ''}`),
      el('p', {}, `${contents({ ...backup, gammes: Object.keys(backup.gammes).length })}.`.replace(/^./, (letter) => letter.toUpperCase())),
      other ? el('p', { className: 'same-work' }, `Ce fichier vient d'une autre bibliothèque ; il irait dans « ${library.nom} ».`) : '',
      backup.refuses.length ? el('div', {}, el('p', {}, `${countOf(backup.refuses.length, 'volume illisible sera laissé', 'volumes illisibles seront laissés')} de côté (le fichier les garde) :`), refusedList(backup.refuses)) : '',
      backup.photosIgnorees ? el('p', { className: 'note' }, `${countOf(backup.photosIgnorees, 'photo sans volume ou illisible ignorée', 'photos sans volume ou illisibles ignorées')}.`) : '',
      el('p', {}, el('strong', {}, 'Fusionner'), ` : ${effect(merge)}.`),
      el('p', {}, el('strong', {}, 'Remplacer'), ` : ${effect(replace)} ; réglages du fichier repris. Une copie de l'état actuel est d'abord téléchargée.`),
      el('div', { className: 'actions' },
        el('button', { type: 'button', className: 'primary', onclick: () => restore(backup, 'merge', merge) }, 'Fusionner'),
        el('button', { type: 'button', className: replace.retires.length ? 'danger' : '', onclick: () => restore(backup, 'replace', replace) }, 'Remplacer'),
        el('button', { type: 'button', className: 'link', onclick: () => { preview.replaceChildren(); status.replaceChildren(); } }, 'Abandonner'))));
    preview.focus();
  }

  const input = el('input', { id: 'backup-file', type: 'file', accept: '.json,application/json', 'aria-label': 'Fichier de sauvegarde', hidden: true });
  input.addEventListener('change', async () => {
    const [chosen] = input.files;
    input.value = ''; // permet de choisir à nouveau le même fichier
    if (!chosen) return;
    preview.replaceChildren();
    let backup = null;
    await run('Lecture du fichier…', async () => {
      if (!navigator.onLine) throw new Error('Cet appareil est hors ligne : une restauration attend la confirmation du serveur. Réessayez en ligne.');
      backup = parseBackup(await chosen.text());
      return '';
    });
    if (backup) showPreview(backup);
  });

  const exportButton = el('button', { type: 'button', id: 'export', onclick: () => exportAll([getLibrary()]) }, 'Exporter');
  const allButton = libraries.length > 1 ? el('button', { type: 'button', onclick: () => exportAll(libraries) }, `Exporter les ${libraries.length} bibliothèques`) : '';
  const importButton = el('button', { type: 'button', id: 'import', onclick: () => input.click() }, 'Restaurer un fichier…');
  function enable() {
    for (const button of root.querySelectorAll('button')) button.disabled = false;
    exportButton.disabled = !ready;
    if (allButton) allButton.disabled = !ready;
    importButton.disabled = !editable;
  }

  root.replaceChildren(
    el('p', { className: 'note' }, 'Un fichier par bibliothèque : volumes, photos de couverture, vos lectures, vos listes de gammes, vos titres de magazines, vos florilèges, le nombre de tomes de vos séries finies, les volumes partis, vos phrases du Récit, votre ex-libris, ce que la bibliothèque montre à vos amis et la file d\'attente d\'Ajouter. N\'y sont pas : les clés des sources, les membres et les invitations, l\'adresse des listes publiées, les photos de pages pas encore relues. Les commandes, prix et avis y figurent : gardez-le pour vous.'),
    last,
    el('div', { className: 'actions' }, exportButton, allButton, importButton, input),
    status, preview);
  enable();
  showLast();
}
