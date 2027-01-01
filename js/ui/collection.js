// Collection : recherche, filtres, choix de la vue et du rangement, fiche.
// Le rendu est confié à l'une des trois vues (étagère, mur, liste).

import { titleWithTome } from '../issues.js';
import { localDay } from '../day.js';
import { isOnShelf } from '../finds.js';
import { backupReminder, lastBackupDay } from '../backup.js';
import { activeLoans, loanDuration } from '../family.js';
import { addDays, dueBorrows, dueText } from '../borrow.js';
import { deliveryText, isLate } from '../orders.js';
import { ARRANGEMENT_LABELS, LIST_COLUMNS, VIEW_LABELS, arrangeItems } from '../arrangement.js';
import { leatherFromCover } from '../cover-color.js';
import { foldAll, rayonKey, shelfKey, toggleFold } from '../folding.js';
import { syncFolds } from './fold-view.js';
import { categoryOf, RAYON_LABELS, knownCategories } from '../catalog.js';
import { POSSESSION_LABELS, READING_LABELS, RPG_STATE_LABELS, SUPPORT_LABELS } from '../schema.js';
import { NO_GENRE, NO_PLACE, SEARCH_NAME_MAX, MAX_SAVED_SEARCHES, knownEditions, knownGenres, knownPlaces, knownPublishers, knownStyles, knownTags, searchExamples, searchItems, searchPassages, searchTexts, stateWithin, suggestQuery } from '../search.js';
import { candidatesFor } from '../next-read.js';
import { NOW_LABELS, activitiesNow, canSwap, cardsNow, drawFor, kindsFor, swapPick } from '../now.js';
import { replace as replaceExpedition, settle as settleExpeditions } from '../expeditions.js';
import { kindsHere } from './trophy-watch.js';
import { pilesKnown, pilesNow } from '../background-search.js';
import { COLLATION_LATER, collationInvite } from '../piles.js';
import { placesKey } from '../places.js';
import { reservedPlaces, wishlistTome } from '../series.js';
import { sortItems } from '../order.js';
import { createColorLookup } from '../spine.js';
import { STYLE_LABELS, intoSalles, salleOf, themeOf, viewOf, withView } from '../style.js';
import { addItems, canEditLibrary, getUnreadable, getAllLibrariesItems, getBorrowedFromFriends, getCircle, memberProfile, ownerOf, setRequestState, getExpeditions, getIslandPlaces, saveIslandPlaces, getItems, getUpkeep, getLibraries, getLibrary, getRequests, getSeriesTotals, getSettings, getSync, saveExpeditions, getUser, putItems, requestKey, saveSettings, selectLibrary, subscribe } from '../store.js';
import { mainLibraryId } from '../libraries.js';
import { nameHref, namesMatching, rolesText } from '../names.js';
import { volumeHref, volumeOf } from '../volume-link.js';
import { cameFromScreen, createLayer, dropStep, onUserBack, openLayers, pushStep, replaceStep, setLeaveGuard } from './back-stack.js';
import { lastBackups } from './backup-panel.js';
import { createBulkBar } from './bulk-bar.js';
import { el, icon } from './dom.js';
import { emptyPlace } from './empty.js';
import { showChanges } from './marks.js';
import { ask, dropQuestion } from './question.js';
import { renderList } from './list-view.js';
import { closeQuickMenu, openQuickMenu } from './quick-menu.js';
import { queueScanSearch } from './scan.js';
import { createPassage } from './leaf.js';
import { adoptRecord, renderRecord, settleRecord } from './record.js';
import { companionsKey } from '../companions.js';
import { editionsKey } from '../work.js';
import { countOf } from '../words.js';
import { mountMenuButton } from './home-menu.js';
import { createSheet } from './sheet.js';
import { renderCatalogue } from './catalogue-view.js';
import { renderShelves, shelfStrip } from './shelf-view.js';
import { offerUndo, offerUndoAdd } from './undo.js';
import { createTaking, shelfGestures } from './take.js';
import { calm } from './gesture.js';
import { canTransition, formatDay, nameVisible, plural, withTransition } from './view-helpers.js';
import { renderWall } from './wall-view.js';
import { followArchipelago, leaveArchipelago, renderArchipelago, revealOnMap } from './archipelago-view.js';
import { showcaseLink } from './showcase.js';

const PASSAGES = 12; // phrases montrées d'abord, par endroit (S194)

// S49 : peu de choix fixes → pastilles (boutons radio) ; choix tirés des volumes (dynamic) → liste.
const FILTERS = [
  { name: 'rayon', label: 'Rayon', options: RAYON_LABELS, initial: '' }, // S27
  { name: 'type', label: 'Catégorie', options: {}, initial: '', dynamic: (items) => knownCategories(items) },
  // S33 (R1) : par défaut, ce qui est à la maison — possédés et emprunts pas encore rendus.
  { name: 'possession', label: 'Possession', options: { chez_moi: 'Chez moi', ...POSSESSION_LABELS }, initial: 'chez_moi' },
  { name: 'support', label: 'Support', options: SUPPORT_LABELS, initial: '' },
  { name: 'statut', label: 'Statut', options: READING_LABELS, initial: '' }, // à lire, en cours, lu (vu, joué : S27)
  { name: 'jdr', label: 'États JdR', options: { ...RPG_STATE_LABELS, jamais: 'Ni mené ni joué' }, initial: '' },
  { name: 'pret', label: 'Prêt', options: { oui: 'Prêtés', non: 'Non prêtés' }, initial: '' },
  { name: 'emprunt', label: 'Emprunts', options: { chez_moi: 'Chez moi', a_rendre: 'À rendre', rendu: 'Rendus' }, initial: '' }, // S29, médiathèque
  { name: 'ecoute', label: 'Écoute', options: { prefere: 'Préférés', recent: 'Écoutés depuis 30 jours' }, initial: '' }, // S26, disques
  { name: 'note', label: 'Ma note', options: { 5: '5 étoiles', 4: '4 et plus', 3: '3 et plus', sans: 'Sans note' }, initial: '' },
  // Choix tirés des volumes (refreshDynamicFilters).
  { name: 'etiquette', label: 'Étiquette', options: {}, initial: '', dynamic: (items) => knownTags(items) },
  { name: 'emplacement', label: 'Emplacement', options: {}, initial: '', dynamic: (items) => [...knownPlaces(items), NO_PLACE] },
  { name: 'genre', label: 'Genre', options: {}, initial: '', dynamic: (items) => [...knownGenres(items), NO_GENRE] },
  { name: 'style', label: 'Style', options: {}, initial: '', dynamic: (items) => knownStyles(items) }, // S118
  { name: 'editeur', label: 'Éditeur ou label', options: {}, initial: '', dynamic: (items) => knownPublishers(items) },
  { name: 'edition', label: 'Édition', options: {}, initial: '', dynamic: (items) => knownEditions(items) }, // 2026-12-21
];

/** Champ d'un filtre, intitulé compris. */
const filterBox = (form, name) => form.querySelector(`[data-filter="${name}"]`);

const filtersOf = new WeakMap(); // formulaire → volumes dont ses choix sont tirés (S86)

/** Remet les choix d'un filtre tiré des volumes, en gardant la valeur choisie si elle existe encore. */
function refreshDynamicFilters(form, items) {
  if (filtersOf.get(form) === items) return;
  filtersOf.set(form, items);
  for (const { name, dynamic } of FILTERS) {
    if (!dynamic) continue;
    const select = form.elements[name];
    const values = dynamic(items);
    const current = select.value;
    const wanted = ['', ...values];
    if ([...select.options].map(({ value }) => value).join('\u0000') === wanted.join('\u0000')) continue;
    select.replaceChildren(el('option', { value: '' }, 'Tous'), ...values.map((value) => el('option', { value }, value)));
    select.value = values.includes(current) ? current : '';
    filterBox(form, name).hidden = values.length === (name === 'emplacement' || name === 'genre' || name === 'type' ? 1 : 0);
  }
}

const chipCounts = new WeakMap(); // volumes → { 'filtre=valeur': nombre } (S86) : une lettre tapée ne recompte rien

function chipCount(items, name, value) {
  const counts = chipCounts.get(items) ?? new Map();
  chipCounts.set(items, counts);
  const key = `${localDay()} ${name}=${value}`; // « À rendre » et « Écoutés depuis 30 jours » changent avec le jour
  if (!counts.has(key)) counts.set(key, searchItems(items, { [name]: value }).length);
  return counts.get(key);
}

/**
 * S49 : une pastille sans aucun volume est cachée, et un filtre dont aucun choix ne départage la bibliothèque aussi (pas de
 * « Cassette » ni de « Prêt » inutiles) ; un choix posé reste visible. « Possession » reste toujours, elle dit ce qui est montré.
 */
function refreshChips(form, items) {
  for (const { name, options, dynamic } of FILTERS) {
    if (dynamic) continue;
    let useful = name === 'possession';
    for (const value of Object.keys(options)) {
      const input = form.querySelector(`input[name="${name}"][value="${value}"]`);
      const count = chipCount(items, name, value);
      input.closest('label').hidden = !count && !input.checked;
      useful ||= input.checked || (count > 0 && count < items.length);
    }
    filterBox(form, name).hidden = !useful;
  }
}

// Raccourcis : une combinaison de filtres en un geste ; appuyer de nouveau revient aux filtres par défaut.
const SHORTCUTS = [
  // S49 : le rappel des emprunts à rendre ; ses dates et ses titres s'affichent quand il est choisi.
  { label: 'À rendre', values: { possession: '', emprunt: 'a_rendre' }, onlyIfAny: true, alert: true },
  { label: 'Pile à lire', values: { possession: 'chez_moi', statut: 'pile' } },
  { label: 'En cours', values: { possession: '', statut: 'en_cours' } },
  // S84 (revue n° 3, F1) : Wishlist, Attendus et Médiathèque ne sont sur la ligne que s'ils signalent quelque chose (ou
  // choisis) ; sinon, le filtre Possession, ou leur nom tapé dans la recherche (stateView).
  { label: 'Wishlist', values: { possession: 'wishlist' }, onlyIfAlert: true },
  // S57 : commandés, pas encore arrivés ; point rouge si une livraison annoncée est passée.
  { label: 'Attendus', values: { possession: 'attendu' }, onlyIfAlert: true },
  { label: 'Prêtés', values: { possession: '', pret: 'oui' }, onlyIfAny: true }, // S33 (R10) : caché à zéro, comme Médiathèque
  // S29 : emprunts à la médiathèque encore à la maison ; le raccourci n'apparaît qu'avec des emprunts.
  // S33 (R1) : tous les emprunts, chez soi et rendus (lus sur place compris) ; ceux de la maison sont aussi sur l'étagère.
  { label: 'Médiathèque', values: { possession: 'emprunte' }, onlyIfAlert: true },
];

const attemptedCovers = new Set(); // évite de redemander une couverture illisible

/** Calcule et enregistre les teintes manquantes ; la vue se redessine à la synchronisation. */
async function computeMissingColors() {
  const pending = getItems().filter(({ meta, dos }) => (
    meta.couvertureUrl && !dos?.couleur && !attemptedCovers.has(meta.couvertureUrl)));
  const colors = new Map();
  for (const { id, meta } of pending) {
    attemptedCovers.add(meta.couvertureUrl);
    const color = await leatherFromCover(meta.couvertureUrl);
    if (color) colors.set(id, color);
  }
  if (!colors.size || !canEditLibrary()) return;
  // Relecture : la collection a pu changer pendant le chargement des images.
  putItems(getItems()
    .filter(({ id }) => colors.has(id))
    .map((item) => ({ ...item, dos: { ...item.dos, couleur: colors.get(item.id) } })));
}

/** Couleur CSS → #rrggbb, en lisant les variables de cuir du thème. */
const hexCache = new Map();
export function toHex(color) { // S89 : exportée pour la scène « Ranger »
  const name = color.match(/^var\((--[\w-]+)\)$/)?.[1];
  if (!name) return color;
  const key = `${document.documentElement.dataset.style} ${name}`; // les toiles changent avec le style (S68)
  if (!hexCache.has(key)) {
    hexCache.set(key, getComputedStyle(document.documentElement).getPropertyValue(name).trim());
  }
  return hexCache.get(key);
}

const filterField = ({ name, label, options, initial, dynamic }) => (dynamic
  ? el('label', { 'data-filter': name }, label, el('select', { name }, el('option', { value: '' }, 'Tous')))
  : el('fieldset', { 'data-filter': name }, el('legend', {}, label),
    el('div', { className: 'filter-chips' }, ...[['', 'Tous'], ...Object.entries(options)].map(([value, text]) => el('label', { className: 'filter-chip' },
      el('input', { type: 'radio', name, value, defaultChecked: value === initial }), el('span', {}, text))))));

const choiceGroup = (label, setting, labels) => el('div', { className: 'choices segmented', role: 'group', 'aria-label': label },
  ...Object.entries(labels).map(([value, text]) => el('button', {
    type: 'button',
    'data-setting': setting,
    'data-value': value,
    onclick: () => saveSettings(setting === 'vue' ? withView(getSettings(), value) : { ...getSettings(), [setting]: value }),
  }, text)));

const phoneQuery = matchMedia('(max-width: 40rem)');
const wideQuery = matchMedia('(min-width: 64rem)');

/**
 * S43 (revue design n° 5, D31) : chaque groupe d'« Affichage » porte un intitulé visible sur téléphone
 * (« RANGER PAR », « VUE », « TABLETTES »), qui le nomme aussi pour les lecteurs d'écran.
 */
function choiceField(label, setting, labels) {
  const id = `choice-${setting}`;
  const group = choiceGroup(label, setting, labels);
  group.removeAttribute('aria-label');
  group.setAttribute('aria-labelledby', id);
  return el('div', { className: 'view-choice', 'data-choice': setting }, el('span', { className: 'view-label', id }, label), group);
}

/** Collection vide (S20) : le premier geste est de scanner ; import et jeu fictif en second. */
function emptyCollection() {
  const editable = canEditLibrary();
  return emptyPlace('Les rayonnages attendent leur premier volume.', { label: 'Volumes', className: 'empty-collection' },
    editable ? el('p', {}, el('a', { className: 'button primary', href: '#/scanner' }, 'Ajouter un premier livre')) : '',
    editable ? el('p', { className: 'note' }, 'Code-barres, titre, ou PDF. Vous avez déjà une liste ? ',
      el('a', { href: '#/reglages?ouvrir=tableur' }, 'Importer un tableur'), ' ou ', el('a', { href: '#/reglages?ouvrir=sauvegarde' }, 'une sauvegarde'), '.') : el('p', { className: 'note' }, 'Cette bibliothèque est encore vide.'),
    editable ? el('p', { className: 'note' }, 'Pour essayer sans rien saisir : ', el('a', { href: '#/reglages?ouvrir=fictif' }, 'jeu fictif'), '.') : '');
}

/**
 * S83 (revue d'expérience n° 3, F6) : volumes tout juste ajoutés par le Scanner, ouverts en sélection pour les ranger
 * d'un coup (emplacement, étiquette, statut…) par la barre des actions groupées. possession : celle de l'ajout.
 */
let pickToStart = null;
export function queueCollectionPick(ids, possession = 'possede') {
  pickToStart = { ids, possession };
}

/** Nom cherché depuis un autre écran (S67, carte culturelle) : posé seul, sans les filtres laissés la dernière fois. vue : celle à prendre (S126), sinon la vue courante. */
let searchToRun = null;
export function queueCollectionSearch(text, vue = null) {
  searchToRun = { text, vue };
}

/**
 * S44 (revue UX n° 6, C4) : recherche, filtres, tri, piles dépliées et défilement, gardés en mémoire quand on change
 * d'écran ; un passage au Scanner ne fait plus tout recommencer. Oubliés au rechargement ou en changeant de bibliothèque.
 */
const MARKERS = '.spine[data-id], .tile[data-id], .row-title[data-id], .notice[data-id]'; // un volume, dans chacune des vues
let kept = null; // { library, fields, expanded, sort, scrollY }

/**
 * S44 (C3) : la fiche ouverte est une étape de l'historique ; le geste Retour d'Android la ferme sans quitter l'écran.
 * S191 : elle a aussi son adresse (js/volume-link.js) et son titre dans l'onglet.
 * S45 : par back-stack.js, comme les autres couches ; ficheCouche retient combien de couches étaient ouvertes dessous.
 */
const recordInHistory = () => history.state?.fiche ?? null;
function noteRecord(id) {
  if (id && recordInHistory()) replaceStep({ ...history.state, fiche: id }, volumeHref(id));
  else if (id) pushStep({ fiche: id, ficheCouche: openLayers() }, volumeHref(id));
  else if (recordInHistory()) dropStep(history.state.ficheCouche ?? 0);
}

/**
 * Pose la valeur d'un champ. S84 : un groupe de boutons radio (RadioNodeList) ignore « value = '' » dans Chrome : « Tout »
 * (possession vide) n'était jamais coché, et « En cours », « Prêtés », « Tout montrer » gardaient « Chez moi ».
 */
function setControl(control, value) {
  if (control instanceof RadioNodeList) for (const radio of control) radio.checked = radio.value === value;
  else control.value = value;
}

/** Retourne la fonction qui détache la vue du store. */
export function renderCollection(root) {
  // Champ de recherche hors du formulaire, rattaché par l'attribut form (S25) : seul lui reste collé en haut
  // de l'écran sur téléphone, sans emporter la barre d'outils.
  const queryInput = el('input', { type: 'search', name: 'query', placeholder: 'Titre, auteurice, gamme', 'aria-label': 'Rechercher' });
  const countOutput = el('output', { name: 'count' });
  for (const control of [queryInput, countOutput]) control.setAttribute('form', 'collection-search'); // propriété en lecture seule
  // Sélection de plusieurs volumes pour une action groupée (S28).
  const pickToggle = el('button', { type: 'button', className: 'link pick-toggle', title: 'Ou tirer un volume, maintenir l\'appui, Ctrl+clic, Maj+clic' }, 'Prendre en main');
  // S84 (revue n° 3, F3) : champ vide et touché, quelques recherches prises dans la collection, et ce que « - » veut dire.
  const searchHints = el('p', { className: 'search-hints', id: 'search-hints', hidden: true });
  queryInput.setAttribute('aria-describedby', searchHints.id);
  const searchLine = el('div', { className: 'search-line', role: 'search' }, icon('search'), queryInput, countOutput, pickToggle, searchHints);
  // S49 : sur téléphone, « Affichage » et « Filtres » sont deux icônes au bout de la recherche ; chacune ouvre une feuille.
  const displayToggle = el('button', { type: 'button', className: 'display-toggle', 'aria-haspopup': 'dialog', onclick: () => showDisplay(phoneQuery.matches || form.querySelector('.view-bar').hidden) });
  const filterCount = el('span', { className: 'filter-count', 'aria-hidden': 'true' });
  const filtersToggle = el('button', {
    type: 'button', className: 'filters-toggle', 'aria-expanded': 'false', 'aria-controls': 'filters-panel', onclick: () => showFilters(!filtersOpen),
  }, icon('filter'), el('span', { className: 'filters-word' }, 'Filtres'), filterCount);
  const showFound = el('button', { type: 'button', className: 'primary', onclick: () => filtersSheet.toggle(false) });
  const filtersPanel = el('div', { id: 'filters-panel', className: 'filters-panel', hidden: true },
    el('div', { className: 'filters' }, ...FILTERS.filter(({ dynamic }) => !dynamic).map(filterField)),
    el('div', { className: 'filters filter-lists' }, ...FILTERS.filter(({ dynamic }) => dynamic).map(filterField)),
    el('div', { className: 'filters-end' },
      el('button', { type: 'button', className: 'pin-tag', hidden: true }, 'Épingler'),
      el('button', { type: 'reset' }, 'Réinitialiser')));
  const displaySheet = createSheet('Affichage', { onClose: () => displayLayer.sync(false) });
  const filtersSheet = createSheet('Filtres', { onClose: () => showFilters(false), footer: el('div', { className: 'sheet-foot' }, showFound) });
  const menuButton = el('button', { type: 'button', className: 'menu-button' }); // S116 : sur téléphone, l'en-tête cède la place à la recherche
  const stopMenuButton = mountMenuButton(menuButton);
  const circleLink = el('a', { className: 'shortcut-link', href: '#/cercle' }); // S82
  const keepSearch = el('button', { type: 'button', className: 'keep-search', hidden: true, 'aria-controls': 'save-search' }); // S72
  const form = el('form', { id: 'collection-search', className: 'search', 'aria-label': 'Affichage et filtres' },
    el('div', { className: 'view-bar' },
      choiceField('Ranger par', 'rangement', ARRANGEMENT_LABELS),
      choiceField('Vue', 'vue', VIEW_LABELS),
      choiceField('Tablettes', 'meuble', { continues: 'Continues', separees: 'Séparées' }),
      choiceField('Taille', 'murTaille', { petite: 'Petite', moyenne: 'Moyenne', grande: 'Grande' }),
      choiceField('Style', 'style', STYLE_LABELS)), // S68 : téléphone ; sur grand écran, dans les Réglages
    el('div', { className: 'choices shortcuts', role: 'group', 'aria-label': 'Raccourcis' },
      menuButton,
      circleLink, // S84 : ici seulement avec une invitation reçue ; sinon dans le menu
      keepSearch,
      ...SHORTCUTS.map(({ label }, index) => el('button', { type: 'button', 'data-shortcut': String(index) }, label)),
      el('span', { className: 'saved-searches', style: 'display: contents' }), // recherches gardées (S72)
      el('span', { className: 'pinned-tags', style: 'display: contents' }), // étiquettes épinglées (S26)
      el('button', { type: 'button', 'data-next': '', 'aria-expanded': 'false', 'aria-controls': 'next-read' }, 'Et maintenant ?')),
    // S39 (revue design n° 3, D1) : « Tout replier / déplier » sur la ligne des filtres, plus sur une ligne à eux.
    el('div', { className: 'filters-line' },
      filtersToggle, filtersPanel, el('div', { className: 'fold-slot' })),
    displaySheet.node, filtersSheet.node);
  /**
   * Téléphone (S49) : les deux boutons sur la ligne de recherche, les réglages et les filtres dans leur feuille.
   * Grand écran : réglages toujours visibles, filtres dépliés sous leur bouton. Les nœuds changent seulement de place.
   */
  function placeForScreen() {
    const phone = phoneQuery.matches;
    const bar = form.querySelector('.view-bar');
    const line = form.querySelector('.filters-line');
    const slot = form.querySelector('.fold-slot');
    if (phone) {
      searchLine.append(displayToggle, filtersToggle);
      displaySheet.body.append(bar);
      bar.append(slot);
      filtersSheet.body.append(filtersPanel);
      filtersToggle.setAttribute('aria-haspopup', 'dialog');
    } else {
      // S84 (revue n° 3, F1) : grand écran aussi, les réglages d'affichage derrière leur bouton, dépliés sous la ligne.
      line.append(displayToggle, filtersToggle, bar, filtersPanel, slot);
      bar.id = 'display-panel';
      bar.hidden = true;
      displayToggle.setAttribute('aria-controls', bar.id);
      displayToggle.setAttribute('aria-expanded', 'false');
      displayToggle.removeAttribute('aria-haspopup');
      filtersToggle.removeAttribute('aria-haspopup');
    }
    if (phone) {
      displayToggle.setAttribute('aria-haspopup', 'dialog');
      bar.hidden = false;
      displayToggle.removeAttribute('aria-expanded');
    }
    filtersPanel.hidden = !phone; // dans la feuille, c'est elle qui se ferme
  }
  placeForScreen();
  const onScreenChange = () => { // téléphone tourné, fenêtre redimensionnée : les panneaux se ferment avant de déménager
    showDisplay(false);
    showFilters(false);
    placeForScreen();
    if (recordItem && record.dataset.mode !== 'edit') { // S140 : la fiche du téléphone a sa propre composition
      recordItem = null;
      select(selectedId);
    }
  };
  phoneQuery.addEventListener('change', onScreenChange);
  const onWideChange = () => { // S137 : fiche et table ne sont pas composées de même sur grand écran
    if (record.dataset.mode !== 'edit') recordItem = null;
    update();
  };
  wideQuery.addEventListener('change', onWideChange);
  const reminder = el('p', { className: 'loan-reminder', role: 'status', hidden: true });
  const backupNote = el('p', { className: 'loan-reminder backup-note', hidden: true }); // S74
  const readOnlyNote = el('p', { className: 'loan-reminder read-only-note', hidden: true }); // S84 (F10)
  const unreadableNote = el('p', { className: 'loan-reminder unreadable-note', role: 'status', hidden: true }); // S193
  const collationNote = el('p', { className: 'loan-reminder collation-note', hidden: true }); // S140
  const nextRead = el('section', { id: 'next-read', className: 'next-read', hidden: true, 'aria-labelledby': 'next-read-title' });
  const saveForm = el('form', { id: 'save-search', className: 'save-search', hidden: true });
  const lost = el('p', { className: 'search-elsewhere', role: 'status', hidden: true }); // S191 : l'adresse d'un volume introuvable
  const elsewhere = el('p', { className: 'search-elsewhere', hidden: true }); // S44 : résultats hors de « Chez moi »
  const content = el('div', { tabIndex: -1, 'data-skip-target': '' }); // cible de « Aller au contenu »
  const record = el('section', { id: 'record', className: 'record', hidden: true, 'aria-label': 'Fiche', 'aria-live': 'polite' });

  let picking = null; // ids sélectionnés en mode sélection (S28), sinon null
  let found = [];
  let beyond = []; // S172, S194 : trouvés seulement par vos notes, un résumé ou un texte gardé : [{ nom, lieu, hits: [{ item, parts }] }]
  let allHits = null; // recherche dont on a demandé toutes les phrases
  const beyondCount = () => beyond.reduce((sum, { hits }) => sum + hits.length, 0);
  const textHits = el('section', { className: 'text-hits', hidden: true, 'aria-label': 'Trouvé dans les notes, les résumés ou les textes gardés' });
  const bulk = createBulkBar({
    getSelected: () => heldItems(),
    getVisible: () => found,
    onSelectAll: () => {
      for (const { id } of found) picking.add(id);
      markPicked();
    },
    onDone: (place = null) => setPicking(false, [], { place }),
    hand: {
      styleOf: () => getSettings().style,
      colorOf: (item) => colorOf(item),
      placeOf: (id) => content.querySelector(`[data-id="${CSS.escape(id)}"]`),
      onReturn: (id) => { if (!staleClick()) togglePick(id); }, // S160 : le volume part de sous le doigt ; levé pendant le trajet, le clic tombait sur sa copie en main et la reposait
    },
  });
  root.replaceChildren(el('h1', { className: 'visually-hidden' }, 'Collection'), searchLine, form, saveForm, readOnlyNote, unreadableNote, backupNote, collationNote, reminder, nextRead, lost, elsewhere, content, textHits, record, bulk.node);

  /** En mode sélection, chaque dos, couverture ou titre devient une case à cocher. */
  function markPicked() {
    if (!picking) return;
    for (const marker of content.querySelectorAll('[data-id]')) {
      marker.removeAttribute('aria-expanded');
      marker.removeAttribute('aria-controls');
      marker.setAttribute('aria-pressed', String(picking.has(marker.dataset.id)));
    }
    bulk.refresh();
    bulk.hand.show(heldItems(), comesFrom);
    comesFrom = null;
  }
  /** Les volumes en main, dans l'ordre où on les a pris : celui du florilège (S159). */
  function heldItems() {
    if (!picking?.size) return [];
    const held = new Map(getItems().filter(({ id }) => picking.has(id)).map((item) => [item.id, item]));
    return [...picking].map((id) => held.get(id)).filter(Boolean);
  }
  let comesFrom = null; // rectangle d'où vient le prochain volume pris, s'il vient de sa fiche

  /** Entre en mode sélection (ids déjà cochés) ou en sort ; focus : rendre le focus au bouton ou à la barre. */
  function setPicking(on, ids = [], { focus = true, place = null } = {}) {
    const away = !on && picking ? bulk.hand.lift() : null; // place : le lieu où on les pose ; sans lui, chacun retourne à la sienne
    grip = null;
    picking = on ? new Set(ids) : null;
    if (!on) bulk.reset();
    lastPicked = ids.at(-1) ?? null;
    pickToggle.hidden = on; // « Terminer » est dans la barre de sélection
    root.classList.toggle('picking', on);
    document.documentElement.classList.toggle('is-holding', on);
    bulk.node.hidden = !on;
    if (on) select(null);
    pickLayer.sync(on); // S45 : Retour termine la sélection
    update();
    away?.(place);
    if (!focus) return;
    if (on) (bulk.node.querySelector('.place') ?? bulk.node.querySelector('.bulk-close')).focus();
    else if (pickToggle.offsetParent) pickToggle.focus(); // téléphone : bouton absent, pas de focus sur la recherche (clavier)
  }
  pickToggle.addEventListener('click', () => setPicking(!picking));
  // S45 : Retour ferme d'abord ce qui est ouvert — sélection, « Affichage », « Filtres » (la fiche : noteRecord).
  const pickLayer = createLayer(() => setPicking(false));
  const displayLayer = createLayer(() => showDisplay(false));
  const filtersLayer = createLayer(() => showFilters(false));
  function showDisplay(open) {
    if (phoneQuery.matches) displaySheet.toggle(open);
    else {
      form.querySelector('.view-bar').hidden = !open;
      displayToggle.setAttribute('aria-expanded', String(open));
      if (open) showFilters(false); // un seul panneau déplié à la fois
    }
    displayLayer.sync(open);
  }
  let filtersOpen = false;
  function showFilters(open) {
    if (open === filtersOpen) return;
    filtersOpen = open;
    filtersToggle.setAttribute('aria-expanded', String(open));
    if (open && !phoneQuery.matches && !form.querySelector('.view-bar').hidden) showDisplay(false);
    if (phoneQuery.matches || filtersSheet.node.open) filtersSheet.toggle(open);
    else filtersPanel.hidden = !open;
    filtersLayer.sync(open);
  }

  // Appui maintenu, Ctrl+clic, Maj+clic (S28) : la sélection commence sans passer par le bouton.
  let lastPicked = null; // dernier volume coché ou décoché, point de départ d'une plage
  const pickables = () => [...content.querySelectorAll(MARKERS)];

  /** Coche ou décoche un volume ; la sélection vide referme le mode. */
  /** « Prendre en main » dans la fiche (S159) : elle se referme, le volume vient de sa couverture. */
  function takeFromRecord(id) {
    comesFrom = record.querySelector('.record-cover')?.getBoundingClientRect() ?? null;
    if (picking) togglePick(id);
    else setPicking(true, [id]);
  }
  function togglePick(id) {
    if (!picking) {
      setPicking(true, [id], { focus: false });
      return;
    }
    if (picking.has(id)) picking.delete(id);
    else picking.add(id);
    lastPicked = id;
    if (!picking.size) setPicking(false, [], { focus: false });
    else markPicked();
  }

  /** Coche tous les volumes affichés entre le dernier touché et celui-ci (ordre de l'écran). */
  function pickRange(id) {
    if (!picking || !lastPicked) {
      togglePick(id);
      return;
    }
    const ids = pickables().map((marker) => marker.dataset.id);
    const [from, to] = [ids.indexOf(lastPicked), ids.indexOf(id)].sort((a, b) => a - b);
    if (from < 0) {
      togglePick(id);
      return;
    }
    for (const rangeId of ids.slice(from, to + 1)) picking.add(rangeId);
    lastPicked = id;
    markPicked();
  }

  const HOLD_MS = 450; // durée de l'appui maintenu
  let hold = null; // { timer, x, y }
  let grip = null; // S159 : { pointer, x, y, id, taken, menu }, le doigt posé sur un volume, puis le geste qui l'emporte
  let swallowClick = false; // le clic qui suit un appui maintenu ne doit pas décocher
  /** S159 : le dos a été redessiné sous le doigt ; le clic arrive sur l'ancien, hors de la page, et reposerait le volume. */
  function staleClick() {
    const stale = swallowClick;
    swallowClick = false;
    return stale;
  }
  const cancelHold = () => {
    if (hold) clearTimeout(hold.timer);
    hold = null;
  };
  function longPress(marker) {
    cancelHold();
    swallowClick = true;
    navigator.vibrate?.(15);
    const { id } = marker.dataset;
    if (picking) { // des volumes en main : appui maintenu = tous ceux depuis le dernier touché ; doigt déplacé, celui-ci seulement
      if (grip) grip.range = id;
      else pickRange(id);
      return;
    }
    // Hors sélection : le volume vient en main. Doigt levé sur place, son menu rapide s'ouvre (statut, PDF, fiche) : une entrée choisie n'agit
    // que sur lui et le repose. Doigt déplacé, il le suit jusqu'à un lieu (S159).
    togglePick(id);
    if (grip) grip.menu = id;
    else openMenuFor(id);
  }
  function openMenuFor(id) {
    const anchor = pickables().find((candidate) => candidate.dataset.id === id); // l'étagère a été redessinée
    const item = getItems().find((candidate) => candidate.id === id);
    if (!anchor || !item) return;
    openQuickMenu(anchor, item, {
      onOpenRecord: (recordId) => select(recordId),
      onChoose: () => {
        if (picking?.size === 1 && picking.has(id)) setPicking(false, [], { focus: false });
      },
      hint: 'Touchez d\'autres volumes pour les prendre avec.',
    });
  }
  // S39 bis : enfoncement dès le contact du doigt (:active arrive en retard sur Android, le temps d'écarter un
  // défilement) ; levé au relâcher, à l'annulation (défilement) ou au glissé.
  let pressed = null;
  const release = () => {
    pressed?.classList.remove('is-pressed');
    pressed = null;
  };
  content.addEventListener('pointerdown', (event) => {
    swallowClick = false;
    cancelHold();
    release();
    const marker = event.button === 0 && event.target.closest(MARKERS);
    if (!marker) return;
    if (!marker.matches('.row-title, .notice')) {
      pressed = marker;
      marker.classList.add('is-pressed');
    }
    hold = { x: event.clientX, y: event.clientY, timer: setTimeout(() => { if (grip) grip.taken = true; longPress(marker); }, HOLD_MS) };
    grip = { pointer: event.pointerId, touch: event.pointerType === 'touch', x: event.clientX, y: event.clientY, id: marker.dataset.id, taken: false, menu: null };
    if (grip.touch) marker.addEventListener('touchmove', holdStill, { passive: false }); // redessiné sous le doigt, il ne remonte plus jusqu'à content
  });
  // S159 : les volumes en main suivent le doigt — après un appui maintenu, à la souris dès qu'on tire, ou repris depuis la main — jusqu'au
  // lieu où on les lâche. Ailleurs, ils restent en main.
  const holdStill = (event) => { if ((grip?.taken || bulk.hand.isCarried()) && event.cancelable) event.preventDefault(); }; // la page ne défile pas
  content.addEventListener('touchmove', holdStill, { passive: false });
  const canDrag = (marker) => !marker.closest('.isle-sea') && (picking || getSettings().style !== 'rayonnage'); // au Rayonnage, tirer un dos l'ouvre (S154)
  content.addEventListener('dragstart', (event) => { if (event.target.closest?.(MARKERS)) event.preventDefault(); });
  bulk.hand.node.addEventListener('dragstart', (event) => event.preventDefault());
  bulk.hand.node.addEventListener('pointerdown', (event) => {
    swallowClick = false;
    if (event.button === 0) grip = { pointer: event.pointerId, touch: event.pointerType === 'touch', x: event.clientX, y: event.clientY, id: null, taken: true, menu: null };
  });
  const onGripMove = (event) => {
    if (grip?.pointer !== event.pointerId) return;
    if (!bulk.hand.isCarried()) {
      if (Math.hypot(event.clientX - grip.x, event.clientY - grip.y) < 8) return;
      if (grip.range && !picking?.has(grip.range)) togglePick(grip.range);
      if (!grip.taken) {
        const marker = !grip.touch && markerFor(grip.id);
        if (!marker || !canDrag(marker)) { if (!grip.touch) grip = null; return; }
        cancelHold();
        release();
        const held = grip;
        if (!picking?.has(grip.id)) togglePick(grip.id);
        grip = { ...held, taken: true };
      }
      if (!grip) return;
      Object.assign(grip, { menu: null, range: null });
      document.documentElement.classList.add('is-carrying');
    }
    bulk.hand.carry(event.clientX, event.clientY);
    bulk.placeAt(event.clientX, event.clientY);
  };
  const onGripEnd = (event) => {
    if (grip?.pointer !== event.pointerId) return;
    const { menu, range } = grip;
    grip = null;
    if (!bulk.hand.isCarried()) {
      if (menu && event.type === 'pointerup') openMenuFor(menu);
      if (range && event.type === 'pointerup') pickRange(range);
      return;
    }
    document.documentElement.classList.remove('is-carrying');
    swallowNext();
    const place = event.type === 'pointerup' ? bulk.placeAt(event.clientX, event.clientY) : null;
    bulk.placeAt(-1, -1);
    if (place) bulk.drop(place);
    bulk.hand.release(); // posés : il n'y a plus rien à rendre à la main
  };
  /** Le clic qui suit un geste ne doit ni ouvrir ni reposer un volume. */
  function swallowNext() {
    const swallow = (click) => { click.stopPropagation(); click.preventDefault(); };
    window.addEventListener('click', swallow, { capture: true, once: true });
    swallowClick = true;
    setTimeout(() => { window.removeEventListener('click', swallow, true); swallowClick = false; }, 40);
  }
  window.addEventListener('pointermove', onGripMove);
  window.addEventListener('pointerup', onGripEnd);
  window.addEventListener('pointercancel', onGripEnd);
  content.addEventListener('pointermove', (event) => {
    if (hold && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 10) { // défilement
      cancelHold();
      release();
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    content.addEventListener(type, () => {
      cancelHold();
      release();
    });
  }
  // Phase de capture : passe avant le clic du volume (fiche ou case à cocher).
  content.addEventListener('click', (event) => {
    const marker = event.target.closest(MARKERS);
    if (!marker) return;
    if (swallowClick) {
      swallowClick = false;
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    if (!(event.ctrlKey || event.metaKey || event.shiftKey)) return;
    event.stopPropagation();
    event.preventDefault();
    if (event.shiftKey) pickRange(marker.dataset.id);
    else togglePick(marker.dataset.id);
  }, true);

  let selectedId = null;
  let recordItem = null; // volume affiché dans la fiche, pour ne la redessiner que s'il change
  let recordCompanions = ''; // … ou si sa série ou sa gamme change (S47)
  let colorOf = () => '';
  let shown = { items: null, vue: null, rangement: null, meuble: null, murTaille: null, theme: null, folds: null };
  const foldSignature = (keys) => keys.join('\n');
  const expanded = new Set(); // piles du mur dépliées
  const sort = { column: 'titre', descending: false };
  const isles = { zoom: null, left: 0, top: 0, trail: [], focus: null, tide: { mode: null, year: null } }; // S94 : l'archipel pendant la visite (rien n'est enregistré)

  // S111 : les places des îles telles que lues ; undefined tant que Firestore n'a pas répondu, null s'il n'y en a pas.
  const readPlaces = () => {
    const library = getLibrary()?.id;
    const stored = getIslandPlaces();
    return !library ? null : stored === undefined ? undefined : stored?.[library] ?? null;
  };
  let islandPlaces; // celles du dernier dessin, en texte : l'écho du serveur n'est pas un changement
  let viaHero = null; // S68 : volume ouvert depuis sa grande couverture ou la table, et non depuis sa place
  const markerFor = (id) => (viaHero === id && content.querySelector(`[data-hero="${CSS.escape(id)}"]`)) || content.querySelector(`[data-id="${CSS.escape(id)}"]`);

  const recordOptions = (item) => ({
    color: colorOf(item), colorOf: (other) => colorOf(other), onClose: close, steps: () => neighbours(item.id), onOpen: openCompanion, onBrowse: browse, onMap: showOnMap, shelf: () => shelfAround(item), onTake: takeFromRecord,
  });

  /** ready (S158) : la fiche de ce volume, déjà dessinée à côté de celle qu'on quitte. */
  function select(id, ready = null) {
    const before = selectedId;
    if (selectedId) markerFor(selectedId)?.setAttribute('aria-expanded', 'false');
    const item = id && getItems().find((candidate) => candidate.id === id);
    selectedId = item ? id : null;
    if (selectedId !== before) {
      noteRecord(selectedId);
      document.title = `${item ? titleWithTome(item.meta, item.type) : 'Collection'} — Tlön`;
    }
    if (!item) {
      if (before) followArchipelago(content, null);
      recordItem = null;
      dropBesides();
      delete record.dataset.mode;
      delete record.dataset.sheet; // S42 : la fiche suivante s'ouvre à mi-hauteur
      record.hidden = true;
      record.replaceChildren();
      return;
    }
    markerFor(id)?.setAttribute('aria-expanded', 'true');
    if (selectedId !== before) followArchipelago(content, selectedId); // S94 : voisins éclairés, un pas sur le chemin
    if (record.dataset.mode === 'edit' || (recordItem?.id === id && record.querySelector('.quick-form'))) return; // pas de redessin pendant une saisie
    const companionsNow = companionsKey(getItems(), item) + editionsKey(getItems(), item, getUpkeep()) + requestKey(item.id) + (viewOf(getSettings()) === 'archipel'); // S78 : ou sa demande d'emprunt
    if (item === recordItem && companionsNow === recordCompanions) {
      prepareBesides(); // le magasin a pu changer autour
      return;
    }
    recordCompanions = companionsNow;
    if (recordItem?.id !== id) delete record.dataset.sheet; // autre volume : mi-hauteur
    recordItem = item;
    if (ready) adoptRecord(record, ready);
    else renderRecord(record, item, recordOptions(item));
    prepareBesides();
  }

  // ——— S45 : d'un volume à l'autre sans fermer la fiche ———

  /** Volumes affichés, dans l'ordre de l'écran (d'une pile repliée ou d'une étagère fermée : rien). */
  function shownIds() {
    return [...new Set(pickables().filter((marker) => marker.getClientRects().length).map((marker) => marker.dataset.id))];
  }
  const shortTitle = (id) => {
    const item = getItems().find((candidate) => candidate.id === id);
    return item ? titleWithTome(item.meta, item.type) : null;
  };
  function neighbours(id) {
    const ids = shownIds();
    const index = ids.indexOf(id);
    if (index < 0) return null; // le volume a quitté l'affichage (filtre)
    return { previous: shortTitle(ids[index - 1]), next: shortTitle(ids[index + 1]), go: stepRecord, before: index / ids.length, after: (ids.length - index - 1) / ids.length, number: markerFor(id)?.querySelector('.notice-number')?.textContent };
  }
  /** Rayonnage (S137) : les voisins du volume, dans l'ordre de l'écran ; s'il n'y est pas (liste filtrée, archipel), ceux de sa catégorie. */
  function shelfAround(item) {
    const byId = new Map(getItems().map((one) => [one.id, one]));
    let row = shownIds().map((id) => byId.get(id)).filter(Boolean);
    if (!row.some(({ id }) => id === item.id)) row = sortItems(getItems().filter((one) => one.id === item.id || (one.type === item.type && isOnShelf(one))));
    const at = row.findIndex(({ id }) => id === item.id);
    const group = arrangeItems([item], 'type', () => '')[0]; // le nom du rayon : « Romans »
    return shelfStrip(row.slice(Math.max(0, at - 24), at + 60), item.id, group?.name ?? categoryOf(item).label, { style: 'rayonnage', scale: phoneQuery.matches ? .62 : 1.2, colorOf, onPick: openCompanion });
  }
  /** Volume de la même série ou gamme, touché dans la fiche (S47) : la feuille garde sa hauteur, comme d'un voisin à l'autre. */
  /** S99 : « Voir dans l'archipel » ; la fiche reste ouverte, la vue passe à l'archipel s'il le faut. */
  function showOnMap(id) {
    if ('page' in record.dataset) { // S200 : sur téléphone, la fiche couvre la carte : elle se ferme, et la carte s'ouvre sur ce volume
      taking.finish();
      select(null);
      requestAnimationFrame(() => markerFor(id)?.focus({ preventScroll: true }));
    }
    if (viewOf(getSettings()) === 'archipel' && content.querySelector('.archipelago')) {
      revealOnMap(content, id);
      return;
    }
    isles.reveal = id;
    saveSettings(withView(getSettings(), 'archipel'));
  }
  /** Dessine la fiche d'un autre volume, l'une ouverte ; au Rayonnage, l'un rentre et l'autre sort (S154). Retourne true si le volume a bougé. */
  function swapRecord(id) {
    const { sheet } = record.dataset;
    return taking.pass(selectedId, id, () => {
      select(id);
      if (sheet) record.dataset.sheet = sheet; // la feuille garde sa hauteur
      record.scrollTop = 0;
      keepInView(id);
    });
  }
  function openCompanion(id) {
    passage.finish();
    swapRecord(id);
  }
  // ——— S158 : les fiches voisines, dessinées d'avance quand rien ne presse, pour suivre le doigt sans attendre (leaf.js) ———

  const besides = new Map(); // -1 et 1 → { id, node, items, settings }
  let preparing = 0;
  const whenIdle = window.requestIdleCallback ? (work) => requestIdleCallback(work, { timeout: 1500 }) : (work) => setTimeout(work, 200);
  const stopWaiting = window.cancelIdleCallback ? (one) => cancelIdleCallback(one) : clearTimeout;
  /** Sur téléphone, partout ; sur grand écran, la double page du Classique (les deux autres styles y ont déjà leur passage, take.js). */
  const leafs = () => Boolean(selectedId) && record.dataset.mode !== 'edit' && (isPage() || (getSettings().style === 'classique' && Boolean(record.querySelector(':scope > .record-first'))));
  function neighbourId(direction) {
    const ids = shownIds();
    const index = ids.indexOf(selectedId);
    return index < 0 ? null : ids[index + direction] ?? null;
  }
  function besideOf(direction) {
    const id = leafs() ? neighbourId(direction) : null;
    const known = besides.get(direction);
    if (known && known.id === id && known.items === getItems() && known.settings === getSettings() && known.page === isPage()) return known.node;
    known?.node.remove();
    besides.delete(direction);
    const item = id && getItems().find((one) => one.id === id);
    if (!item) return null;
    const node = el('section', { className: 'record is-beside is-waiting', inert: true, 'aria-hidden': 'true' });
    renderRecord(node, item, { ...recordOptions(item), ahead: true });
    record.after(node);
    settleRecord(node); // mise en page tout de suite, pendant que rien ne presse : au départ du geste, il n'y a plus qu'à la montrer
    besides.set(direction, { id, node, items: getItems(), settings: getSettings(), page: isPage() });
    return node;
  }
  function dropBesides() {
    stopWaiting(preparing);
    for (const { node } of besides.values()) node.remove();
    besides.clear();
  }
  function prepareBesides() {
    stopWaiting(preparing);
    if (!leafs()) return;
    const next = (directions) => {
      preparing = whenIdle(() => {
        if (taking.isBusy() || passage.isBusy()) { next(directions); return; }
        besideOf(directions[0]);
        if (directions.length > 1) next(directions.slice(1)); // une à la fois : un geste ne doit pas attendre les deux
      });
    };
    next([1, -1]);
  }
  const passage = createPassage(record, {
    style: () => getSettings().style,
    spread: () => !isPage(),
    besideOf(direction) {
      if (taking.isBusy()) taking.finish();
      return besideOf(direction);
    },
    commit(direction) {
      const { id, node } = besides.get(direction);
      besides.delete(direction);
      viaHero = null;
      select(id, node);
      node.remove();
      record.scrollTop = 0;
      keepInView(id, { instant: true });
    },
  });

  /** Ouvre la fiche du volume voisin ; false s'il n'y en a pas. */
  function stepRecord(direction) {
    passage.finish();
    if (!selectedId || record.dataset.mode === 'edit') return false;
    const target = neighbourId(direction);
    if (!target) return false;
    if (leafs() && passage.go(direction)) return true;
    if (!swapRecord(target) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      record.animate([{ translate: `${direction * 2.5}rem 0`, opacity: 0.4 }, { translate: '0 0', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    }
    return true;
  }

  // Glisser la fiche à gauche (suivant) ou à droite (précédent). Pas depuis les bords de l'écran : ils servent au geste
  // Retour d'Android. Ni depuis un champ, ni depuis une rangée qui défile de côté.
  const EDGE = 24; // px
  let swipe = null;
  const scrollsSideways = (node) => {
    for (let current = node; current && current !== record; current = current.parentElement) {
      if (current.scrollWidth > current.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(current).overflowX)) return true;
    }
    return false;
  };
  const resetSwipe = () => {
    swipe = null;
    record.classList.remove('is-swiping');
    record.style.translate = '';
  };
  const onSwipeStart = (event) => {
    const { target } = event;
    if (!record.contains(target) && !passage.isBusy()) return; // en plein passage, le doigt peut tomber à côté de la fiche
    passage.finish(); // un nouveau geste n'attend pas la fin du précédent
    resetSwipe();
    if (event.touches.length !== 1 || record.dataset.mode === 'edit' || record.querySelector('.quick-form')) return;
    const { clientX: x, clientY: y } = event.touches[0];
    if (x < EDGE || x > window.innerWidth - EDGE) return;
    if (target.closest('input, textarea, select, [contenteditable]') || scrollsSideways(target)) return;
    swipe = { x, y, axis: null, trail: [] };
    if (!record.contains(target)) followFinger(target); // la fiche touchée vient de céder la place : ses gestes ne remontent plus jusqu'ici
  };
  document.addEventListener('touchstart', onSwipeStart, { passive: true });
  const onSwipeMove = (event) => {
    if (!swipe) return;
    const { clientX, clientY } = event.touches[0];
    if (!swipe.axis) {
      const [dx, dy] = [clientX - swipe.x, clientY - swipe.y];
      if (Math.hypot(dx, dy) < 10) return;
      swipe.axis = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : 'y';
      if (swipe.axis === 'y') {
        swipe = null; // défilement, ou feuille tirée vers le haut ou le bas
        return;
      }
      swipe.x = clientX; // la fiche part d'où le doigt est reconnu : pas de saut
      record.classList.add('is-swiping');
    }
    const dx = clientX - swipe.x;
    swipe.trail.push({ x: clientX, t: event.timeStamp });
    while (swipe.trail.length > 2 && event.timeStamp - swipe.trail[0].t > 90) swipe.trail.shift();
    if (leafs()) passage.drag(dx);
    else record.style.translate = `${dx * (neighbourId(dx < 0 ? 1 : -1) ? .5 : .15)}px 0`;
  };
  const onSwipeEnd = (event) => {
    if (swipe?.axis !== 'x') {
      resetSwipe();
      return;
    }
    const { trail } = swipe;
    const dx = event.changedTouches[0].clientX - swipe.x;
    // La vitesse des derniers instants : un doigt qui s'arrête avant de se lever ne lance rien
    const span = trail.at(-1).t - trail[0].t;
    const speed = span > 0 && event.timeStamp - trail.at(-1).t < 60 ? (trail.at(-1).x - trail[0].x) / Math.max(8, span) : 0;
    swipe = null;
    record.classList.remove('is-swiping');
    if (!trail.length) return;
    if (leafs()) {
      passage.release(speed);
      return;
    }
    resetSwipe();
    if (Math.abs(dx) > 72 || (Math.abs(dx) > 24 && speed * Math.sign(dx) > .35)) stepRecord(dx < 0 ? 1 : -1);
  };
  const onSwipeCancel = () => {
    if (passage.isBusy()) passage.release(0, true);
    resetSwipe();
  };
  const followFinger = (node) => {
    const once = node === record ? null : new AbortController(); // hors de la fiche : le temps de ce geste
    const { signal } = once ?? {};
    node.addEventListener('touchmove', onSwipeMove, { passive: true, signal });
    node.addEventListener('touchend', (event) => { once?.abort(); onSwipeEnd(event); }, { signal });
    node.addEventListener('touchcancel', () => { once?.abort(); onSwipeCancel(); }, { signal });
  };
  followFinger(record);

  /**
   * S34 (revue n° 2, R13) : sur grand écran, la fiche ouverte resserre l'étagère et peut pousser le dos touché hors
   * champ ; on le ramène en vue, au plus court, juste après l'ouverture.
   */
  function keepInView(id, { instant = false } = {}) {
    if (!matchMedia('(min-width: 40rem)').matches) return;
    // Appel direct : scrollIntoView refait la mise en page lui-même (la fiche vient d'être dessinée).
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    markerFor(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced || instant ? 'auto' : 'smooth' });
  }

  /**
   * S39 (revue design n° 3, D6) : la couverture ou le dos touché devient la couverture de la fiche (View Transitions :
   * le nom de transition du volume passe à la couverture le temps du mouvement ; couvertures du mur seulement) ;
   * la fiche monte (téléphone) ou glisse (grand écran) ; sur grand écran, les autres
   * volumes glissent vers leur nouvelle place au lieu de sauter. Sans nom (grande collection, liste) : ouverture simple.
   */
  function morph(marker, change, { closing = false } = {}) {
    if (!marker?.dataset.morph || !canTransition()) {
      change();
      return;
    }
    let clear = nameVisible(content, marker);
    const name = marker.style.viewTransitionName; // '' : hors champ, la fiche bouge seule
    const cover = () => record.querySelector('.record-cover');
    // Un dos (étroit et haut) ne se change pas en couverture : il sort du rang, la fiche arrive seule.
    const flies = Boolean(name) && marker.classList.contains('tile');
    const swap = (toCover) => {
      if (!flies) return;
      marker.style.viewTransitionName = toCover ? '' : name;
      const target = cover();
      if (target) target.style.viewTransitionName = toCover ? name : '';
    };
    if (closing) swap(true); // fermeture : on part de la couverture de la fiche
    // Mouvement plus vif que les changements de vue (css/shelf.css, :root.record-motion).
    document.documentElement.classList.add('record-motion');
    const transition = withTransition(() => {
      change();
      swap(false);
      clear();
      clear = nameVisible(content, marker);
      swap(!closing && !record.hidden);
    });
    transition?.finished.finally(() => {
      swap(false);
      clear();
      document.documentElement.classList.remove('record-motion');
    });
  }

  /**
   * S40 (revue design n° 3, D15) : sur téléphone et tablette, la fiche est une feuille qu'on tire par sa poignée ou
   * son en-tête : vers le bas, elle suit le doigt et se ferme au-delà de 90 px (ou d'un geste vif) ; vers le haut,
   * son contenu défile. La fermeture au glissé n'a pas de View Transition : la feuille sort, la couverture revient
   * en fondu à sa place.
   */
  // S42 (revue design n° 4, D28) : deux crans. La feuille s'ouvre à mi-hauteur ; tirée vers le haut, ou dès qu'on
  // fait défiler son contenu, elle monte en plein écran (data-sheet="full") ; tirée vers le bas en plein écran,
  // elle redescend à mi-hauteur, et ne se ferme qu'en la tirant loin (ou d'un geste vif) ou depuis la mi-hauteur.
  let drag = null;
  const sheetMode = matchMedia('(max-width: 63.99rem)');
  const isFull = () => record.dataset.sheet === 'full';
  const isPage = () => 'page' in record.dataset; // S140 : sur téléphone, une page ; on la referme en tirant sa première ligne
  const setFull = (full) => {
    if (full) record.dataset.sheet = 'full';
    else delete record.dataset.sheet;
  };
  record.addEventListener('pointerdown', (event) => {
    if (!sheetMode.matches || record.dataset.mode === 'edit' || event.button !== 0) return;
    if (!event.target.closest(isPage() ? '.record-top' : '.sheet-handle, .record-summary') || event.target.closest('button, a, input, select')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, t: performance.now(), dy: 0, scroll: record.scrollTop, height: record.offsetHeight, axis: null };
    record.setPointerCapture(event.pointerId);
    record.classList.add('is-dragging');
  });
  record.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    // S45 : un geste de côté change de volume (glissé de la fiche, plus haut), il ne tire pas la feuille.
    if (!drag.axis) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) < 8) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) * 1.5 ? 'x' : 'y';
    }
    if (drag.axis === 'x') return;
    drag.dy = event.clientY - drag.y;
    if (isPage()) record.style.transform = drag.dy > 0 ? `translateY(${drag.dy}px)` : '';
    else if (drag.dy > 0 && drag.scroll === 0) {
      record.style.transform = `translateY(${drag.dy}px)`;
      record.style.maxHeight = '';
    } else if (drag.dy < 0 && drag.scroll === 0 && !isFull()) {
      record.style.transform = '';
      record.style.maxHeight = `${drag.height - drag.dy}px`; // la feuille grandit sous le doigt
    } else {
      record.style.transform = '';
      record.scrollTop = drag.scroll - drag.dy;
    }
  });
  const endDrag = (event) => {
    if (drag?.id !== event.pointerId) return;
    const { dy, t, scroll, axis } = drag;
    drag = null;
    record.classList.remove('is-dragging');
    record.style.maxHeight = '';
    if (axis !== 'y') {
      record.style.transform = '';
      return;
    }
    const speed = dy / Math.max(1, performance.now() - t); // px/ms
    const flick = dy > 24 && speed > 0.6;
    if (isPage()) {
      if (dy > 90 || flick) dismissSheet();
      else record.style.transform = '';
    } else if (scroll === 0 && dy < -40 && !isFull()) {
      setFull(true);
      record.style.transform = '';
    } else if (scroll === 0 && isFull() && dy > 60 && !(dy > 260 || (flick && speed > 1.2))) {
      setFull(false); // plein écran → mi-hauteur
      record.style.transform = '';
    } else if (scroll === 0 && (dy > 90 || flick)) dismissSheet();
    else record.style.transform = '';
  };
  record.addEventListener('pointerup', endDrag);
  record.addEventListener('pointercancel', endDrag);
  // Faire défiler le contenu (doigt, molette, clavier) l'ouvre en plein écran.
  record.addEventListener('scroll', () => {
    if (sheetMode.matches && !isPage() && !isFull() && !drag && record.dataset.mode !== 'edit' && record.scrollTop > 24) setFull(true);
  }, { passive: true });

  function dismissSheet() {
    const previous = selectedId && markerFor(selectedId);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    record.style.transform = 'translateY(100%)';
    setTimeout(() => {
      select(null);
      record.style.transform = '';
      previous?.focus({ preventScroll: true });
    }, reduced ? 0 : 220);
  }

  // S154 : au Rayonnage, un dos se prend (take.js) ; ailleurs, la fiche arrive par une transition (morph).
  const taking = createTaking(record);
  // S156 : au Classique, une ligne du Catalogue s'ouvre et devient la page (read.js), là où la fiche prend tout l'écran.
  const takes = (marker) => {
    if (calm() || !marker?.getClientRects().length) return false;
    const { style } = getSettings();
    return style === 'rayonnage' ? marker.matches('.shelf .spine') : marker.matches(style === 'classique' ? '.notice' : '.tile[data-id], .tile[data-hero]') && matchMedia('(max-width: 40rem), (min-width: 64rem)').matches;
  };
  const focusRecord = () => {
    if (!record.querySelector('.record-first') && !isPage()) return; // S137 : la fiche couvre la page, le volume pressé n'est plus atteignable
    record.tabIndex = -1;
    record.focus({ preventScroll: true });
  };
  const gestures = shelfGestures(content, {
    enabled: () => getSettings().style === 'rayonnage' && !picking && !selectedId,
    itemOf: (id) => getItems().find((item) => item.id === id),
    onPull: (id, marker) => { cancelHold(); release(); taking.finish(); return taking.pull(id, marker, () => select(id)); },
    onRelease: (cancelled) => { if (taking.release(cancelled, () => select(null))) focusRecord(); },
  });
  function openRecord(id) {
    passage.finish();
    const marker = markerFor(id);
    gestures.quiet();
    taking.finish();
    if (takes(marker)) {
      taking.open(id, marker, () => { select(id); keepInView(id, { instant: true }); });
      focusRecord();
      return;
    }
    morph(marker, () => {
      select(id);
      focusRecord();
      keepInView(id, { instant: true });
      // S109 : pris sur l'étagère, le volume se retourne — sa couverture arrive dans la fiche depuis la tranche
      if (marker?.classList.contains('spine')) {
        const turned = record.querySelector('.record-cover');
        turned?.classList.add('is-turning');
        turned?.addEventListener('animationend', () => turned.classList.remove('is-turning'), { once: true });
      }
    });
  }

  function close() {
    passage.finish();
    const previous = selectedId && markerFor(selectedId);
    if (takes(previous)) {
      const id = selectedId;
      if (previous.matches('.notice, .tile') && !taking.isBusy()) {
        const { top, bottom } = previous.getBoundingClientRect(); // après « volume suivant », la ligne ou la couverture peut être loin : on la rejoint
        if (bottom < 64 || top > window.innerHeight - 64) previous.scrollIntoView({ block: 'center' });
      }
      taking.close(id, previous, () => { if (selectedId === id) select(null); });
      previous.focus({ preventScroll: true });
      return;
    }
    taking.finish();
    morph(previous, () => {
      select(null);
      (previous ?? content).focus({ preventScroll: !previous }); // S44 : le volume a pu quitter la vue (filtre) ; S137 : la page n'est de nouveau atteignable qu'une fois la fiche fermée
    }, { closing: true });
  }

  /**
   * S44 (C3) : Retour ou Échap pendant « Modifier » revient à la fiche au lieu de perdre la saisie ; confirmation si un
   * champ a changé. Retourne false hors saisie.
   */
  function leaveEdit() {
    if (record.dataset.mode !== 'edit') return false;
    const form = record.querySelector('form');
    if (!form?.dataset.dirty) record.querySelector('.edit-cancel')?.click();
    else if (!dropQuestion()) askLeave(() => record.querySelector('.edit-cancel')?.click()); // redemandé : on reste
    return true;
  }
  /** S160 : la question prend la place de la barre d'enregistrement ; Retour y est suivi par la fiche elle-même. */
  function askLeave(proceed) {
    const form = record.querySelector('form');
    // Après le geste en cours : le menu, s'il était ouvert, se referme d'abord et rend le focus.
    setTimeout(async () => {
      if (!form.isConnected) return;
      const last = form.contains(document.activeElement) ? document.activeElement : form.querySelector('.edit-cancel');
      const gone = await ask('Abandonner les modifications ?', { from: last, place: form.querySelector('.save-bar'), yes: 'Abandonner', no: 'Continuer la saisie', back: false });
      if (gone && form.isConnected) proceed();
    });
  }
  for (const type of ['input', 'change']) {
    record.addEventListener(type, (event) => {
      if (record.dataset.mode === 'edit') event.target.closest('form')?.setAttribute('data-dirty', 'true');
    });
  }
  const onPopState = () => {
    const asked = recordInHistory() ? null : volumeOf(location.hash);
    if (asked && record.dataset.mode !== 'edit') { // adresse tapée, ou lien suivi, sans quitter l'écran
      select(null); // l'étape est neuve : rien à retirer
      openAddress(asked);
      return;
    }
    const id = recordInHistory();
    if (id === selectedId) return;
    if (!id && record.dataset.mode === 'edit') {
      noteRecord(selectedId); // l'étape retirée par Retour est remise : la fiche reste ouverte
      leaveEdit();
      return;
    }
    if (id) select(id);
    else close();
  };
  const stopBack = onUserBack(onPopState);
  /** S45 (revue UX n° 6, C10) : une saisie commencée n'est pas perdue sans prévenir (autre onglet, rechargement). */
  const dirtyEdit = () => record.dataset.mode === 'edit' && Boolean(record.querySelector('form')?.dataset.dirty);
  setLeaveGuard((proceed) => {
    if (!dirtyEdit()) return true;
    askLeave(() => {
      record.querySelector('form')?.removeAttribute('data-dirty');
      proceed?.();
    });
    return false;
  });
  const onBeforeUnload = (event) => {
    if (!dirtyEdit()) return;
    event.preventDefault();
    event.returnValue = '';
  };
  window.addEventListener('beforeunload', onBeforeUnload);

  /** Place réservée touchée (S48) : le tome entre en wishlist, à cette même place. */
  function addMissing(modele, number) {
    if (picking) return;
    const ids = addItems([wishlistTome(modele, number, localDay())]);
    offerUndoAdd(`${modele.meta.serie.trim()} : tome ${number} ajouté en wishlist.`, ids);
    markerFor(ids[0])?.focus({ preventScroll: true });
  }

  function update() {
    const all = getItems();
    const { rangement: chosen, meuble, murTaille, style } = getSettings();
    const vue = viewOf(getSettings());
    const rangement = vue === 'catalogue' && chosen === 'teinte' ? 'type' : chosen; // S137 : un catalogue ne se range pas par teinte
    shown = { items: all, library: getLibrary()?.id, vue, rangement: chosen, meuble, murTaille, theme: themeOf(getSettings()), folds: foldSignature(getSettings().etageresRepliees) };

    for (const button of form.querySelectorAll('[data-setting]')) {
      button.setAttribute('aria-pressed', String({ ...getSettings(), vue, rangement }[button.dataset.setting] === button.dataset.value));
      if (button.dataset.value === 'catalogue') button.hidden = style !== 'classique';
      if (button.dataset.value === 'teinte') button.hidden = vue === 'catalogue';
    }
    form.querySelector('[data-choice="rangement"]').hidden = vue === 'liste' || vue === 'archipel'; // la liste se trie par colonne, l'archipel par genre
    form.querySelector('[data-choice="meuble"]').hidden = vue !== 'etagere';
    form.querySelector('[data-choice="murTaille"]').hidden = vue !== 'mur';
    content.dataset.size = murTaille; // hauteur des couvertures du mur (css/shelf.css)
    displayToggle.replaceChildren(icon({ etagere: 'shelf', mur: 'wall', liste: 'list', archipel: 'isles', catalogue: 'book' }[vue]), el('span', { className: 'filters-word' }, 'Affichage'));
    displayToggle.setAttribute('aria-label', `Affichage : ${VIEW_LABELS[vue]}${vue === 'liste' || vue === 'archipel' ? '' : `, ${ARRANGEMENT_LABELS[rangement].toLowerCase()}`}`);

    form.hidden = !all.length;
    searchLine.hidden = !all.length;
    if (!all.length) {
      select(null);
      content.replaceChildren(emptyCollection());
      return;
    }
    refreshDynamicFilters(form, all);
    refreshChips(form, all);
    const criteria = Object.fromEntries(new FormData(form));
    // Nombre de filtres posés (hors recherche), visible même repliés (S24).
    const active = FILTERS.filter(({ name, initial }) => form.elements[name].value !== initial).length;
    filterCount.textContent = active || '';
    filtersToggle.setAttribute('aria-label', active ? `Filtres, ${countOf(active, 'posé')}` : 'Filtres');
    const day = localDay();
    const oldLoans = activeLoans(all, day).filter(({ ancien }) => ancien).length;
    const lateOrders = all.filter((item) => isLate(item, day)).length;
    // S84 (F1) : une vue vide est cachée (sauf choisie) ; celles qui signalent un retard passent en tête.
    const shortcutButtons = [...form.querySelectorAll('[data-shortcut]')];
    for (const button of shortcutButtons) {
      const { label, values, alert, onlyIfAlert } = SHORTCUTS[Number(button.dataset.shortcut)];
      button.setAttribute('aria-pressed', String(shortcutActive(values)));
      const total = searchItems(all, values).length + (values.emprunt === 'a_rendre' ? getBorrowedFromFriends().length : 0); // S85 : prêtés par un ami
      const old = values.pret === 'oui' && oldLoans ? `dont ${oldLoans.toLocaleString('fr')} depuis plus de trois mois`
        : values.possession === 'attendu' && lateOrders ? `dont ${lateOrders.toLocaleString('fr')} en retard` : '';
      button.title = old;
      button.dataset.alert = String(Boolean(total && (alert || old)));
      button.replaceChildren(...[(alert || old) && el('span', { className: 'alert-dot', 'aria-hidden': 'true' }), `${label} `,
        el('span', { className: 'shortcut-count' }, total.toLocaleString('fr')), old && el('span', { className: 'visually-hidden' }, `, ${old}`)].filter(Boolean));
      button.hidden = (!total || (onlyIfAlert && !old)) && !shortcutActive(values);
    }
    const firstView = form.querySelector('.saved-searches');
    for (const button of [...shortcutButtons.filter((b) => b.dataset.alert === 'true'), ...shortcutButtons.filter((b) => b.dataset.alert !== 'true')]) {
      firstView.before(button); // ordre du DOM : celui de la lecture et du clavier
    }
    const { recues } = getCircle();
    circleLink.hidden = !recues.length;
    circleLink.replaceChildren(...[recues.length && el('span', { className: 'alert-dot', 'aria-hidden': 'true' }), 'Cercle ', el('span', { className: 'shortcut-count' }, recues.length.toLocaleString('fr')), recues.length && el('span', { className: 'visually-hidden' }, ` ${recues.length > 1 ? 'invitations reçues' : 'invitation reçue'}`)].filter(Boolean));
    showPinnedTags(all);
    showSavedSearches(all);
    showOldLoans(all);
    showReadOnly();
    showUnreadable();
    showBackupReminder(all, Boolean(queryInput.value.trim()) || active > 0);
    showCollation(Boolean(queryInput.value.trim()) || active > 0);
    showNextRead(all);
    const asked = criteria.query.trim();
    if (asked !== allHits) allHits = null;
    found = searchItems(all, criteria);
    beyond = asked ? beyondFiles(all, { ...criteria, ...(criteria.possession === 'chez_moi' ? { possession: '' } : {}) }) : [];
    if (!found.length) { // S84 (F2) : on ne garde pas une recherche qui ne trouve rien
      keepSearch.hidden = true;
      saveForm.hidden = true;
    }
    colorOf = createColorLookup(all);
    // S43 (revue design n° 5, D32) : le compte dit ce qu'il compte. Par défaut, « 15 chez moi » (possédés et emprunts
    // en cours ; wishlist et emprunts rendus à part) ; avec une recherche ou un filtre, « 4 sur 18 ».
    const searching = Boolean(queryInput.value.trim()) || active > 0;
    const shownCount = found.length || beyondCount();
    form.elements.count.value = searching && found.length !== all.length
      ? `${shownCount.toLocaleString('fr')} sur ${all.length.toLocaleString('fr')}`
      : found.length === all.length ? plural(found.length, 'volume') : `${found.length.toLocaleString('fr')} chez moi`;
    countOutput.classList.toggle('is-narrowed', searching); // téléphone : le compte n'est écrit que s'il est restreint
    showFound.textContent = shownCount ? `Voir ${plural(shownCount, 'volume')}` : 'Aucun volume : fermer';
    countOutput.title = searching ? '' : `Sur ${plural(all.length, 'fiche')} : la wishlist, les attendus et les emprunts rendus sont dans les filtres (Possession).`;

    const ctx = {
      all,
      style: getSettings().style, // S68
      colorOf,
      selectedId,
      continuous: meuble === 'continues',
      // S48 : tomes manquants et souhaités à leur place, quand rien n'est filtré ; par teinte, une série n'est pas réunie.
      reserved: queryInput.value.trim() || active || rangement === 'teinte' ? null : reservedPlaces(all),
      onMissing: canEditLibrary() ? addMissing : null,
      // S37 : étagères repliables, sauf pendant une recherche ou un filtre (tout est alors déplié).
      // S38 : au mur aussi, et par rayon. Replier ne redessine pas la vue (fold-view.js) : la transition reste fluide.
      folding: queryInput.value.trim() || active ? null : {
        keyOf: (group) => shelfKey(rangement, group),
        rayonKeyOf: (rayon) => rayonKey(rangement, rayon),
        folded: new Set(getSettings().etageresRepliees),
        onFold: (key) => applyFolds(toggleFold(getSettings().etageresRepliees, key)),
        onFoldAll: (keys, fold) => {
          applyFolds(foldAll(getSettings().etageresRepliees, keys, fold));
          // Le bouton pressé devient inactif : le focus passe à l'autre.
          form.querySelector(`[data-fold-all="${fold ? 'deplier' : 'replier'}"]`)?.focus();
        },
      },
      expanded,
      sort,
      onHero: (id) => {
        if (staleClick()) return;
        if (picking) togglePick(id);
        else if (id === selectedId) close();
        else {
          viaHero = id;
          openRecord(id);
        }
      },
      onPile: () => setFilters(SHORTCUTS.find(({ values }) => values.statut === 'pile').values),
      onPick: (id) => {
        if (staleClick()) return;
        viaHero = null;
        if (!picking) {
          if (taking.isClosing(id)) { taking.reopen(); focusRecord(); } // S154 : rattrapé en chemin
          else if (id === selectedId) close();
          else openRecord(id);
          return;
        }
        togglePick(id);
      },
      onToggle: (family) => withTransition(() => {
        if (expanded.has(family)) expanded.delete(family);
        else expanded.add(family);
        update();
        content.querySelector(`[data-family="${CSS.escape(family)}"]`)?.focus();
      }, content),
      onSort: (column) => {
        sort.descending = sort.column === column ? !sort.descending : Boolean(LIST_COLUMNS[column].newestFirst);
        sort.column = column;
        update();
        content.querySelector(`[aria-sort="${sort.descending ? 'descending' : 'ascending'}"] button`)?.focus();
      },
    };

    showElsewhere(all, criteria);
    if (vue !== 'archipel') leaveArchipelago(content);
    if (!found.length) {
      if (picking) bulk.refresh();
      content.replaceChildren(beyond.length ? el('p', { className: 'no-result' }, `« ${asked} » n'est dans aucun titre ni aucun nom${active ? ' avec ces filtres' : ''}, mais ${beyondText()} :`) : noResult(all, criteria, active));
    } else if (vue === 'liste') {
      renderList(content, found, ctx);
    } else if (vue === 'archipel') {
      const library = getLibrary()?.id ?? null;
      const home = all.filter(isOnShelf);
      const places = readPlaces();
      islandPlaces = placesKey(places);
      renderArchipelago(content, found, { // S94 : zoom, position et chemin gardés d'un dessin à l'autre
        ...ctx, isles, library, home,
        whole: found.length === home.length && found.every(isOnShelf), // S111 : seule la carte entière s'enregistre
        places,
        onPlaces: (next) => {
          islandPlaces = placesKey(next); // cette carte est déjà à l'écran
          saveIslandPlaces(library, next);
        },
      });
    } else {
      const sorted = arrangeItems(found, rangement, (item) => toHex(colorOf(item)));
      const groups = getSettings().style !== 'classique' && rangement === 'type' ? intoSalles(sorted) : sorted;
      ({ mur: renderWall, catalogue: renderCatalogue }[vue] ?? renderShelves)(content, groups, ctx);
    }
    showTextHits();
    form.querySelector('.fold-slot').replaceChildren(content.querySelector('.folding-view > .shelf-tools') ?? '');

    if (picking) {
      const existing = new Set(all.map(({ id }) => id));
      for (const id of picking) if (!existing.has(id)) picking.delete(id); // supprimés entre-temps
      markPicked();
    }
    // S44 (C5) : la fiche reste ouverte tant que le volume existe, même s'il quitte le filtre (« Lu » depuis « Pile à
    // lire ») ; elle n'est redessinée que si le volume a changé. Une recherche ou un filtre la ferme (closeIfHidden).
    if (selectedId) select(selectedId);
  }

  /** Recherche ou filtre changé par l'utilisateur : la fiche d'un volume qui n'est plus affiché se ferme. */
  function closeIfHidden() {
    if (selectedId && record.dataset.mode !== 'edit' && !found.some(({ id }) => id === selectedId) && !beyond.some(({ hits }) => hits.some(({ item }) => item.id === selectedId))) select(null);
  }

  /** Pose les filtres (les autres reviennent à leur valeur de départ) et redessine. */
  function setFilters(values, { focus = true } = {}) {
    if (values.query != null) queryInput.value = values.query; // S72 : recherche gardée ou nom touché
    for (const { name, initial } of FILTERS) setControl(form.elements[name], values[name] ?? initial);
    update();
    closeIfHidden();
    if (focus) content.focus({ preventScroll: true });
  }

  /**
   * S44 (C2) : par défaut, la Collection montre « Chez moi ». Un titre en wishlist ou un emprunt rendu ne s'y trouvait
   * pas, sans un mot : la recherche dit maintenant combien de volumes sont ailleurs, et les montre d'un geste.
   */
  function showElsewhere(all, criteria) {
    const asked = criteria.query.trim();
    const hidden = asked && criteria.possession === 'chez_moi'
      ? searchItems(all, { ...criteria, possession: '' }).length - found.length : 0;
    // S84 (F2) : un titre contient « pile » ou « cours » ; l'état du même nom reste à un geste.
    const state = asked && (found.length || beyond.length) ? stateWithin(asked) : null; // S193 : ou la fin d'une demande, « bd à lire »
    const stateCount = state ? searchItems(all, { ...state.values, query: state.reste }).length : 0;
    const stateParts = stateCount ? [state.reste ? '' : `« ${asked} » est aussi un état. `, el('button', { type: 'button', className: 'link', onclick: () => setFilters({ ...state.values, query: state.reste }) }, `Voir ${state.reste ? `« ${state.reste} » dans ` : ''}« ${state.label} » (${stateCount.toLocaleString('fr')})`), ' '] : [];
    // S131 : un nom cherché a sa page dans l'Index ; elle dit ce que cette personne a fait, pas seulement où son nom apparaît.
    const known = asked ? namesMatching(all, asked) : [];
    const nameParts = known.length ? [el('span', { className: 'search-names' }, 'Dans l\'index : ', ...known.flatMap(({ kind, nom, roles, autorite }, index) => [index ? ' · ' : '', el('a', { href: nameHref(kind, nom, autorite) }, nom), roles.length ? ` (${rolesText(roles.slice(0, 2))})` : ''])), ' '] : [];
    stateParts.unshift(...nameParts);
    if (beyond.length && found.length) stateParts.push(`Aussi ${beyondText()}. `, el('button', { type: 'button', className: 'link', onclick: () => { textHits.scrollIntoView({ block: 'start' }); textHits.querySelector('button')?.focus({ preventScroll: true }); } }, beyondCount() > 1 ? 'Voir les phrases' : 'Voir la phrase'), ' ');
    elsewhere.hidden = !hidden && !stateParts.length;
    if (elsewhere.hidden) return;
    if (!hidden) {
      elsewhere.replaceChildren(...stateParts);
      return;
    }
    const wished = searchItems(all, { ...criteria, possession: 'wishlist' }).length;
    const awaited = searchItems(all, { ...criteria, possession: 'attendu' }).length;
    const returned = hidden - wished - awaited;
    const parts = [wished && `${wished.toLocaleString('fr')} en wishlist`, awaited && countOf(awaited, 'attendu'), returned && plural(returned, 'emprunt') + (returned > 1 ? ' rendus' : ' rendu')];
    elsewhere.replaceChildren(...stateParts, `${found.length ? 'Aussi' : 'Pas chez vous'} : ${parts.filter(Boolean).join(', ')}. `,
      el('button', { type: 'button', className: 'link', onclick: () => setFilters({ ...criteria, possession: '' }) }, 'Tout montrer'));
  }

  /** Ce que la recherche trouve hors des titres et des noms, chaque volume à un seul endroit. */
  function beyondFiles(all, criteria) {
    const here = new Set(found.map(({ id }) => id));
    const { notes, resumes } = searchPassages(all, criteria);
    const textes = searchTexts(all, criteria).map(({ item, extrait }) => ({ item, parts: extrait ? [{ texte: extrait.avant }, { texte: extrait.mot, trouve: true }, { texte: extrait.apres }] : [] }));
    return [['Dans vos notes et avis', 'vos notes ou avis sur', notes], ['Dans les résumés', 'le résumé de', resumes], ['Dans les textes gardés', 'les textes gardés de', textes]]
      .map(([nom, lieu, list]) => ({ nom, lieu, hits: list.filter(({ item }) => !here.has(item.id) && here.add(item.id)) })).filter(({ hits }) => hits.length);
  }
  const beyondText = () => beyond.map(({ lieu, hits }) => `dans ${lieu} ${countOf(hits.length, 'volume')}`).join(' et ');

  /** S172, S194 : sous les volumes trouvés par leur fiche, ceux qu'une note, un résumé ou un texte gardé contient, avec la phrase. */
  function showTextHits() {
    textHits.hidden = !beyond.length;
    textHits.classList.toggle('is-alone', !found.length);
    const line = ({ item, parts }) => el('li', {},
      el('button', { type: 'button', className: 'link', onclick: () => openRecord(item.id) }, titleWithTome(item.meta, item.type)),
      item.possession === 'possede' ? '' : el('span', { className: 'note' }, ` ${POSSESSION_LABELS[item.possession].toLowerCase()}`),
      parts.length ? el('p', {}, ...parts.map(({ texte, trouve }) => (trouve ? el('mark', {}, texte) : texte))) : '');
    textHits.replaceChildren(...beyond.flatMap(({ nom, hits }, index) => {
      const shown = allHits ? hits : hits.slice(0, PASSAGES);
      const more = () => {
        allHits = queryInput.value.trim();
        showTextHits();
        textHits.querySelectorAll('ul')[index].children[PASSAGES]?.querySelector('button').focus();
      };
      return [found.length || beyond.length > 1 ? el('h2', {}, nom) : '', el('ul', {}, ...shown.map(line)),
        shown.length < hits.length ? el('button', { type: 'button', onclick: more }, `Montrer les ${hits.length - shown.length} autres`) : ''].filter(Boolean);
    }));
  }

  /** S44 (C2) : une recherche sans résultat propose des suites, de la plus probable à la plus large. */
  function noResult(all, criteria, active) {
    const text = criteria.query.trim();
    const search = (query) => {
      queryInput.value = query;
      update();
      content.focus({ preventScroll: true });
    };
    // S84 (revue n° 3, F2) : « en cours », « wishlist », « prêtés » sont des états ; la vue qu'ils désignent, d'un geste.
    // S193 : « bd à lire » aussi, un état et des mots ; si rien n'y répond, la recherche se dit sans résultat, comme avant.
    const state = text ? stateWithin(text) : null;
    const count = state ? searchItems(all, { ...state.values, query: state.reste }).length : 0;
    if (state?.reste && count) {
      return el('div', { className: 'no-result' },
        el('p', {}, `Aucune fiche ne contient « ${text} ».`),
        el('div', { className: 'actions' },
          el('button', { type: 'button', className: 'primary', onclick: () => setFilters({ ...state.values, query: state.reste }) }, `Voir « ${state.reste} » dans « ${state.label} » (${count.toLocaleString('fr')})`),
          el('button', { type: 'button', onclick: () => { search(''); queryInput.focus(); } }, 'Effacer la recherche')));
    }
    if (state && !state.reste) {
      return el('div', { className: 'no-result' },
        el('p', {}, count ? `« ${text} » est un état, pas un titre.` : `Aucun volume « ${state.label} » pour l'instant.`),
        el('div', { className: 'actions' },
          count ? el('button', { type: 'button', className: 'primary', onclick: () => setFilters({ ...state.values, query: '' }) }, `Voir « ${state.label} » (${count.toLocaleString('fr')})`) : '',
          el('button', { type: 'button', onclick: () => { search(''); queryInput.focus(); } }, 'Effacer la recherche')));
    }
    const suggestion = text ? suggestQuery(all, text) : null;
    const everywhere = text && active ? searchItems(all, { query: text }).length : 0;
    const says = elsewhere.hidden ? (text ? `Aucun volume pour « ${text} »${active ? ' avec ces filtres' : ''}.`
        : form.elements.emprunt.value === 'a_rendre' && getBorrowedFromFriends().length ? 'Rien de vos rayons à rendre ; ce que vos ami·es vous ont prêté est au-dessus.'
          : 'Aucun volume ne correspond à ces filtres.') : '';
    return emptyPlace(says, { label: text ? `« ${text} »${active ? ' avec ces filtres' : ''}` : 'Avec ces filtres', className: 'no-result', same: !form.elements.emprunt.value },
      suggestion && el('p', {}, 'Vouliez-vous dire ', el('button', { type: 'button', className: 'link', onclick: () => search(suggestion) }, suggestion), '\u00a0?'),
      el('div', { className: 'actions' },
        everywhere ? el('button', { type: 'button', onclick: () => setFilters({ possession: '' }) }, `Chercher sans les filtres (${everywhere.toLocaleString('fr')})`) : '',
        active && !everywhere ? el('button', { type: 'button', onclick: () => setFilters({}) }, 'Retirer les filtres') : '',
        text ? el('button', { type: 'button', onclick: () => { search(''); queryInput.focus(); } }, 'Effacer la recherche') : '',
        text && elsewhere.hidden && canEditLibrary() ? el('a', { className: 'button', href: '#/scanner', onclick: () => queueScanSearch(text) }, 'Chercher pour l\'ajouter') : ''));
  }

  // « Et maintenant ? » (S23, S88, S108) : une seule liste depuis S169 (js/now.js). Une activité, trois cartes au plus ; le tirage reste le même
  // tant qu'on n'en change pas une, les expéditions se gardent d'une visite et d'un appareil à l'autre.
  let picks = null; // null : panneau fermé
  let passed = new Set(); // volumes écartés par « Une autre » pendant la visite
  let activity = null; // gardée le temps de la visite
  let offered = { items: null, day: '', trips: null, activities: [] }; // recalculé quand les volumes, les expéditions ou le jour changent, pas à chaque lettre
  function draw(next) {
    if (next !== activity) passed = new Set();
    activity = next ?? null;
    picks = activity ? drawFor(activity, getItems()) : [];
    update();
  }

  let expeditions = { key: null, entry: null, changed: false, options: null };
  function expeditionsHere(all, day) {
    const stored = getExpeditions();
    const library = getLibrary();
    const key = [all, stored, library?.id, getSeriesTotals(), day];
    if (expeditions.key && key.every((part, index) => part === expeditions.key[index])) return expeditions;
    const kinds = stored === undefined || !library ? [] : kindsHere();
    const options = { totals: getSeriesTotals(), kinds, today: day };
    expeditions = kinds.length ? { key, ...settleExpeditions(stored?.[library.id], all, options), options, library: library.id } : { key, entry: null, changed: false, options };
    return expeditions;
  }
  /** Ce que la liste gardée montre : le retour du serveur, à l'identique, ne redessine pas (le focus resterait sinon sur un bouton disparu). */
  const tripsKey = () => (getExpeditions()?.[getLibrary()?.id]?.liste ?? []).map(({ kind, cle, n = '' }) => `${kind}:${cle}:${n}`).join('|');
  let tripsShown = '';
  /** « Une autre » : cette carte change, les autres restent. */
  function another(card, cards, rank) {
    if (card.pick) {
      ({ picks, passed } = swapPick(card.pick, activity, getItems(), { picks, cards, passed }));
      update();
    } else {
      const { entry, options, library } = expeditions;
      saveExpeditions(library, replaceExpedition(entry, card.trip, getItems(), { ...options, kinds: kindsFor(activity, options.kinds) }));
    }
    (nextRead.querySelector(`[data-another="${rank}"]`) ?? nextRead.querySelector('h2'))?.focus();
  }
  function openNextRead() {
    const { activities } = offered;
    draw(activities.includes(activity) ? activity : activities[0]);
    nextRead.querySelector('h2')?.focus();
  }
  function showNextRead(all) {
    const nextButton = form.querySelector('[data-next]');
    const day = localDay();
    const kept = expeditionsHere(all, day);
    tripsShown = tripsKey();
    const trips = kept.entry?.liste ?? [];
    if (offered.items !== all || offered.day !== day || offered.trips !== trips) {
      offered = { items: all, day, trips, activities: activitiesNow(all, trips, day) };
      if (picks) {
        const left = new Map((activity && activity !== 'completer' ? candidatesFor(activity, all, day) : []).map(({ item }) => [item.id, item])); // lus ou retirés entre-temps
        picks = picks.filter(({ item }) => left.has(item.id)).map(({ item, raison }) => ({ item: left.get(item.id), raison }));
        if (!offered.activities.includes(activity)) {
          activity = offered.activities[0] ?? null;
          picks = activity ? drawFor(activity, all) : null;
        } else if (!picks.length) picks = drawFor(activity, all);
      }
    }
    nextButton.hidden = !offered.activities.length;
    if (nextButton.hidden) picks = null;
    nextButton.setAttribute('aria-expanded', String(Boolean(picks)));
    nextRead.hidden = !picks;
    if (!picks) return;
    const cards = cardsNow(activity, all, { trips, picks, options: kept.options });
    nextRead.replaceChildren(
      el('h2', { id: 'next-read-title', tabIndex: -1 }, 'Et maintenant ?'),
      offered.activities.length > 1 ? el('div', { className: 'choices chips', role: 'group', 'aria-labelledby': 'next-read-title' },
        ...offered.activities.map((name) => el('button', { type: 'button', 'aria-pressed': String(name === activity), onclick: () => { draw(name); nextRead.querySelector('[aria-pressed="true"]')?.focus(); } }, NOW_LABELS[name]))) : '',
      el('ul', { className: 'expeditions', 'aria-label': `${NOW_LABELS[activity]} : propositions` }, ...cards.map((card, rank) => el('li', { className: `expedition${card.state === 'accomplie' ? ' is-done' : ''}`, 'data-salle': salleOf(card.type) },
        el('h3', {}, card.titre),
        el('p', {}, card.phrase),
        el('div', { className: 'actions' },
          card.cible.serie ? el('a', { className: 'button', href: `#/serie?id=${encodeURIComponent(card.cible.serie)}` }, 'Voir l\'album')
            : card.cible.item ? el('button', { type: 'button', onclick: () => select(card.cible.item) }, 'Voir la fiche') : '',
          canSwap(card, activity, all, { cards, trips, options: kept.options, today: day }) ? el('button', { type: 'button', 'data-another': String(rank), 'aria-label': `Une autre, à la place de « ${card.titre} »`, onclick: () => another(card, cards, rank) }, 'Une autre') : '')))),
      el('div', { className: 'actions' },
        el('button', { type: 'button', onclick: () => { picks = null; update(); nextButton.focus(); } }, 'Fermer')));
    if (kept.changed) { // ouverte, la liste s'enregistre : tirée la première fois, complétée quand une expédition n'a plus de sens ; en dernier, car enregistrer redessine
      kept.changed = false;
      saveExpeditions(kept.library, kept.entry);
    }
  }

  /**
   * Rappels : prêts de plus de trois mois ; emprunts à rendre dans les trois jours ou en retard (S29). S49 : le raccourci
   * porte l'alerte (point rouge) ; la phrase, avec dates et titres, vient quand « À rendre » ou « Prêtés » est choisi.
   */
  function showOldLoans(all) {
    const today = localDay();
    const old = form.elements.pret.value === 'oui' ? activeLoans(all, today).filter(({ ancien }) => ancien) : [];
    const due = form.elements.emprunt.value === 'a_rendre' ? dueBorrows(all, today) : [];
    const friends = form.elements.emprunt.value === 'a_rendre' ? getBorrowedFromFriends() : []; // S85 (F12)
    const late = form.elements.possession.value === 'attendu' ? all.filter((item) => isLate(item, today)) : []; // S57
    const share = form.elements.possession.value === 'wishlist' ? showcaseLink() : ''; // S64
    reminder.hidden = !old.length && !due.length && !friends.length && !late.length && !share;
    if (reminder.hidden) return;
    const link = (item) => el('button', { type: 'button', className: 'link', onclick: () => select(item.id) }, item.meta.titre);
    const sentences = [];
    if (due.length === 1) {
      // S39 (D1) : un seul emprunt, une ligne : « À rendre demain : Le Phare des brumes. »
      const [{ item, jours }] = due;
      const when = dueText(jours);
      sentences.push(el('span', {}, `${when.charAt(0).toUpperCase()}${when.slice(1)} : `, link(item), '.'));
    } else if (due.length) {
      sentences.push(el('span', {},
        'Emprunts à rendre : ',
        ...due.flatMap(({ item, jours }, index) => [index ? ', ' : '', link(item), ` (${dueText(jours)})`]),
        '.'));
    }
    if (friends.length) {
      // S85 (revue n° 3, F12) : prêtés par un ami ; « Je l'ai rendu » ici, sans retrouver sa bibliothèque.
      const lender = (request) => memberProfile(request.bibliotheque, ownerOf(request.bibliotheque), 'un·e ami·e').nom;
      sentences.push(el('span', {}, friends.length > 1 ? 'Prêtés par des ami·es : ' : 'Prêté par un·e ami·e : ',
        ...friends.flatMap((request, index) => [index ? ' ; ' : '', el('strong', {}, request.titre), ` (${lender(request)}, depuis le ${formatDay(localDay(request.maj))}) `,
          el('button', { type: 'button', className: 'link', onclick: ({ currentTarget: button }) => {
            button.disabled = true; // la ligne disparaît quand l'état change ; l'ami confirme ensuite le retour
            setRequestState(request, 'rend').catch(() => { button.disabled = false; });
          } }, 'Je l\'ai rendu')]), '.'));
    }
    if (late.length) {
      sentences.push(el('span', {}, 'Pas encore arrivé : ', ...late.flatMap((item, index) => [index ? ', ' : '', link(item), ` (${deliveryText(item, today)})`]), '.'));
    }
    if (share) sentences.push(share);
    if (old.length) {
      sentences.push(el('span', {},
        old.length > 1 ? `${old.length} prêts de plus de trois mois : ` : 'Prêt de plus de trois mois : ',
        ...old.flatMap(({ item, pret }, index) => [index ? ', ' : '', link(item), ` (${pret.a}, ${loanDuration(pret.depuis, today)})`]),
        '.'));
    }
    reminder.replaceChildren(...sentences.flatMap((sentence, index) => (index ? [' ', sentence] : [sentence])));
  }

  /** S74 : une ligne, une fois par mois au plus, au propriétaire seulement ; pas pendant une recherche. */
  /** S84 (revue n° 3, F10) : la bibliothèque d'un autre, ouverte en lecteur, le dit avant toute tentative de la changer. */
  function showReadOnly() {
    const library = getLibrary();
    readOnlyNote.hidden = !library || canEditLibrary();
    if (readOnlyNote.hidden) return;
    const main = getLibraries().find(({ id }) => id === mainLibraryId(getUser()?.uid));
    readOnlyNote.replaceChildren(`« ${library.nom} » : en consultation. Vous parcourez ses rayons et pouvez demander un volume, sans rien y changer.`,
      ...(main && main.id !== library.id ? [' ', el('button', { type: 'button', className: 'link', onclick: () => selectLibrary(main.id) }, `Revenir à « ${main.nom} »`)] : []));
  }

  /** S193 : des fiches qu'aucun écran ne saurait montrer ; elles restent dans la base et dans la sauvegarde. */
  let unreadableShown = null;
  function showUnreadable() {
    const aside = getUnreadable();
    unreadableNote.hidden = !aside.length;
    if (!aside.length || aside === unreadableShown) return;
    unreadableShown = aside;
    const copy = el('button', {
      type: 'button', className: 'link',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(JSON.stringify(aside.map(({ item }) => item), null, 2));
          copy.textContent = 'Copié';
        } catch {
          copy.textContent = 'Copie refusée par le navigateur';
        }
      },
    }, aside.length > 1 ? 'Copier leur contenu' : 'Copier son contenu');
    const named = [...new Set(aside.map(({ raison }) => raison))].join(', ');
    unreadableNote.replaceChildren(`${countOf(aside.length, 'fiche abîmée mise', 'fiches abîmées mises')} de côté (${named}) : rien n'en est effacé, la sauvegarde ${aside.length > 1 ? 'les' : 'la'} garde. `, copy);
  }

  function showBackupReminder(all, searching) {
    const library = getLibrary();
    const day = localDay();
    const dates = getSettings().sauvegardes?.[library?.id] ?? {};
    const faite = lastBackupDay(dates, lastBackups()[library?.id]); // S85 : la même que dans les Réglages
    const due = !searching && library?.proprietaire === getUser()?.uid ? backupReminder(all, { ...dates, faite, today: day }) : null;
    backupNote.hidden = !due;
    if (!due) return;
    const later = () => {
      saveSettings({ ...getSettings(), sauvegardes: { ...getSettings().sauvegardes, [library.id]: { ...dates, plusTard: addDays(day, 30) } } });
      update();
      content.focus({ preventScroll: true });
    };
    backupNote.replaceChildren(due.depuis ? `${countOf(due.changes, 'fiche changée', 'fiches changées')} depuis la sauvegarde. ` : 'Jamais sauvegardée. ', // S140 : une ligne, même sur téléphone
      el('a', { href: '#/reglages?ouvrir=sauvegarde' }, 'Sauvegarder'), ' · ',
      el('button', { type: 'button', className: 'link', onclick: later }, 'Dans un mois'));
  }

  /** S140 : la Collation n'a pas d'onglet ; une ligne y invite quand des réponses sont prêtes. Un seul rappel à la fois : deux versions d'une fiche, puis la sauvegarde, puis les réponses prêtes. */
  let upkeepShown; // l'état de la Collation au dernier passage
  let narrowed = false;
  // S198 : compter les volumes à valider relit toute la collection. La page s'affiche d'abord, avec le dernier compte connu ; le nouveau vient au calme.
  let recount = 0;
  const recountSoon = () => {
    clearTimeout(recount);
    recount = setTimeout(() => whenIdle(() => {
      if (gone || pilesKnown().current) return;
      pilesNow();
      const searching = narrowed;
      showBackupReminder(getItems(), searching);
      showCollation(searching);
    }), 600);
  };
  function showCollation(searching) {
    narrowed = searching;
    upkeepShown = getUpkeep();
    const library = getLibrary();
    const dates = getSettings().collation?.[library?.id];
    const day = localDay();
    const wanted = !searching && library && canEditLibrary() && getUpkeep() !== undefined;
    const { piles, current } = pilesKnown();
    if (wanted && !current) recountSoon();
    const invite = wanted && piles ? collationInvite(piles, dates, day) : null;
    const due = invite?.versions || backupNote.hidden ? invite : null;
    collationNote.hidden = !due;
    if (!due) return;
    backupNote.hidden = true;
    const later = () => {
      saveSettings({ ...getSettings(), collation: { ...getSettings().collation, [library.id]: { plusTard: addDays(day, COLLATION_LATER), versions: due.versions } } });
      update();
      content.focus({ preventScroll: true });
    };
    collationNote.replaceChildren(due.versions ? `${countOf(due.versions, 'fiche')} en deux versions. ` : `${countOf(due.volumes, 'volume')} à valider. `,
      el('a', { href: '#/entretien' }, 'Collationner'), ' · ',
      el('button', { type: 'button', className: 'link', onclick: later }, 'Plus tard'));
  }

  // Étiquettes épinglées (S26) : un raccourci par étiquette encore utilisée ; épinglées depuis le filtre Étiquette.
  const tagValues = (tag) => ({ possession: '', etiquette: tag });
  function showPinnedTags(all) {
    const known = new Set(knownTags(all));
    const pinnedList = getSettings().raccourcis ?? [];
    const pinned = pinnedList.filter((tag) => known.has(tag));
    form.querySelector('.pinned-tags').replaceChildren(...pinned.map((tag) => el('button', {
      type: 'button',
      className: 'pinned',
      'data-tag': tag,
      'aria-pressed': String(shortcutActive(tagValues(tag))),
    }, `${tag} `, el('span', { className: 'shortcut-count' }, searchItems(all, tagValues(tag)).length.toLocaleString('fr')))));
    const current = form.elements.etiquette.value;
    const pin = form.querySelector('.pin-tag');
    const isPinned = pinnedList.includes(current);
    pin.hidden = !current || (!isPinned && pinnedList.length >= 6); // six raccourcis épinglés au plus
    pin.textContent = isPinned ? `Retirer « ${current} » des raccourcis` : `Épingler « ${current} » en raccourci`;
    pin.dataset.pinned = String(isPinned);
  }

  // ——— S72 : d'un nom de la fiche aux volumes qui le partagent ; Retour ramène à la fiche, là où l'on était ———
  let origin = null; // { fields, id, scrollY }
  const browseLayer = createLayer(() => {
    if (!origin) return;
    const { fields, id, scrollY } = origin;
    origin = null;
    setFilters(fields, { focus: false });
    window.scrollTo(0, scrollY);
    if (id && getItems().some((item) => item.id === id)) select(id);
  });
  function browse(criteria) {
    const before = origin ?? { fields: Object.fromEntries(new FormData(form)), id: selectedId, scrollY: window.scrollY };
    select(null);
    setFilters({ query: '', possession: '', ...criteria });
    window.scrollTo(0, 0);
    origin = before;
    browseLayer.sync(true);
  }

  // ——— S72 : recherches gardées, en raccourcis ———
  const currentCriteria = () => Object.fromEntries([['query', queryInput.value.trim()], ...FILTERS.map(({ name }) => [name, form.elements[name].value])]
    .filter(([name, value]) => value !== (FILTERS.find((filter) => filter.name === name)?.initial ?? '')));
  const sameCriteria = (a, b) => Object.keys({ ...a, ...b }).every((name) => (a[name] ?? null) === (b[name] ?? null));
  /** Le choix d'une liste peut manquer dans une autre bibliothèque (étiquette, éditeur…) : la recherche n'y est pas montrée. */
  const available = (criteres) => FILTERS.every(({ name, dynamic }) => !dynamic || !criteres[name] || [...form.elements[name].options].some(({ value }) => value === criteres[name]));

  /** Nom proposé : le texte cherché, puis les choix posés, tels qu'ils s'affichent. */
  function suggestedName(criteres) {
    const words = FILTERS.filter(({ name }) => criteres[name]).map(({ name, options }) => options[criteres[name]] ?? criteres[name]);
    return [criteres.query, ...words].filter(Boolean).join(', ').slice(0, SEARCH_NAME_MAX);
  }

  function showSavedSearches(all) {
    const saved = getSettings().recherches ?? [];
    const now = currentCriteria();
    const current = saved.find(({ criteres }) => sameCriteria(criteres, now));
    form.querySelector('.saved-searches').replaceChildren(...saved.filter(({ criteres }) => available(criteres)).map((search) => el('button', {
      type: 'button', className: 'saved', 'data-saved': search.nom, 'aria-pressed': String(search === current),
    }, `${search.nom} `, el('span', { className: 'shortcut-count' }, searchItems(all, { possession: 'chez_moi', ...search.criteres }).length.toLocaleString('fr')))));
    const known = !current && !queryInput.value.trim() && (SHORTCUTS.some(({ values }) => shortcutActive(values))
      || (getSettings().raccourcis ?? []).some((tag) => shortcutActive(tagValues(tag))));
    keepSearch.hidden = !current && (!Object.keys(now).length || known || saved.length >= MAX_SAVED_SEARCHES);
    keepSearch.textContent = current ? `Oublier « ${current.nom} »` : 'Garder cette recherche';
    keepSearch.dataset.current = current?.nom ?? '';
    keepSearch.setAttribute('aria-expanded', String(!saveForm.hidden));
    if (keepSearch.hidden || current) saveForm.hidden = true;
  }

  function askSearchName() {
    const criteres = currentCriteria();
    const input = el('input', { type: 'text', id: 'save-search-name', maxLength: SEARCH_NAME_MAX, value: suggestedName(criteres), required: true, autocomplete: 'off' });
    const error = el('p', { className: 'note', role: 'alert' });
    saveForm.replaceChildren(
      el('label', { htmlFor: input.id }, 'Nom du raccourci'),
      el('div', { className: 'save-search-row' }, input, el('button', { className: 'primary' }, 'Garder'),
        el('button', { type: 'button', className: 'link', onclick: () => { saveForm.hidden = true; update(); keepSearch.focus(); } }, 'Annuler')), error);
    saveForm.onsubmit = (event) => {
      event.preventDefault();
      const nom = input.value.replace(/\s+/g, ' ').trim();
      const saved = getSettings().recherches ?? [];
      if (!nom || saved.some((search) => search.nom.toLocaleLowerCase('fr') === nom.toLocaleLowerCase('fr'))) {
        error.textContent = nom ? 'Un raccourci porte déjà ce nom.' : 'Donnez un nom.';
        input.focus();
        return;
      }
      saveForm.hidden = true;
      saveSettings({ ...getSettings(), recherches: [...saved, { nom, criteres: currentCriteria() }] });
      update();
      form.querySelector(`[data-saved="${CSS.escape(nom)}"]`)?.focus();
    };
    saveForm.hidden = false;
    keepSearch.setAttribute('aria-expanded', 'true');
    input.focus();
    input.select();
  }

  function forgetSearch(nom) {
    const before = getSettings().recherches ?? [];
    saveSettings({ ...getSettings(), recherches: before.filter((search) => search.nom !== nom) });
    update();
    keepSearch.focus();
    offerUndo(`« ${nom} » retiré des raccourcis.`, () => { saveSettings({ ...getSettings(), recherches: before }); if (root.contains(form)) update(); });
  }

  /** Raccourci actif : ses valeurs sont posées et les autres filtres sont à leur valeur par défaut. */
  function shortcutActive(values) {
    return FILTERS.every(({ name, initial }) => form.elements[name].value === (values[name] ?? initial));
  }
  form.addEventListener('click', (event) => {
    if (event.target.closest('[data-next]')) {
      if (picks) {
        picks = null;
        update();
      } else openNextRead();
      return;
    }
    if (event.target.closest('.keep-search')) {
      if (keepSearch.dataset.current) forgetSearch(keepSearch.dataset.current);
      else askSearchName();
      return;
    }
    const savedButton = event.target.closest('[data-saved]');
    if (savedButton) {
      const { criteres } = getSettings().recherches.find(({ nom }) => nom === savedButton.dataset.saved);
      const active = sameCriteria(criteres, currentCriteria());
      setFilters(active ? { query: '' } : { query: '', ...criteres }, { focus: false });
      form.querySelector(`[data-saved="${CSS.escape(savedButton.dataset.saved)}"]`)?.focus(); // redessiné
      return;
    }
    const pin = event.target.closest('.pin-tag');
    if (pin) {
      const tag = form.elements.etiquette.value;
      const raccourcis = getSettings().raccourcis ?? [];
      const next = pin.dataset.pinned === 'true' ? raccourcis.filter((value) => value !== tag) : [...raccourcis, tag];
      saveSettings({ ...getSettings(), raccourcis: next });
      update();
      pin.focus();
      return;
    }
    const button = event.target.closest('[data-shortcut], [data-tag]');
    if (!button) return;
    const { values } = button.dataset.tag != null ? { values: tagValues(button.dataset.tag) } : SHORTCUTS[Number(button.dataset.shortcut)];
    const active = shortcutActive(values);
    setFilters(active ? {} : values, { focus: false });
  });
  // Clic droit, touche Menu (S23) : statut, PDF, fiche. L'appui maintenu sélectionne et ouvre ce menu (S28) :
  // le menu natif du navigateur qui l'accompagne sur téléphone est retenu.
  content.addEventListener('contextmenu', (event) => {
    const marker = event.target.closest(MARKERS);
    if (!marker) return;
    if (hold || swallowClick || picking || event.pointerType === 'touch') {
      event.preventDefault();
      if (hold) longPress(marker); // le menu natif arrive avant la fin du délai
      return;
    }
    const item = getItems().find(({ id }) => id === marker.dataset.id);
    if (!item || marker.matches('.row-title, .notice')) return;
    event.preventDefault();
    openQuickMenu(marker, item, { onOpenRecord: (id) => select(id) });
  });
  // Frappe rapide dans une grande collection : une seule mise à jour par image affichée.
  let pendingFrame = 0;
  const onInput = () => {
    if (pendingFrame) return;
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      update();
      closeIfHidden();
    });
  };
  form.addEventListener('input', onInput);
  searchLine.addEventListener('input', onInput); // hors du formulaire : l'événement ne remonte pas jusqu'à lui
  // S84 (F3) : exemples montrés tant que le champ est vide et que le focus est dans la ligne de recherche.
  const syncHints = () => {
    const wanted = !queryInput.value && searchLine.contains(document.activeElement);
    if (wanted && searchHints.hidden) {
      const examples = searchExamples(getItems());
      searchHints.replaceChildren(...(examples.length ? ['Essayez\u00a0: ', ...examples.flatMap((query, index) => [index ? ' · ' : '',
        el('button', { type: 'button', className: 'link', onmousedown: (event) => event.preventDefault(), onclick: () => { queryInput.value = query; update(); queryInput.focus(); syncHints(); } }, query)]), '. '] : []),
        'Un «\u00a0-\u00a0» devant un mot l\'exclut ; un état («\u00a0en cours\u00a0», «\u00a0prêtés\u00a0») mène à sa vue.');
    }
    searchHints.hidden = !wanted;
  };
  queryInput.addEventListener('focus', syncHints);
  queryInput.addEventListener('input', syncHints);
  searchLine.addEventListener('focusout', () => setTimeout(syncHints));
  form.addEventListener('reset', () => setTimeout(() => { update(); closeIfHidden(); })); // après la remise à zéro des champs
  form.addEventListener('submit', (event) => event.preventDefault());
  // S45 : onglet de la Collection touché alors qu'on y est — retour à l'état de départ de l'écran (app.js remonte).
  const onReselect = () => {
    closeQuickMenu();
    if (picking) setPicking(false, [], { focus: false });
    showDisplay(false);
    showFilters(false);
    if (!selectedId || leaveEdit()) return;
    if (history.state?.ailleurs) replaceStep(null, '#/'); // ouverte depuis un autre écran : on reste ici, sans y revenir
    select(null);
  };
  root.addEventListener('reselect', onReselect); // root (#view) sert à chaque écran : retiré au départ
  root.onkeydown = (event) => {
    // S45 : flèches gauche et droite dans la fiche (hors champs et groupes de boutons) : volume voisin.
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && selectedId && record.contains(event.target)
      && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
      && !event.target.closest('input, textarea, select, [contenteditable], [role="group"], [role="radiogroup"], [role="toolbar"], [role="menu"]')
      && stepRecord(event.key === 'ArrowRight' ? 1 : -1)) {
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape' && selectedId) {
      if (!leaveEdit()) close();
    }
    else if (event.key === 'Escape' && picking) setPicking(false); // un panneau ouvert se referme d'abord (bulk-bar.js)
  };

  /**
   * Replis demandés ici (S38) : la vue change sans être redessinée, puis le réglage est enregistré ; la signature
   * notée d'abord évite que l'abonnement redessine tout. Les mouvements sont en CSS (hauteur, ou largeur des dos en
   * tablettes continues) : une View Transition figeait l'écran tant qu'elle n'était pas finie.
   */
  function applyFolds(keys) {
    shown.folds = foldSignature(keys);
    syncFolds(root, new Set(keys), { animate: true }); // root : les outils sont sur la ligne des filtres
    saveSettings({ ...getSettings(), etageresRepliees: keys });
  }

  /**
   * S191 : ouvre le volume que dit l'adresse. Depuis un autre écran, la fiche prend l'étape où l'on arrive : Retour y ramène d'un seul geste (S131).
   * Sinon (favori, lien reçu, adresse tapée ici), la Collection est glissée dessous : fermer la fiche y mène au lieu de quitter l'application.
   */
  let arriving = cameFromScreen() && !recordInHistory() && Boolean(volumeOf(location.hash));
  let sought = null; // demandé et pas encore trouvé : les volumes arrivent encore, ou il est dans une autre bibliothèque
  let looking = false;
  let gone = false;
  async function openAddress(id) {
    sought = id;
    if (getItems().some((item) => item.id === id)) {
      sought = null;
      lost.hidden = true;
      if (arriving) replaceStep({ fiche: id, ficheCouche: 0, ailleurs: true }, volumeHref(id));
      else replaceStep(null, '#/');
      arriving = false;
      select(id);
      keepInView(id, { instant: true });
      return;
    }
    if (looking || (getSync().fromCache && navigator.onLine)) return; // le serveur n'a pas tout dit : au prochain changement du magasin
    looking = true;
    const others = await getAllLibrariesItems();
    looking = false;
    if (gone || sought !== id || getItems().some((item) => item.id === id)) return;
    const other = others.find(({ library: { id: place }, items }) => place !== getLibrary()?.id && items.some((item) => item.id === id));
    if (other) { selectLibrary(other.library.id); return; } // l'écran se redessine ; l'adresse n'a pas changé
    sought = null;
    arriving = false;
    replaceStep(null, '#/');
    lost.textContent = others.some(({ unreadable }) => unreadable) ? 'Ce volume n\'est pas dans cette bibliothèque, et une autre n\'a pas pu être lue. Réessayez avec une connexion.'
      : 'Ce volume n\'est dans aucune de vos bibliothèques : il a été supprimé, ou son adresse vient d\'une bibliothèque à laquelle vous n\'avez pas accès.';
    lost.hidden = false;
    requestAnimationFrame(() => lost.scrollIntoView({ block: 'center' })); // après le retour en haut d'app.js, ou loin dans la Collection
  }

  // S44 (C4) : retour sur la Collection, telle qu'on l'avait laissée.
  const library = getLibrary()?.id ?? null;
  if (searchToRun) {
    kept = null;
    queryInput.value = searchToRun.text;
    if (searchToRun.vue && searchToRun.vue !== viewOf(getSettings())) saveSettings(withView(getSettings(), searchToRun.vue));
    searchToRun = null;
  }
  if (kept?.library === library) {
    refreshDynamicFilters(form, getItems()); // les choix d'abord, pour pouvoir y remettre les valeurs
    for (const [name, value] of Object.entries(kept.fields)) setControl(form.elements[name], value);
    for (const { name, initial } of FILTERS) if (form.elements[name].selectedIndex < 0) form.elements[name].value = initial;
    for (const family of kept.expanded) expanded.add(family);
    Object.assign(sort, kept.sort);
  }
  update();
  computeMissingColors();
  // S83 : volumes ajoutés au Scanner, sélectionnés ; les filtres reviennent à ceux qui les montrent.
  const toPick = pickToStart && pickToStart.ids.filter((id) => getItems().some((item) => item.id === id));
  const pickRequest = pickToStart;
  pickToStart = null;
  if (toPick?.length) {
    setFilters(pickRequest.possession === 'wishlist' ? { possession: 'wishlist' } : {}, { focus: false });
    setPicking(true, toPick);
    requestAnimationFrame(() => markerFor(toPick[0])?.scrollIntoView({ block: 'center' })); // après le retour en haut d'app.js
  }
  // Fiche laissée ouverte (Retour depuis un autre écran, rechargement), ou demandée par son adresse (lien d'un autre écran, favori, message).
  const wanted = toPick?.length ? null : recordInHistory() ?? volumeOf(location.hash);
  if (wanted && !recordInHistory()) openAddress(wanted);
  else if (wanted && getItems().some((item) => item.id === wanted)) {
    select(wanted);
    keepInView(wanted, { instant: true });
  } else {
    if (recordInHistory()) replaceStep(null, '#/');
    // Après le retour en haut de page de app.js, avant l'affichage.
    if (kept?.library === library && kept.scrollY) requestAnimationFrame(() => window.scrollTo(0, kept?.scrollY ?? 0));
  }
  let requests = getRequests();
  const unsubscribe = subscribe(() => {
    if (sought && !selectedId) openAddress(sought); // S191
    if (getUpkeep() !== upkeepShown) showCollation(narrowed); // S140 : lu après les volumes, ou changé sur un autre appareil
    let requestsChanged = false;
    if (requests !== getRequests()) { // S78 : réponse reçue, fiche ouverte
      requests = getRequests();
      requestsChanged = true;
      if (selectedId && record.dataset.mode !== 'edit') select(selectedId);
    }
    const { rangement, meuble, murTaille } = getSettings();
    const vue = viewOf(getSettings());
    const items = getItems();
    if (vue !== shown.vue || rangement !== shown.rangement || meuble !== shown.meuble || murTaille !== shown.murTaille || themeOf(getSettings()) !== shown.theme) {
      // Le bouton pressé disparaît parfois (rangement masqué en liste) : le focus reste dans la barre.
      const focused = document.activeElement?.dataset?.setting;
      withTransition(() => {
        update();
        if (focused) form.querySelector(`[data-setting="${focused}"][aria-pressed="true"]`)?.focus();
      }, content);
    } else if (items !== shown.items) {
      const before = shown.library === getLibrary()?.id ? shown.items : null;
      update();
      showChanges(content, before, items, getSettings().style); // S160
      computeMissingColors();
    } else if (foldSignature(getSettings().etageresRepliees) !== shown.folds) {
      update(); // S37 : étagère repliée ou dépliée sur un autre appareil (ici, applyFolds a déjà tout fait)
    } else if (vue === 'archipel' && placesKey(readPlaces()) !== islandPlaces) {
      update(); // S111 : places lues, ou carte refaite sur un autre appareil
    } else if (picks && tripsKey() !== tripsShown) {
      update(); // S169 : « Une autre », ou une expédition changée sur un autre appareil ; sans cela, la carte ne changeait qu'au redessin suivant
    } else if (requestsChanged) {
      update(); // S85 : un prêt d'ami accordé ou rendu change « À rendre »
    }
  });
  return () => {
    gone = true;
    clearTimeout(recount);
    passage.finish();
    dropBesides();
    kept = { library, fields: Object.fromEntries(new FormData(form)), expanded: [...expanded], sort: { ...sort }, scrollY: window.scrollY };
    taking.finish();
    gestures.end();
    unsubscribe();
    stopMenuButton();
    stopBack();
    root.removeEventListener('reselect', onReselect);
    window.removeEventListener('beforeunload', onBeforeUnload);
    phoneQuery.removeEventListener('change', onScreenChange);
    wideQuery.removeEventListener('change', onWideChange);
    document.removeEventListener('touchstart', onSwipeStart);
    window.removeEventListener('pointermove', onGripMove);
    window.removeEventListener('pointerup', onGripEnd);
    window.removeEventListener('pointercancel', onGripEnd);
    document.documentElement.classList.remove('is-holding', 'is-carrying');
  };
}
