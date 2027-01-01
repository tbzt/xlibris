// Écran Réglages (le compte est dans le menu, S116) : apparence, clés API, sauvegarde, jeu fictif.

import { APP_VERSION } from '../version.js';
import { renderLibrariesSection } from './libraries-settings.js';
import { isCopyKept } from '../keep-copy.js';
import { renderSheetExport } from './sheet-export.js';
import { renderSheetImport } from './sheet-import.js';
import { mountThemePicker } from './theme-picker.js';
import { parseBackup } from '../backup.js';
import { renderBackupPanel } from './backup-panel.js';
import { KEY_SERVICES, getKey, getRelay, setKey, setRelay } from '../keys.js';
import { bookmarkletHref } from '../pageclip.js';
import { countOf } from '../words.js';
import { cleanGuardian } from '../guardian.js';
import {
  canEditLibrary, deleteItems, getGuardian, getItems, getSettings, getStatus, putItems, saveSettings, setReadingSharing,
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

  <h2 id="apparence" tabindex="-1">Apparence</h2>
  <div id="theme-choices"></div>
  <div id="guardian-setting" hidden>
    <p id="guardian-setting-title">Le gardien</p>
    <div class="choices segmented" role="group" aria-labelledby="guardian-setting-title">
      <button type="button" data-guardian="passe">Passe de temps en temps</button>
      <button type="button" data-guardian="reste">Reste chez lui</button>
    </div>
    <p class="note"></p>
  </div>

  <!-- S40 (revue design n° 3, D13) : Apparence ouverte ; le reste replié, titre et flèche seulement. -->
  <section id="libraries-section" aria-labelledby="libraries-title" hidden>
    <details class="settings-group" id="bibliotheques"><summary><h2 id="libraries-title">Membres et partage</h2></summary>
    <div id="libraries"></div>
    </details>
  </section>

  <section id="family-section" aria-labelledby="family-title" hidden>
    <details class="settings-group" id="famille"><summary><h2 id="family-title">Famille</h2></summary>
    <p class="note">Vos statuts de lecture restent personnels. Si vous les partagez, les membres de vos bibliothèques
      voient vos lectures terminées dans leur Colophon, et vous voyez les leurs s'ils font de même.
      Les réservations de cadeaux ne sont jamais visibles du destinataire.</p>
    <div class="field-row">
      <input id="share-readings" type="checkbox">
      <label for="share-readings">Partager mes lectures avec les membres de mes bibliothèques</label>
    </div>
    <p id="family-status" role="status"></p>
    </details>
  </section>

<details class="settings-group" id="sauvegarde"><summary><h2>Sauvegarde</h2></summary>
  <div id="backup"></div>
  <p id="copy-kept" class="note"></p>
  </details>

<details class="settings-group" id="tableur"><summary><h2>Tableur</h2></summary>
  <h3>Exporter</h3>
  <div id="sheet-export"></div>
  <h3>Importer</h3>
  <p class="note">Fichier CSV (exporté d'un tableur, de Goodreads, de Babelio…), lu sur cet appareil et jamais envoyé.
    Les volumes s'ajoutent à la bibliothèque affichée, après un aperçu.</p>
  <div id="sheet-import"></div>
  </details>

  <details id="avance" class="settings-group">
    <summary><h2 id="advanced-title">Avancé</h2><span class="note">Clés des sources, relais de lecture, favori « Copier la fiche », jeu fictif, outils</span></summary>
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
    il permet de lire une page dont vous collez l'adresse dans Ajouter (Black Book Éditions, Philibert, SensCritique, Letterboxd…), et de compléter vos bandes dessinées depuis la Bédéthèque.
    Enregistré dans ce navigateur uniquement.</p>
  <form id="relay-form" class="field">
    <label for="relay-url">Adresse du relais</label>
    <div class="field-row">
      <input id="relay-url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://xlibris-relay.….workers.dev/">
      <button class="primary">Enregistrer</button>
    </div>
  </form>
  <p id="relay-status" role="status"></p>

  <h3>Favori « Copier la fiche »</h3>
  <p class="note">Pour un ouvrage qu'aucun catalogue ne connaît (jeu de rôle épuisé, petit éditeur) : sur sa page
    (GRoG, librairie, site d'occasion…), ce favori copie la fiche affichée ; collez-la ensuite dans Ajouter
    ou dans « Modifier ». Rien n'est envoyé : la copie reste dans le presse-papiers de l'appareil, et la page n'est
    pas redemandée au site. Sans relais de lecture, c'est la seule façon de lire ces pages.</p>
  <p><a id="clip-bookmarklet" class="bookmarklet">Copier la fiche</a>
    <span class="note">— sur ordinateur, faites glisser ce lien dans la barre de favoris. Un favori fait avant le 23 décembre 2026 n'emporte pas la couverture : refaites-le.</span></p>
  <p class="note">Sur téléphone : copiez le code, créez un favori de n'importe quelle page, modifiez-le
    (nom « Copier la fiche », adresse : collez le code) ; sur la page de l'ouvrage, tapez « Copier la fiche » dans
    la barre d'adresse et choisissez le favori.</p>
  <div class="actions"><button type="button" id="clip-copy">Copier le code du favori</button></div>
  <p id="clip-status" role="status"></p>

  <h3 id="fictif" tabindex="-1">Jeu fictif</h3>
  <p class="note">Titres inventés, pour essayer l'application. Leur retrait ne touche pas au reste de la collection.</p>
  <div class="actions">
    <button type="button" id="demo-load">Charger</button>
    <button type="button" id="demo-remove">Retirer</button>
  </div>
  <p id="data-status" role="status"></p>

  <h3>Outils</h3>
  <p><a href="#/sources">Essai des sources</a> <span class="note">— ce que renvoient les sources pour un ISBN, un code-barres (disque, film) ou un titre ; ce que vous saisissez à la main ; le relevé de votre carte.</span></p>

  </details>
  <p class="note">Tlön, version ${APP_VERSION}.</p>`;

async function loadDemo() {
  const response = await fetch('data/demo.json');
  if (!response.ok) throw new Error(`Jeu fictif introuvable (HTTP ${response.status}).`);
  const { items } = parseBackup(await response.text());
  putItems(items);
  return `${items.length} items fictifs chargés.`;
}

function removeDemo() {
  const demo = getItems().filter((item) => item.id.startsWith(DEMO_PREFIX));
  if (demo.length) deleteItems(demo.map(({ id }) => id));
  return `${countOf(demo.length, 'item fictif retiré', 'items fictifs retirés', { none: 'Aucun item fictif à retirer' })}.`;
}

/** S115 : « #/reglages?ouvrir=… » ouvre le réglage nommé ; les identifiants sont ceux du gabarit. */
const OPENABLE = ['apparence', 'bibliotheques', 'famille', 'sauvegarde', 'tableur', 'fictif', 'avance'];

/** Le gardien passe ou reste chez lui ; caché tant qu'on ne l'a pas rencontré, pour ne pas le dévoiler. */
function mountGuardianSetting(node) {
  node.hidden = getStatus() !== 'ready' || !cleanGuardian(getGuardian()).rencontre;
  const show = () => {
    const chosen = getSettings().gardien;
    for (const button of node.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.guardian === chosen));
    node.querySelector('.note').textContent = chosen === 'reste' ? 'Vous le trouverez sur sa page, sous votre ex-libris.'
      : matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Les animations sont réduites sur cet appareil : il y reste chez lui.' : 'Quelques secondes dans la Collection, rarement, et jamais sur un bouton.';
  };
  for (const button of node.querySelectorAll('button')) {
    button.addEventListener('click', () => {
      saveSettings({ ...getSettings(), gardien: button.dataset.guardian });
      show();
    });
  }
  show();
}

export function renderSettings(root) {
  root.innerHTML = template;
  const find = (selector) => root.querySelector(selector);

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
  mountGuardianSetting(find('#guardian-setting'));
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
  const detach = ready ? renderLibrariesSection(find('#libraries')) : null;
  renderBackupPanel(find('#backup'));
  const wanted = new URLSearchParams(location.hash.split('?')[1] ?? '').get('ouvrir');
  if (OPENABLE.includes(wanted)) {
    const target = find(`#${wanted}`);
    const group = target.closest('details'); // le jeu fictif est rangé dans Avancé (S127)
    if (group) group.open = true;
    queueMicrotask(() => { // après le retour en haut de page de js/app.js
      target.scrollIntoView();
      (target.querySelector('summary') ?? target).focus({ preventScroll: true });
    });
  }
  for (const button of root.querySelectorAll('#demo-load, #demo-remove')) button.disabled = !ready;
  // Bibliothèque en consultation : pas de jeu fictif (ni de restauration : backup-panel.js).
  if (ready && !canEditLibrary()) {
    for (const button of root.querySelectorAll('#demo-load, #demo-remove')) button.disabled = true;
  }

  isCopyKept().then((kept) => {
    find('#copy-kept').textContent = kept === true ? 'Copie hors ligne de cet appareil : le navigateur s\'engage à ne pas l\'effacer pour gagner de la place.'
      : kept === false ? 'Copie hors ligne de cet appareil : le navigateur pourrait l\'effacer s\'il manque de place. Ce qui est envoyé reste dans votre compte.' : '';
  });
  renderSheetExport(find('#sheet-export'), { enabled: ready });
  renderSheetImport(find('#sheet-import'), { enabled: ready && canEditLibrary() });

  for (const { id } of KEY_SERVICES) find(`#key-${id}`).value = getKey(id);

  find('#keys-form').addEventListener('submit', (event) => {
    event.preventDefault();
    report('#keys-status', () => {
      for (const { id } of KEY_SERVICES) setKey(id, find(`#key-${id}`).value);
      const count = KEY_SERVICES.filter(({ id }) => getKey(id)).length;
      return `Enregistré : ${countOf(count, 'clé', 'clés', { none: 'aucune clé' })} sur ${KEY_SERVICES.length}.`;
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

  // S36 : favori « Copier la fiche » ; cliqué ici, il ne s'exécute pas (il copierait la page de l'application).
  const bookmarklet = find('#clip-bookmarklet');
  bookmarklet.href = bookmarkletHref();
  bookmarklet.addEventListener('click', (event) => {
    event.preventDefault();
    find('#clip-status').textContent = 'Faites glisser ce lien dans la barre de favoris, puis utilisez-le sur la page d\'un ouvrage.';
  });
  find('#clip-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletHref());
      find('#clip-status').textContent = 'Code copié : collez-le comme adresse d\'un nouveau favori.';
    } catch {
      find('#clip-status').textContent = 'Copie refusée par le navigateur.';
    }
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

  find('#demo-load').addEventListener('click', () => report('#data-status', loadDemo));
  find('#demo-remove').addEventListener('click', () => report('#data-status', removeDemo));
  return detach;
}
