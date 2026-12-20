// Écran Réglages : compte, apparence, clés API, sauvegarde, jeu fictif.

import { APP_VERSION } from '../version.js';
import { renderLibrariesSection } from './libraries-settings.js';
import { renderSheetImport } from './sheet-import.js';
import { mountThemePicker } from './theme-picker.js';
import { createBackup, parseBackup } from '../backup.js';
import { KEY_SERVICES, getKey, getRelay, setKey, setRelay } from '../keys.js';
import {
  canEditLibrary, getAllPhotos, getItems, getLibrary, getSettings, getStatus, getUser, putItems, putPhotos, replaceItems, saveSettings, setReadingSharing, signIn,
  signOut,
} from '../store.js';

const DEMO_PREFIX = 'demo-';

const keyField = ({ id, label, usage }) => `
  <div class="field">
    <label for="key-${id}">${label} <span class="note">(${usage})</span></label>
    <div class="field-row">
      <input id="key-${id}" type="password" autocomplete="off" autocapitalize="off" spellcheck="false">
      <button type="button" data-reveal="key-${id}" aria-pressed="false" aria-label="Afficher la clé ${label}">Afficher</button>
    </div>
  </div>`;

const template = `
  <h1>Réglages</h1>

  <h2>Compte</h2>
  <div id="account"></div>
  <p id="account-status" role="status"></p>

  <h2>Apparence</h2>
  <div id="theme-choices" class="choices" role="group" aria-label="Thème"></div>

  <section id="libraries-section" aria-labelledby="libraries-title" hidden>
    <h2 id="libraries-title">Bibliothèques</h2>
    <div id="libraries"></div>
  </section>

  <section id="family-section" aria-labelledby="family-title" hidden>
    <h2 id="family-title">Famille</h2>
    <p class="note">Vos statuts de lecture restent personnels. Si vous les partagez, les membres de vos bibliothèques
      voient vos lectures terminées dans leur Bilan, et vous voyez les leurs s'ils font de même.
      Les réservations de cadeaux ne sont jamais visibles du destinataire.</p>
    <div class="field-row">
      <input id="share-readings" type="checkbox">
      <label for="share-readings">Partager mes lectures avec les membres de mes bibliothèques</label>
    </div>
    <p id="family-status" role="status"></p>
  </section>

  <h2>Sauvegarde</h2>
  <p class="note" data-needs-account>Connectez-vous pour exporter ou importer.</p>
  <p class="note">La sauvegarde porte sur la bibliothèque affichée, avec vos propres statuts de lecture.
    « Fusionner » ajoute les items du fichier et met à jour ceux qui existent déjà.
    « Remplacer » efface d'abord la bibliothèque affichée et reprend les réglages du fichier.</p>
  <div class="actions">
    <button type="button" id="export">Exporter</button>
    <button type="button" data-import="merge">Importer et fusionner</button>
    <button type="button" data-import="replace">Importer et remplacer</button>
  </div>
  <input id="backup-file" type="file" accept=".json,application/json" aria-label="Fichier de sauvegarde" hidden>

  <h2>Importer un tableur</h2>
  <p class="note">Fichier CSV (exporté d'un tableur, de Goodreads, de Babelio…), lu sur cet appareil et jamais envoyé.
    Les volumes s'ajoutent à la bibliothèque affichée, après un aperçu.</p>
  <div id="sheet-import"></div>

  <h2>Jeu fictif</h2>
  <p class="note">Titres inventés, pour essayer l'application. Leur retrait ne touche pas au reste de la collection.</p>
  <div class="actions">
    <button type="button" id="demo-load">Charger</button>
    <button type="button" id="demo-remove">Retirer</button>
  </div>
  <p id="data-status" role="status"></p>

  <h2 id="advanced-title">Avancé</h2>
  <details id="advanced">
    <summary>Clés des sources, relais de lecture, outils de mise au point</summary>
  <h3>Clés des sources</h3>
  <p class="note">Enregistrées dans ce navigateur uniquement, donc à saisir sur chaque appareil.
    Elles ne figurent pas dans les sauvegardes. Videz un champ pour supprimer la clé.</p>
  <form id="keys-form">
    ${KEY_SERVICES.map(keyField).join('')}
    <div class="actions"><button class="primary">Enregistrer les clés</button></div>
  </form>
  <p id="keys-status" role="status"></p>

  <h3>Relais de lecture</h3>
  <p class="note">Facultatif. Votre propre relais Cloudflare Worker (voir <code>worker/README.md</code> dans le dépôt) :
    il permet de lire une page produit (Black Book Éditions, Philibert) dont vous collez l'adresse dans le Scanner.
    Enregistré dans ce navigateur uniquement.</p>
  <form id="relay-form" class="field">
    <label for="relay-url">Adresse du relais</label>
    <div class="field-row">
      <input id="relay-url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://xlibris-relay.….workers.dev/">
      <button class="primary">Enregistrer</button>
    </div>
  </form>
  <p id="relay-status" role="status"></p>

  <h3>Outils</h3>
  <p><a href="#/sources">Essai des sources</a> <span class="note">— ce que renvoient les sources pour un ISBN, un code-barres (disque, film) ou un titre.</span></p>

  </details>
  <p class="note">Bibliothèque, version ${APP_VERSION}.</p>`;

function download(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importBackup(text, mode) {
  const { items, settings, photos } = parseBackup(text);
  if (mode === 'replace') {
    const current = getItems().length;
    if (current && !confirm(`Remplacer les ${current} item(s) de « ${getLibrary()?.nom} » par les ${items.length} du fichier ?`)) {
      return 'Import annulé.';
    }
    replaceItems(items);
    if (settings) saveSettings({ ...settings, bibliotheque: getSettings().bibliotheque });
  } else {
    putItems(items);
  }
  putPhotos(photos);
  const photoCount = Object.keys(photos).length;
  return `${items.length} item(s) importé(s)${photoCount ? `, ${photoCount} photo(s)` : ''}.`;
}

async function loadDemo() {
  const response = await fetch('data/demo.json');
  if (!response.ok) throw new Error(`Jeu fictif introuvable (HTTP ${response.status}).`);
  const { items } = parseBackup(await response.text());
  putItems(items);
  return `${items.length} items fictifs chargés.`;
}

function removeDemo() {
  const items = getItems();
  const kept = items.filter((item) => !item.id.startsWith(DEMO_PREFIX));
  replaceItems(kept);
  return `${items.length - kept.length} item(s) fictif(s) retiré(s).`;
}

function renderAccount(root, report) {
  const user = getUser();
  if (getStatus() === 'signed-out') {
    root.innerHTML = '<p class="note">Non connecté.</p><div class="actions"><button type="button" class="primary">Se connecter avec Google</button></div>';
    root.querySelector('button').onclick = () => report('#account-status', async () => {
      await signIn();
      return '';
    });
    return;
  }
  if (!user) {
    root.innerHTML = '<p class="note">Vérification du compte…</p>';
    return;
  }
  root.innerHTML = `
    <p>Connecté : <span data-name></span></p>
    <details class="note"><summary>Identifiant technique</summary><code data-uid></code></details>
    <div class="actions"><button type="button">Se déconnecter</button></div>`;
  root.querySelector('[data-name]').textContent = [user.displayName, user.email && `(${user.email})`].filter(Boolean).join(' ');
  root.querySelector('[data-uid]').textContent = user.uid;
  // L'écran se redessine à la déconnexion : pas de message à afficher ici.
  root.querySelector('button').onclick = () => report('#account-status', async () => {
    await signOut();
    return '';
  });
}

export function renderSettings(root) {
  root.innerHTML = template;
  const find = (selector) => root.querySelector(selector);
  const fileInput = find('#backup-file');
  let importMode = 'merge';

  async function report(selector, action) {
    const status = find(selector);
    status.textContent = '';
    try {
      status.textContent = await action();
    } catch (error) {
      status.textContent = error.message;
    }
  }

  mountThemePicker(find('#theme-choices'));
  renderAccount(find('#account'), report);
  const ready = getStatus() === 'ready';
  find('#libraries-section').hidden = !ready;
  find('#family-section').hidden = !ready;
  const share = find('#share-readings');
  share.checked = getSettings().partageLectures;
  share.addEventListener('change', () => report('#family-status', async () => {
    share.disabled = true;
    try {
      const count = await setReadingSharing(share.checked);
      return share.checked ? `Lectures partagées (${count} copiées).` : `Partage retiré (${count} copies effacées).`;
    } finally {
      share.disabled = false;
    }
  }));
  const detach = ready ? renderLibrariesSection(find('#libraries')) : () => {};
  find('[data-needs-account]').hidden = ready;
  for (const button of root.querySelectorAll('#export, [data-import], #demo-load, #demo-remove')) button.disabled = !ready;
  // Bibliothèque en consultation : export possible, import et jeu fictif non.
  if (ready && !canEditLibrary()) {
    for (const button of root.querySelectorAll('[data-import], #demo-load, #demo-remove')) button.disabled = true;
  }

  renderSheetImport(find('#sheet-import'), { enabled: ready && canEditLibrary() });

  for (const { id } of KEY_SERVICES) find(`#key-${id}`).value = getKey(id);

  find('#keys-form').addEventListener('submit', (event) => {
    event.preventDefault();
    report('#keys-status', () => {
      for (const { id } of KEY_SERVICES) setKey(id, find(`#key-${id}`).value);
      const count = KEY_SERVICES.filter(({ id }) => getKey(id)).length;
      return `Enregistré : ${count} clé(s) sur ${KEY_SERVICES.length}.`;
    });
  });

  find('#relay-url').value = getRelay();
  find('#relay-form').addEventListener('submit', (event) => {
    event.preventDefault();
    report('#relay-status', () => {
      const saved = setRelay(find('#relay-url').value);
      find('#relay-url').value = saved;
      return saved ? 'Relais enregistré.' : 'Relais supprimé.';
    });
  });

  for (const button of root.querySelectorAll('[data-reveal]')) {
    button.addEventListener('click', () => {
      const input = find(`#${button.dataset.reveal}`);
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      button.textContent = reveal ? 'Masquer' : 'Afficher';
      button.setAttribute('aria-pressed', String(reveal));
    });
  }

  find('#export').addEventListener('click', () => report('#data-status', async () => {
    const items = getItems();
    const photos = await getAllPhotos();
    const day = new Date().toISOString().slice(0, 10);
    const library = getLibrary();
    const slug = library.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    download(createBackup(items, getSettings(), photos, { nom: library.nom }), `${slug || 'bibliotheque'}-sauvegarde-${day}.json`);
    const photoCount = Object.keys(photos).length;
    return `${items.length} item(s) exporté(s)${photoCount ? `, ${photoCount} photo(s)` : ''}.`;
  }));

  for (const button of root.querySelectorAll('[data-import]')) {
    button.addEventListener('click', () => {
      importMode = button.dataset.import;
      fileInput.click();
    });
  }
  fileInput.addEventListener('change', async () => {
    const [file] = fileInput.files;
    if (!file) return;
    await report('#data-status', async () => importBackup(await file.text(), importMode));
    fileInput.value = ''; // permet de choisir à nouveau le même fichier
  });

  find('#demo-load').addEventListener('click', () => report('#data-status', loadDemo));
  find('#demo-remove').addEventListener('click', () => report('#data-status', removeDemo));
  return detach;
}
