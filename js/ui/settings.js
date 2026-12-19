// Écran Réglages : clés API, sauvegarde, jeu fictif.

import { createBackup, parseBackup } from '../backup.js';
import { KEY_SERVICES, getKey, setKey } from '../keys.js';
import { getItems, getSettings, putItems, replaceItems, saveSettings } from '../store.js';
import { applyTheme } from './theme-picker.js';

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

  <h2>Clés API</h2>
  <p class="note">Enregistrées dans ce navigateur uniquement, donc à saisir sur chaque appareil.
    Elles ne figurent pas dans les sauvegardes. Videz un champ pour supprimer la clé.</p>
  <form id="keys-form">
    ${KEY_SERVICES.map(keyField).join('')}
    <div class="actions"><button class="primary">Enregistrer les clés</button></div>
  </form>
  <p id="keys-status" role="status"></p>

  <h2>Sauvegarde</h2>
  <p class="note">« Fusionner » ajoute les items du fichier et met à jour ceux qui existent déjà.
    « Remplacer » efface d'abord la collection actuelle et reprend les réglages du fichier.</p>
  <div class="actions">
    <button type="button" id="export">Exporter</button>
    <button type="button" data-import="merge">Importer et fusionner</button>
    <button type="button" data-import="replace">Importer et remplacer</button>
  </div>
  <input id="backup-file" type="file" accept=".json,application/json" aria-label="Fichier de sauvegarde" hidden>

  <h2>Jeu fictif</h2>
  <p class="note">Titres inventés, pour essayer l'application. Leur retrait ne touche pas au reste de la collection.</p>
  <div class="actions">
    <button type="button" id="demo-load">Charger</button>
    <button type="button" id="demo-remove">Retirer</button>
  </div>
  <p id="data-status" role="status"></p>`;

function download(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importBackup(text, mode) {
  const { items, settings } = parseBackup(text);
  if (mode === 'replace') {
    const current = getItems().length;
    if (current && !confirm(`Remplacer les ${current} item(s) actuels par les ${items.length} du fichier ?`)) {
      return 'Import annulé.';
    }
    await replaceItems(items);
    if (settings) await saveSettings(settings);
    applyTheme();
  } else {
    await putItems(items);
  }
  return `${items.length} item(s) importé(s).`;
}

async function loadDemo() {
  const response = await fetch('data/demo.json');
  if (!response.ok) throw new Error(`Jeu fictif introuvable (HTTP ${response.status}).`);
  const { items } = parseBackup(await response.text());
  await putItems(items);
  return `${items.length} items fictifs chargés.`;
}

async function removeDemo() {
  const items = getItems();
  const kept = items.filter((item) => !item.id.startsWith(DEMO_PREFIX));
  await replaceItems(kept);
  return `${items.length - kept.length} item(s) fictif(s) retiré(s).`;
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

  for (const { id } of KEY_SERVICES) find(`#key-${id}`).value = getKey(id);

  find('#keys-form').addEventListener('submit', (event) => {
    event.preventDefault();
    report('#keys-status', () => {
      for (const { id } of KEY_SERVICES) setKey(id, find(`#key-${id}`).value);
      const count = KEY_SERVICES.filter(({ id }) => getKey(id)).length;
      return `Enregistré : ${count} clé(s) sur ${KEY_SERVICES.length}.`;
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

  find('#export').addEventListener('click', () => report('#data-status', () => {
    const items = getItems();
    const day = new Date().toISOString().slice(0, 10);
    download(createBackup(items, getSettings()), `bibliotheque-sauvegarde-${day}.json`);
    return `${items.length} item(s) exporté(s).`;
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
}
