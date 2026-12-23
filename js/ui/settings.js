// Écran Réglages : compte, apparence, clés API, sauvegarde, jeu fictif.

import { APP_VERSION } from '../version.js';
import { renderExlibrisEntry } from './exlibris.js';
import { renderLibrariesSection } from './libraries-settings.js';
import { renderSheetImport } from './sheet-import.js';
import { showcaseLink } from './showcase.js';
import { mountThemePicker } from './theme-picker.js';
import { parseBackup } from '../backup.js';
import { renderBackupPanel } from './backup-panel.js';
import { KEY_SERVICES, getKey, getRelay, setKey, setRelay } from '../keys.js';
import { bookmarkletHref } from '../pageclip.js';
import { countOf } from '../words.js';
import {
  canEditLibrary, deleteItems, getItems, getSettings, getStatus, getUser, putItems, setReadingSharing, signIn,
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
  <div id="theme-choices"></div>

  <section id="exlibris-section" aria-labelledby="exlibris-title" hidden>
    <details class="settings-group"><summary><h2 id="exlibris-title">Mon ex-libris</h2></summary><div id="exlibris" class="exlibris-entry"></div></details>
  </section>

  <!-- S40 (revue design n° 3, D13) : Compte et Apparence ouverts ; le reste replié, titre et flèche seulement. -->
  <section id="libraries-section" aria-labelledby="libraries-title" hidden>
    <details class="settings-group"><summary><h2 id="libraries-title">Bibliothèques</h2></summary>
    <div id="libraries"></div>
    </details>
  </section>

  <section id="family-section" aria-labelledby="family-title" hidden>
    <details class="settings-group"><summary><h2 id="family-title">Famille</h2></summary>
    <p class="note">Vos statuts de lecture restent personnels. Si vous les partagez, les membres de vos bibliothèques
      voient vos lectures terminées dans leur Bilan, et vous voyez les leurs s'ils font de même.
      Les réservations de cadeaux ne sont jamais visibles du destinataire.</p>
    <div class="field-row">
      <input id="share-readings" type="checkbox">
      <label for="share-readings">Partager mes lectures avec les membres de mes bibliothèques</label>
    </div>
    <p id="family-status" role="status"></p>
    <p><a href="#/cercle">Cercle d'amis</a> <span class="note">— montrer une partie de vos rayons à des amis, voir les leurs, s'emprunter des volumes.</span></p>
    <p id="showcase-entry"></p>
    <p><a href="#/florileges">Florilèges</a> <span class="note">— des volumes réunis à la main, à garder pour vous ou à montrer par un lien.</span></p>
    </details>
  </section>

<details class="settings-group" id="backup-group"><summary><h2>Sauvegarde</h2></summary>
  <div id="backup"></div>
  </details>

<details class="settings-group"><summary><h2>Importer un tableur</h2></summary>
  <p class="note">Fichier CSV (exporté d'un tableur, de Goodreads, de Babelio…), lu sur cet appareil et jamais envoyé.
    Les volumes s'ajoutent à la bibliothèque affichée, après un aperçu.</p>
  <div id="sheet-import"></div>
  </details>

<details class="settings-group"><summary><h2>Jeu fictif</h2></summary>
  <p class="note">Titres inventés, pour essayer l'application. Leur retrait ne touche pas au reste de la collection.</p>
  <div class="actions">
    <button type="button" id="demo-load">Charger</button>
    <button type="button" id="demo-remove">Retirer</button>
  </div>
  <p id="data-status" role="status"></p>
  </details>

  <details id="advanced" class="settings-group">
    <summary><h2 id="advanced-title">Avancé</h2><span class="note">Clés des sources, relais de lecture, favori « Copier la fiche », outils</span></summary>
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

  <h3>Favori « Copier la fiche »</h3>
  <p class="note">Pour un ouvrage qu'aucun catalogue ne connaît (jeu de rôle épuisé, petit éditeur) : sur sa page
    (GRoG, librairie, site d'occasion…), ce favori copie la fiche affichée ; collez-la ensuite dans le Scanner (Ajouter)
    ou dans « Modifier ». Rien n'est envoyé : la copie reste dans le presse-papiers de l'appareil, et la page n'est
    pas redemandée au site. Sans relais de lecture, c'est la seule façon de lire ces pages.</p>
  <p><a id="clip-bookmarklet" class="bookmarklet">Copier la fiche</a>
    <span class="note">— sur ordinateur, faites glisser ce lien dans la barre de favoris. Un favori fait avant le 23 décembre 2026 n'emporte pas la couverture : refaites-le.</span></p>
  <p class="note">Sur téléphone : copiez le code, créez un favori de n'importe quelle page, modifiez-le
    (nom « Copier la fiche », adresse : collez le code) ; sur la page de l'ouvrage, tapez « Copier la fiche » dans
    la barre d'adresse et choisissez le favori.</p>
  <div class="actions"><button type="button" id="clip-copy">Copier le code du favori</button></div>
  <p id="clip-status" role="status"></p>

  <h3>Outils</h3>
  <p><a href="#/sources">Essai des sources</a> <span class="note">— ce que renvoient les sources pour un ISBN, un code-barres (disque, film) ou un titre ; ce que vous saisissez à la main ; le relevé de votre carte.</span></p>

  </details>
  <p class="note">Bibliothèque, version ${APP_VERSION}.</p>`;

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
  if (ready) find('#showcase-entry').append(showcaseLink() || 'Vitrine publique de la wishlist : ajoutez d\'abord une envie à une de vos bibliothèques.'); // S64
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
  const detachLibraries = ready ? renderLibrariesSection(find('#libraries')) : () => {};
  find('#exlibris-section').hidden = !ready; // S78
  const detachProfile = ready ? renderExlibrisEntry(find('#exlibris')) : () => {};
  const detach = () => {
    detachLibraries();
    detachProfile();
  };
  renderBackupPanel(find('#backup'));
  if (new URLSearchParams(location.hash.split('?')[1] ?? '').get('ouvrir') === 'sauvegarde') { // S74 : venu du rappel
    find('#backup-group').open = true;
    requestAnimationFrame(() => {
      find('#backup-group').scrollIntoView();
      find('#backup-group > summary').focus({ preventScroll: true });
    });
  }
  for (const button of root.querySelectorAll('#demo-load, #demo-remove')) button.disabled = !ready;
  // Bibliothèque en consultation : pas de jeu fictif (ni de restauration : backup-panel.js).
  if (ready && !canEditLibrary()) {
    for (const button of root.querySelectorAll('#demo-load, #demo-remove')) button.disabled = true;
  }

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
