// Essai des sources : interroge chaque adaptateur et affiche les candidats bruts, sans rien enregistrer.

import { isOnShelf } from '../finds.js';
import { guardianSurveyText } from '../guardian.js';
import { manualFields } from '../insights.js';
import { archipelago } from '../drift.js';
import { mainLibraryId } from '../libraries.js';
import { surveyCollection, surveyText } from '../map-survey.js';
import { seaLayer, waterMarkup, wavesOf } from '../sea.js';
import { createColorLookup } from '../spine.js';
import { APP_VERSION } from '../version.js';
import { leaveArchipelago, renderArchipelago } from './archipelago-view.js';
import { parseCode } from '../isbn.js';
import { getItems, getLibrary, getLibraryReader, getSeriesTotals, getSettings, getUser } from '../store.js';
import { gaps, progress, trophySurveyText } from '../trophies.js';
import { SOURCE_LABELS, activeSources, currentKeys, sourcesForCode } from '../sources/index.js';
import { storySurveyText } from '../threads.js';
import { el } from './dom.js';
import { currentStory } from './life.js';

const FIELD_LABELS = {
  titre: 'Titre', sousTitre: 'Sous-titre', auteurs: 'Auteurice(s)', editeur: 'Éditeur', collection: 'Collection de l\'éditeur',
  serie: 'Série', tome: 'Tome', gamme: 'Gamme', titreOriginal: 'Titre original', annee: 'Année', pages: 'Pages', langue: 'Langue', prixInitial: 'Prix d\'origine',
  edition: 'Édition', ean: 'EAN', mbid: 'MusicBrainz', mbGroupe: 'Album MusicBrainz', discogsMaster: 'Album Discogs', isbn: 'ISBN', bnfArk: 'Notice BnF', olid: 'Open Library', googleId: 'Google Books',
};

function display(key, value) {
  if (key === 'prixInitial') return `${value.montant.toLocaleString('fr')} ${value.devise}`;
  if (key === 'bnfArk') return el('a', { href: `https://catalogue.bnf.fr/${value}`, target: '_blank', rel: 'noopener noreferrer' }, value);
  if (key === 'googleId') return el('a', { href: `https://books.google.com/books?id=${encodeURIComponent(value)}`, target: '_blank', rel: 'noopener noreferrer' }, value);
  if (key === 'mbid') return el('a', { href: `https://musicbrainz.org/release/${encodeURIComponent(value)}`, target: '_blank', rel: 'noopener noreferrer' }, value);
  if (key === 'olid') return el('a', { href: `https://openlibrary.org/books/${value}`, target: '_blank', rel: 'noopener noreferrer' }, value);
  return Array.isArray(value) ? value.join(', ') : String(value);
}

function candidateCard({ confidence, fields }) {
  const { couvertureUrl, ...meta } = fields.meta ?? {};
  const rows = Object.entries({ ...meta, ...fields.ids }).filter(([key]) => FIELD_LABELS[key]);
  return el('li', { className: 'candidate' },
    couvertureUrl && el('img', { src: couvertureUrl, alt: '', loading: 'lazy' }),
    el('dl', {},
      ...rows.map(([key, value]) => el('div', {}, el('dt', {}, FIELD_LABELS[key]), el('dd', {}, display(key, value)))),
      el('div', {}, el('dt', {}, 'Confiance'), el('dd', {}, confidence.toLocaleString('fr')))));
}

async function runSource(source, input, isCode, keys) {
  const started = performance.now();
  try {
    const candidates = await (isCode ? source.lookupByCode(input, keys) : source.search(input, keys));
    return { source, candidates, ms: performance.now() - started };
  } catch (error) {
    return { source, error: error.message, ms: performance.now() - started };
  }
}

function sourceSection({ source, candidates, error, ms }) {
  const time = `${(ms / 1000).toLocaleString('fr', { maximumFractionDigits: 1 })} s`;
  const summary = error ?? (candidates.length > 1 ? `${candidates.length} notices` : `${candidates.length} notice`);
  return el('section', { className: 'source-result' },
    el('h2', {}, SOURCE_LABELS[source.name], el('span', { className: 'note' }, ` — ${summary}, ${time}`)),
    candidates?.length ? el('ol', { className: 'candidates' }, ...candidates.map(candidateCard)) : null);
}

/** Champs saisis à la main dans la bibliothèque affichée (S50) : ce que les sources donnent mal, ou pas du tout. */
function manualSection() {
  const rows = manualFields(getItems());
  const label = (champ) => FIELD_LABELS[champ] ?? { couvertureUrl: 'Couverture', genre: 'Genre', forme: 'Forme', styles: 'Styles', systeme: 'Système de jeu', typeOuvrage: 'Type d\'ouvrage' }[champ] ?? champ;
  return el('section', { 'aria-labelledby': 'manual-fields' },
    el('h2', { id: 'manual-fields' }, 'Ce que vous saisissez à la main'),
    el('p', { className: 'note' }, rows.length
      ? 'D\'après la provenance des fiches affichées. « Corrigé » : une source s\'était trompée ; « complété » : aucune ne le donnait. Calculé sur cet appareil, rien n\'est envoyé.'
      : 'Aucun champ saisi à la main dans cette bibliothèque.'),
    rows.length ? el('table', { className: 'family-table' },
      el('thead', {}, el('tr', {}, ...['Champ', 'Corrigé', 'Complété'].map((text) => el('th', { scope: 'col' }, text)))),
      el('tbody', {}, ...rows.map(({ champ, corriges, completes }) => el('tr', {},
        el('th', { scope: 'row' }, label(champ)), el('td', {}, String(corriges)), el('td', {}, String(completes)))))) : '');
}

/**
 * S101 : la carte dessinée hors de l'écran, à la largeur de la page, pour chronométrer l'ouverture et un cran de zoom sur
 * cet appareil, et compter les noms d'îles affichés en plan général. → { largeur, ouvertureMs, zoomMs, nomsAffiches, nomsTotal } ou null.
 */
function measureDevice(items, width) {
  const shelf = items.filter(isOnShelf);
  if (!shelf.length) return null;
  const host = el('div', { 'aria-hidden': 'true', inert: true });
  host.style.cssText = `position:absolute;left:-10000px;top:0;width:${width}px`;
  document.body.append(host);
  try {
    const ctx = {
      all: items, colorOf: createColorLookup(shelf), style: getSettings().style, selectedId: null, onPick: () => {},
      isles: { zoom: null, left: 0, top: 0, trail: [], focus: null, tide: { mode: null, year: null } },
    };
    const start = performance.now();
    renderArchipelago(host, shelf, ctx);
    void host.offsetHeight;
    const opened = performance.now();
    const names = host.querySelectorAll('.isle-name');
    const shown = [...names].filter((name) => !name.classList.contains('is-quiet')).length;
    const closer = [...host.querySelectorAll('.isle-zoom')].find((button) => Number(button.dataset.step) > 0);
    const before = performance.now();
    closer?.click();
    void host.offsetHeight;
    const zoomed = performance.now();
    return { largeur: width, ouvertureMs: Math.round(opened - start), zoomMs: Math.round(zoomed - before), nomsAffiches: shown, nomsTotal: names.length };
  } finally {
    leaveArchipelago(host);
    host.remove();
  }
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
/** Deux images affichées ; au plus une seconde, un onglet caché n'en affiche pas. */
const twoFrames = () => new Promise((resolve) => {
  const late = setTimeout(() => resolve(false), 1000);
  requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(late); resolve(true); }));
});

/**
 * S111 (premier temps) : ce que coûterait la mer (côtes, profondeurs, rose) sous l'archipel, médiane de trois essais. La couche
 * est posée toute la carte visible, presque transparente, derrière la page, puis retirée : rien ne change dans l'archipel.
 * affichageMs : temps ajouté à deux images par rapport à une page au repos ; une estimation, à une image près (16 ms à 60 Hz).
 */
async function measureSea(items, width) {
  const shelf = items.filter(isOnShelf);
  if (!shelf.length) return null;
  const calculs = [];
  const poses = [];
  const repos = [];
  const affichages = [];
  let layer = null;
  let visible = true;
  for (let round = 0; round < 3; round += 1) {
    const start = performance.now();
    const map = archipelago(shelf, { minWidth: width });
    calculs.push(performance.now() - start);
    const idle = performance.now();
    visible = (await twoFrames()) && visible;
    repos.push(performance.now() - idle);
    const host = el('div', { 'aria-hidden': 'true', inert: true });
    host.style.cssText = `position:fixed;inset:0;overflow:hidden;opacity:.01;z-index:-1;pointer-events:none`;
    document.body.append(host);
    try {
      const drawn = performance.now();
      layer = seaLayer(map);
      host.innerHTML = waterMarkup(layer, wavesOf(map, layer.rose));
      host.firstElementChild.style.cssText = `transform-origin:0 0;--z:${Math.min(1, width / layer.width)};transform:scale(var(--z))`;
      host.firstElementChild.getBoundingClientRect();
      poses.push(performance.now() - drawn);
      visible = (await twoFrames()) && visible;
      affichages.push(performance.now() - drawn);
    } finally {
      host.remove();
    }
  }
  return {
    cotes: layer.coasts.length, points: layer.points, largeur: Math.round(layer.width), hauteur: Math.round(layer.height),
    calculMs: Math.round(median(calculs)), poseMs: Math.round(median(poses) * 10) / 10,
    affichageMs: visible ? Math.max(0, Math.round(median(affichages) - median(repos))) : null,
  };
}

/** S101 (suite de la revue n° 5) : le relevé de la carte, à copier dans la conversation. */
function surveySection(root) {
  const status = el('p', { role: 'status', className: 'note' });
  const output = el('pre', { className: 'survey-text', tabIndex: 0, hidden: true });
  const withNames = el('input', { type: 'checkbox', id: 'survey-names', checked: true, onchange: () => show() });
  let survey = null;
  let device = null;
  const text = () => surveyText(survey, device, { withNames: withNames.checked, version: APP_VERSION });
  const show = () => {
    if (!survey) return;
    output.textContent = text();
    output.hidden = false;
  };
  const copy = el('button', { type: 'button', hidden: true, onclick: () => {
    navigator.clipboard?.writeText(text())
      .then(() => { status.textContent = 'Relevé copié : collez-le dans la conversation.'; })
      .catch(() => { status.textContent = 'Copie impossible ici : sélectionnez le texte du relevé.'; });
  } }, 'Copier le relevé');
  const run = el('button', { type: 'button', className: 'primary', onclick: async () => {
    status.textContent = 'Relevé en cours…';
    run.disabled = true;
    await new Promise((resolve) => { setTimeout(resolve, 30); }); // la phrase s'affiche avant le calcul
    try {
      const items = getItems();
      survey = surveyCollection(items);
      const width = Math.max(280, Math.floor(root.clientWidth || innerWidth));
      device = measureDevice(items, width);
      if (device) device.mer = await measureSea(items, width); // S111
      show();
      copy.hidden = false;
      status.textContent = 'Relevé fait sur cet appareil. Rien n\'a été enregistré ni envoyé.';
    } catch (error) {
      status.textContent = `Relevé impossible : ${error.message}`;
    } finally {
      run.disabled = false;
    }
  } }, 'Relever ma carte');
  return el('section', { 'aria-labelledby': 'map-survey' },
    el('h2', { id: 'map-survey' }, 'Votre archipel, mesuré ici'),
    el('p', { className: 'note' }, 'Pour la revue d\'expérience n° 5 : la carte, le temps qu\'elle met à s\'ouvrir sur cet appareil, les marées et Dériver, d\'après la bibliothèque affichée. Le texte ne contient que des nombres et, si vous le voulez, les noms des plus grandes îles ; ni titre ni auteurice. Faites-le une fois sur l\'ordinateur, une fois sur le téléphone.'),
    el('div', { className: 'field-row' }, run, copy),
    el('p', { className: 'check' }, withNames, ' ', el('label', { htmlFor: 'survey-names' }, 'Avec les noms des plus grandes îles')),
    status, output);
}

/** S141 : ce que le Récit trouverait à raconter, pour régler ses seuils (js/threads.js). Des nombres seulement. */
function lifeSection() {
  const status = el('p', { role: 'status', className: 'note' });
  const output = el('pre', { className: 'survey-text', tabIndex: 0, hidden: true });
  const copy = el('button', { type: 'button', hidden: true, onclick: () => {
    navigator.clipboard?.writeText(output.textContent)
      .then(() => { status.textContent = 'Relevé copié : collez-le dans la conversation.'; })
      .catch(() => { status.textContent = 'Copie impossible ici : sélectionnez le texte du relevé.'; });
  } }, 'Copier le relevé');
  const run = el('button', { type: 'button', className: 'primary', onclick: () => {
    try {
      const start = performance.now();
      const story = currentStory();
      const spent = Math.round(performance.now() - start);
      output.textContent = `${storySurveyText(story, { version: APP_VERSION })}\nCalculé en ${spent} ms.`;
      output.hidden = false;
      copy.hidden = false;
      status.textContent = 'Relevé fait sur cet appareil. Rien n\'a été enregistré ni envoyé.';
    } catch (error) {
      status.textContent = `Relevé impossible : ${error.message}`;
    }
  } }, 'Relever mon récit');
  return el('section', { 'aria-labelledby': 'life-survey' },
    el('h2', { id: 'life-survey' }, 'Votre récit, mesuré ici'),
    el('p', { className: 'note' }, 'Pour régler ce que le Récit raconte en grand : combien de fils de chaque sorte, le plus long, et les faits de chaque année. Des nombres seulement ; ni titre, ni nom.'),
    el('div', { className: 'field-row' }, run, copy),
    status, output);
}

/** S107 (premier temps) : les valeurs des onze trophées, pour fixer les seuils sur la vraie collection. Rien d'enregistré. */
function trophySection() {
  const status = el('p', { role: 'status', className: 'note' });
  const output = el('pre', { className: 'survey-text', tabIndex: 0, hidden: true });
  let text = '';
  const copy = el('button', { type: 'button', hidden: true, onclick: () => {
    navigator.clipboard?.writeText(text)
      .then(() => { status.textContent = 'Relevé copié : collez-le dans la conversation.'; })
      .catch(() => { status.textContent = 'Copie impossible ici : sélectionnez le texte du relevé.'; });
  } }, 'Copier le relevé');
  const run = el('button', { type: 'button', className: 'primary', onclick: () => {
    try {
      const items = getItems();
      const totals = getSeriesTotals();
      text = trophySurveyText(progress(items, totals), gaps(items, totals), { own: getLibrary()?.proprietaire === getUser()?.uid, version: APP_VERSION });
      output.textContent = text;
      output.hidden = false;
      copy.hidden = false;
      status.textContent = 'Relevé fait sur cet appareil. Rien n\'a été enregistré ni envoyé.';
    } catch (error) {
      status.textContent = `Relevé impossible : ${error.message}`;
    }
  } }, 'Relever mes trophées');
  return el('section', { 'aria-labelledby': 'trophy-survey' },
    el('h2', { id: 'trophy-survey' }, 'Vos trophées, mesurés ici'),
    el('p', { className: 'note' }, 'Pour fixer les seuils des trophées avant de les montrer : ce que compte chacun dans la bibliothèque affichée, et ce qui ne pourra pas compter (champ absent ou déduit). Des nombres seulement ; ni titre, ni auteurice, ni genre.'),
    el('div', { className: 'field-row' }, run, copy),
    status, output);
}

/** Le gardien, premier temps (docs/brief-gardien.md) : ce que la collection lui donnerait. Rien d'enregistré. */
function guardianSection() {
  const status = el('p', { role: 'status', className: 'note' });
  const output = el('pre', { className: 'survey-text', tabIndex: 0, hidden: true });
  const copy = el('button', { type: 'button', hidden: true, onclick: () => {
    navigator.clipboard?.writeText(output.textContent)
      .then(() => { status.textContent = 'Relevé copié : collez-le dans la conversation.'; })
      .catch(() => { status.textContent = 'Copie impossible ici : sélectionnez le texte du relevé.'; });
  } }, 'Copier le relevé');
  const run = el('button', { type: 'button', className: 'primary', onclick: () => {
    try {
      const start = performance.now();
      const main = getLibrary()?.id === mainLibraryId(getUser()?.uid) && getLibraryReader().id === '';
      const text = guardianSurveyText(getItems(), { main, version: APP_VERSION });
      output.textContent = `${text}\nCalculé en ${Math.round(performance.now() - start)} ms.`;
      output.hidden = false;
      copy.hidden = false;
      status.textContent = 'Relevé fait sur cet appareil. Rien n\'a été enregistré ni envoyé.';
    } catch (error) {
      status.textContent = `Relevé impossible : ${error.message}`;
    }
  } }, 'Relever mon gardien');
  return el('section', { 'aria-labelledby': 'guardian-survey' },
    el('h2', { id: 'guardian-survey' }, 'Votre gardien, mesuré ici'),
    el('p', { className: 'note' }, 'Un petit gardien veillera sur vos livres. Pour régler ce qui lui donne sa forme et son caractère, avant de le dessiner : vos goûts, vos rayons et vos lectures terminées. Des nombres, des noms de goûts (« la fantasy ») et les mots qui les font reconnaître, pris dans une liste fixe (« cyberpunk », « cthulhu ») ; ni titre, ni auteurice.'),
    el('div', { className: 'field-row' }, run, copy),
    status, output);
}

export function renderSourcesTest(root) {
  const input = el('input', { id: 'source-query', type: 'search', autocomplete: 'off', placeholder: 'ISBN, ou titre et auteurice' });
  const status = el('p', { role: 'status' });
  const results = el('div');
  const form = el('form', {},
    el('div', { className: 'field' },
      el('label', { htmlFor: 'source-query' }, 'ISBN ou recherche'),
      el('div', { className: 'field-row' }, input, el('button', { className: 'primary' }, 'Interroger'))));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const code = parseCode(text);
    const isCode = Boolean(code);
    if (/^[\d\s-]{9,}X?$/i.test(text) && !code) {
      status.textContent = 'Ce numéro n\'est ni un ISBN ni un code-barres valide (clé de contrôle).';
      return;
    }
    status.textContent = isCode ? `Recherche du code ${code.isbn13 ?? code.code}…` : `Recherche de « ${text} »…`;
    results.replaceChildren();
    const keys = currentKeys();
    const sources = isCode ? sourcesForCode(code.kind, keys) : activeSources(keys);
    const outcomes = await Promise.all(sources.map((source) => runSource(source, text, isCode, keys)));
    status.textContent = 'Terminé. Rien n\'a été ajouté à la bibliothèque.';
    results.replaceChildren(...outcomes.map(sourceSection));
  });

  root.replaceChildren(
    el('h1', {}, 'Essai des sources'),
    el('p', { className: 'note' }, 'Outil de mise au point : affiche ce que chaque source renvoie (livres par ISBN, disques par EAN), sans fusion ni enregistrement.'),
    form, status, results, manualSection(), surveySection(root), lifeSection(), trophySection(), guardianSection());
}
