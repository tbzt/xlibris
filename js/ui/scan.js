// Scanner, un seul parcours (S188) : un code ou un titre est d'abord cherché dans la copie locale ; trouvé, rien n'est écrit. Sinon les sources
// donnent une fiche à ajouter ; tout objet scanné reste dans la file jusqu'à son ajout (S52, queue-panel.js). En consultation : la réponse seule.

import { alreadyHere } from '../already.js';
import { issueText, issueTitle, nextIssue, parseIssue, periodText, sameIssue, titleWithTome, tomeText } from '../issues.js';
import { knownPeriodicals, matchPeriodicals, periodicalId, resolveTitle } from '../periodicals.js';
import { joinPress, parsePress, pressMemory, readIssue, samePressTitle, splitPress, titlesForPress } from '../press-code.js';
import { searchPeriodicals } from '../sources/bnf.js';
import { magazineForm } from './magazine-form.js';
import { arrivalOf, arrivedOn, entryArrival } from '../arrival.js';
import { asTheyCome } from '../arrivals.js';
import { localDay } from '../day.js';
import { friendsWith } from '../circle.js';
import { circleNote } from './circle.js';
import { createLayer } from './back-stack.js';
import { ageText, durationText, playersText } from '../games.js';
import { isPeriodical, parseCode } from '../isbn.js';
import { currentLoan } from '../item-edit.js';
import { completeLate } from '../completion.js';
import { agreeingChoice, asOtherEdition, attachPdf, buildItem, consistentPicks, detectedKind, mergeCandidates, withPdf, withPrintedPrice } from '../merge.js';
import { cloudService, identifyPdf } from '../pdf.js';
import { probablePublisher } from '../publisher.js';
import { getRelay } from '../keys.js';
import { bookshopSearchLinks, fromClip, fromUrl as fromProductPage, isKnownPage, pageSearchLinks } from '../sources/productpage.js';
import { canReadClipboard, clipFromClipboard, isClip, parseClip } from '../pageclip.js';
import { ADD_CHOICES, isMusicType, kindLabel, rayonOfType, resolveKind } from '../catalog.js';
import { POSSESSION_LABELS } from '../schema.js';
import { rankCandidates } from '../ranking.js';
import { findByCode } from '../search.js';
import { SOURCE_LABELS, activeSources, currentKeys, sourcePhrase, sourcesForCode } from '../sources/index.js';
import { hasCamera, detectCode, startCamera } from '../scanner.js';
import { verdictAcross } from '../libraries.js';
import { BORROW_DAYS, addDays, borrow, knownLenders, readOnSite } from '../borrow.js';
import { alignCampaign, campaignMembers, deliveryText, isAwaited, knownCampaigns, placeOrder, receiveOrder, receiveWith } from '../orders.js';
import { campaignFromPage, campaignFromUrl, campaignTarget, isCampaignPage, readCampaign } from '../sources/campaign.js';
import { orderFields } from './order-form.js';
import { lotEditor } from './lot-form.js';
import { lotMeta } from '../lots.js';
import { leatherFromCover } from '../cover-color.js';
import { markWanted } from '../duplicates.js';
import { photoToDataUrl } from '../photo.js';
import { formatNumbers, numberOf, seriesDocId } from '../series.js';
import { seriesHref } from './series-album.js';
import { rangeHref } from './range.js';
import { inFamily } from '../deduce.js';
import { supposedType } from '../filing.js';
import { answersOf, choicesOf, settleAll } from '../choices.js';
import { distinctions, triage } from '../triage.js';
import { queuedMatches } from '../burst.js';
import { parseTitleQuery, sameWork, sameWorkText, verdictByTitle, workBadge } from '../verify.js';
import {
  addItem, addItems, canEditLibrary, deleteBurstEntries, getAllLibrariesItems, getBurst, getFriendCatalogues, getItems, getItem, getLibraries, getLibrary, getPeriodicals, getSettings, getSync, getUpkeep, getUser, putBurstEntry, putItems, saveItem, savePeriodical, savePhoto, saveSettings, subscribe,
} from '../store.js';
import { volumeHref } from '../volume-link.js';
import { choiceBoard } from './choice-board.js';
import { coverChoices } from './trust-view.js';
import { mountArrivalChoice } from './arrival-choice.js';
import { MAGAZINE, dropPhotos, forgetPhotos, keepPhoto, notePhoto, photosFor } from '../page-photos.js';
import { PAGE_LINES, bookClues, knownNames, magazineClues } from '../page-clues.js';
import { readKept } from '../page-reading.js';
import { findCodes, linesOf, photoSources, splitAuthors } from '../page-text.js';
import { TEXTS_MAX, TEXT_MAX } from '../texts.js';
import { addTextTo, waitingPanel } from './page-texts.js';
import { openTextDesk } from './text-desk.js';
import { el } from './dom.js';
import {
  claimCode, dropEntry, enqueueCode, entryTitle, keepObject, keepPress, mountQueuePanel, nextToConfirm, patchEntry, processQueue, queueEntries, queueEntry, settleEntry, withPressTitles,
} from './queue-panel.js';
import { offerUndo, offerUndoAdd } from './undo.js';
import { cutShelving, shelveAdded } from './shelve-scene.js';
import { placeText } from '../finds.js';
import { capitalize } from '../words.js';
import { formatDay, plural } from './view-helpers.js';

const HISTORY_SIZE = 5;
const PAGE_TARGETS = [['auteurs', 'Auteurice'], ['editeur', 'Éditeur'], ['annee', 'Année']]; // S172 : ce qu'une page lue peut donner, avec le titre
const MANUAL_FIELDS = [...PAGE_TARGETS, ['serie', 'Série'], ['tome', 'Tome']]; // S187

const loanText = (item) => {
  const loan = currentLoan(item);
  if (loan) return `, prêté à ${loan.a} depuis le ${formatDay(loan.depuis)}`;
  if (isAwaited(item)) return item.commande?.livraison ? `, ${deliveryText(item, today())}` : ''; // S57
  const { emprunt } = item; // S29 : médiathèque
  if (item.possession !== 'emprunte' || !emprunt) return '';
  return emprunt.rendu ? ` à « ${emprunt.lieu} », rendu le ${formatDay(emprunt.rendu)}` : ` à « ${emprunt.lieu} », à rendre le ${formatDay(emprunt.retour)}`;
};
const today = () => localDay();
const summaryOf = ({ type, meta }) => titleWithTome(meta, type);
const factsOf = (meta) => [meta.auteurs?.join(', '), meta.editeur, meta.collection, meta.annee, meta.pages && `${meta.pages}\u00a0p.`,
  playersText(meta), durationText(meta), ageText(meta)] // S35 : jeux
  .filter(Boolean).join(' · ');

/** Précisions d'un résultat de recherche (S50) : ce qui distingue deux fiches de même titre. */
const distinctionsOf = (meta) => [meta.gamme && `gamme ${meta.gamme}`, meta.edition, meta.titreOriginal && `traduit de « ${meta.titreOriginal} »`].filter(Boolean).join(' · ');

/** Catégorie qui s'ajoute comme un livre (livre, BD, JdR…), et non comme un disque, un film ou un jeu. */
const isBookKind = (kind) => ADD_CHOICES.livre.some(([value]) => value === resolveKind(kind).type);

// Volumes des autres bibliothèques, chargés à l'ouverture du scanner (mode Vérifier).
let otherGroups = [];

/** Bibliothèque affichée d'abord, puis les autres (chargées à l'ouverture du Scanner). */
function verifyGroups() {
  const active = getLibrary();
  return [{ library: active ?? { id: '', nom: '' }, items: getItems() }, ...otherGroups.filter(({ library }) => library.id !== active?.id)];
}

/** Ce que désigne un code de presse (S171) : { titles: titres connus possibles, title: le seul, sinon null, lu: readIssue }. */
function pressTitle(press, items) {
  const titles = titlesForPress(knownPeriodicals(items, getPeriodicals()), press);
  const title = titles.length === 1 ? titles[0] : null;
  return { titles, title, lu: readIssue(press, title ?? {}) };
}

/** Verdict d'un magazine : ce numéro quand le code le dit, sinon le titre seul. */
function verdictForPress(press) {
  const groups = verifyGroups();
  const { title, lu } = pressTitle(press, groups.flatMap(({ items }) => items));
  const code = joinPress(press);
  if (!title || lu.numero == null) {
    const verdict = verdictAcross(groups, (items) => (title ? items.filter((item) => title.volumes.includes(item)) : samePressTitle(items, press)));
    if (verdict.found.length) verdict.text = 'Magazine déjà présent : vérifiez le numéro'; // S50
    return { ...verdict, label: title ? title.nom : `Code de magazine ${press.ean}`, code };
  }
  const wanted = { type: 'magazine', meta: { serie: title.nom, tome: String(lu.numero) } };
  const verdict = verdictAcross(groups, (items) => items.filter((item) => sameIssue(item, wanted)));
  return { ...verdict, label: `${issueTitle(title.nom, lu.numero)}${lu.sur ? '' : ' (numéro d\'après le code, à vérifier sur la couverture)'}`, code };
}

/** Ni ce code, ni le même titre sous un autre. */
const absentText = () => verdictAcross(verifyGroups(), () => []).text;

/** Verdict du mode Vérifier, sur toutes les bibliothèques : possédé l'emporte sur wishlist, ici sur ailleurs. */
function verdictFor(code) {
  const press = parsePress(code);
  if (press) return verdictForPress(press); // S171
  const parsed = parseCode(code);
  if (!parsed) return { kind: 'invalide', text: `Code non reconnu : ${code}`, found: [] };
  const label = parsed.kind === 'isbn' ? `ISBN ${parsed.isbn13}` : `Code ${parsed.code}`;
  const verdict = verdictAcross(verifyGroups(), (items) => findByCode(items, parsed.code));
  // S187 : un autre exemplaire du même titre porte un autre code ; tant que son titre n'est pas connu, on ne dit que ce que l'on sait.
  return { ...verdict, ...(verdict.kind === 'absent' ? { text: CODE_UNKNOWN } : {}), label, code: parsed.code };
}
const CODE_UNKNOWN = 'Ce code n\'est pas chez vous';

/** Code tel que l'attendent les sources : ISBN-13, EAN, UPC complété d'un zéro. */
const lookupValue = (parsed) => (parsed.kind === 'isbn' ? parsed.isbn13 : (parsed.kind === 'upc' ? `0${parsed.code}` : parsed.code));

/**
 * Même œuvre, autre édition (S34) : un livre lu à la médiathèque ou possédé en poche, retrouvé par son titre,
 * son tome et son auteur, dans toutes les bibliothèques ; les volumes qui portent déjà le code sont écartés.
 * Retour : phrase d'alerte, ou null.
 */
function sameWorkNote(type, meta, code = null) {
  const items = verifyGroups().flatMap(({ items: members }) => members).filter((item) => !code || !findByCode([item], code).length);
  return sameWorkText(sameWork(items, { type: resolveKind(type || 'livre').type, meta }, rayonOfType), formatDay);
}
/** Repère d'un résultat de recherche par titre (S34) : la même œuvre est-elle déjà possédée, lue, souhaitée ? */
function resultBadge({ type, meta }) {
  const matches = sameWork(verifyGroups().flatMap(({ items }) => items), { type: resolveKind(type || 'livre').type, meta }, rayonOfType);
  const badge = workBadge(matches);
  return badge ? el('span', { className: 'work-badge' }, badge) : '';
}
/** S195 : ce que l'on a déjà de sa série, de sa gamme, des mêmes personnes ; null s'il n'y a rien à dire. */
function aroundList(type, meta) {
  const lines = alreadyHere(verifyGroups().flatMap(({ items }) => items), { type: resolveKind(type || 'livre').type, meta });
  return lines.length ? el('ul', { className: 'verdict-around' }, ...lines.map((line) => el('li', {}, line))) : null;
}
const sameWorkBox = (text) => text && el('div', { className: 'same-work', role: 'status' }, el('p', {}, text));

/** Verdict par titre (S20), avec l'état des séries reconnues. */
function verdictForTitle(text) {
  const verdict = verdictByTitle(verifyGroups(), text);
  return { ...verdict, text: verdict.suggestion ? 'Introuvable sous cette orthographe' : verdict.text, label: `Titre « ${text} »`, title: text };
}

/** Fraîcheur de la copie consultée (S20) : à jour si le serveur répond, sinon date de la dernière réception. */
function freshness() {
  const { fromCache, syncedAt } = getSync();
  if (navigator.onLine && !fromCache) return 'Copie à jour.';
  if (!syncedAt) return 'Copie locale : date de mise à jour inconnue sur cet appareil.';
  const date = new Date(syncedAt);
  const hour = date.toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');
  return `${navigator.onLine ? 'Synchronisation en cours ; copie' : 'Hors ligne ; copie'} du ${formatDay(localDay(syncedAt))} à ${hour}.`;
}

const FOUND_SHOWN = 8;

function seriesLine({ serie, possedes, wishlist, attendus, manquants, type }) {
  const magazine = type === 'magazine';
  const some = magazine ? 'n°' : `tome${possedes.length > 1 ? 's' : ''}`; // S170
  return [
    `${serie} : `,
    possedes.length ? `${some} ${formatNumbers(possedes)} possédé${possedes.length > 1 ? 's' : ''}` : magazine ? 'aucun numéro possédé' : 'aucun tome possédé',
    attendus.length ? ` ; ${formatNumbers(attendus)} déjà commandé${attendus.length > 1 ? 's' : ''}` : '',
    wishlist.length ? ` ; ${formatNumbers(wishlist)} en wishlist` : '',
    manquants.length ? ` ; manque${manquants.length > 1 ? 'nt' : ''} ${formatNumbers(manquants)}` : '',
    '.',
  ].join('');
}

/** 5.6 → « 5,60 » ; 39 → « 39 » (S41, D22). */
const euros = (amount) => (Number.isInteger(amount) ? String(amount) : amount.toFixed(2)).replace('.', ',');

/** S44 : rien sous cette orthographe, mais un titre proche existe — à lever avant de croire le volume absent. */
const suggestionBox = (suggestion, onSearch) => el('div', { className: 'same-work' },
  el('p', {}, 'Vouliez-vous dire ', el('button', { type: 'button', className: 'link', onclick: () => onSearch(suggestion) }, suggestion), '\u00a0?'));

/** S83 (F7) : objets de la file qui répondent, avec la date du scan et, s'il y en a plusieurs, leur bibliothèque. */
function queuedList(queued) {
  const names = new Map(getLibraries().map(({ id, nom }) => [id, nom]));
  const several = getLibraries().length > 1;
  return el('ul', { className: 'verdict-found' }, ...queued.slice(0, FOUND_SHOWN).map((entry) => el('li', {},
    `${entryTitle(entry)} — dans la file depuis le ${formatDay(localDay(entry.ajoute))}${several && names.has(entry.bibliotheque) ? ` (« ${names.get(entry.bibliotheque)} »)` : ''}`)));
}

function verdictCard({ kind, text, label, found, series = [], suggestion = null, queued = [] }, action = null, onSearch = null) {
  const several = getLibraries().length > 1;
  const shown = found.slice(0, FOUND_SHOWN);
  return el('div', { className: `verdict verdict-${suggestion ? 'emprunte' : kind}` },
    el('p', { className: 'verdict-text' }, text),
    suggestion && suggestionBox(suggestion, onSearch),
    label && el('p', { className: 'note' }, label),
    // S41 (D21) : un volume de la bibliothèque affichée ouvre sa fiche dans la Collection.
    shown.length ? el('ul', { className: 'verdict-found' }, ...shown.map(({ item, library }) => {
      const text = `${summaryOf(item)} — ${POSSESSION_LABELS[item.possession]}${several ? ` (« ${library.nom} »)` : ''}${loanText(item)}`;
      if (library.id !== (getLibrary()?.id ?? '')) return el('li', {}, text);
      return el('li', {}, el('a', { href: volumeHref(item.id) }, text));
    })) : null,
    found.length > shown.length ? el('p', { className: 'note' }, `… et ${plural(found.length - shown.length, 'autre volume')} : précisez le titre.`) : null,
    queued.length ? queuedList(queued) : null,
    queued.length ? el('p', { className: 'note' }, 'Gardé en attente, mais pas encore dans la bibliothèque : vous l\'avez peut-être déjà.') : null,
    series.length ? el('ul', { className: 'verdict-series' }, ...series.map((entry) => el('li', {}, seriesLine(entry)))) : null,
    kind === 'invalide' ? null : el('p', { className: 'note' }, freshness()),
    action);
}

/** Code-barres dessiné (S69), décoratif : largeurs fixes, aucun vrai code. */
function barcode() {
  const node = el('span', { className: 'barcode', 'aria-hidden': 'true' });
  node.append(...[2, 1, 3, 1, 1, 4, 2, 1, 1, 2, 3, 1, 2, 4, 1, 1, 2, 1, 3].map((width) => {
    const bar = el('i');
    bar.style.flexGrow = width;
    return bar;
  }));
  return node;
}

/** Explication technique repliée (S25, revue UX U6) : le geste reste visible, le « pourquoi » attend qu'on le demande. */
const why = (...content) => el('details', { className: 'why' }, el('summary', {}, 'Pourquoi ?'), ...content.map((text) => el('p', { className: 'note' }, text)));

// Raccourci d'application (S24) : la caméra s'ouvre au prochain affichage du Scanner, une fois.
let pendingLaunch = false;
export function queueScanLaunch() {
  pendingLaunch = true;
}

/** Titre cherché en vain dans la Collection (S44) : cherché dans les sources au prochain affichage, pour l'ajouter. */
let pendingSearch = null;
export function queueScanSearch(text) {
  pendingSearch = text;
}

/** Page ou texte reçu du menu « Partager » (S74, js/share.js) : lu au prochain affichage du Scanner. */
let pendingShared = null;
export function queueScanShared(content) {
  pendingShared = content;
}

export function renderScan(root) {
  const shared = pendingShared;
  pendingShared = null;
  const searched = pendingSearch;
  pendingSearch = null;
  const launch = pendingLaunch;
  pendingLaunch = false;
  otherGroups = [];
  if (getLibraries().length > 1) getAllLibrariesItems().then((groups) => { otherGroups = groups; }).catch(() => {});
  let stopCamera = null;
  let lookupToken = 0;
  const history = [];

  const video = el('video', { className: 'scan-video', hidden: true, 'aria-label': 'Image de la caméra' });
  const cameraButton = el('button', { type: 'button', className: 'primary' }, 'Activer la caméra');
  // S69 : au style Cabinet, le viseur ouvre l'écran, avec un code-barres dessiné tant que la caméra dort.
  const phone = window.matchMedia('(max-width: 40rem)').matches; // S148 : le viseur dans les trois styles, sur tous les écrans
  const heading = el('h1', {}, 'Ajouter ou vérifier');
  const viewfinder = hasCamera() ? el('div', { className: 'viewfinder' }, barcode(), video, cameraButton) : null;
  const photoInput = el('input', { type: 'file', id: 'scan-photo', accept: 'image/*', className: 'visually-hidden' });
  const pdfInput = el('input', { type: 'file', id: 'scan-pdf', accept: 'application/pdf,.pdf', className: 'visually-hidden' });
  const pdfBox = el('div', { className: 'scan-pdf' });
  let pdfContext = null; // { fileName, pages, link, paper } tant qu'un PDF est en cours d'identification
  const query = el('input', { id: 'scan-query', type: 'search', autocomplete: 'off', inputMode: 'text' });
  const queryLabel = el('label', { htmlFor: 'scan-query' });
  // S36 (1.20.2) : la fiche copiée par le favori se lit dans le presse-papiers, sans passer par le clavier.
  // Libellé court sur téléphone (S40) : le nom complet reste lu par les lecteurs d'écran.
  const twoLabels = (long, short) => [el('span', { className: 'label-long' }, long), el('span', { className: 'label-short', 'aria-hidden': 'true' }, short)];
  const clipButton = canReadClipboard() ? el('button', { type: 'button', className: 'clip-paste' }, ...twoLabels('Coller la fiche', 'Coller')) : null;
  // S40 (revue design n° 3, D10) : « Coller la fiche » rejoint les autres entrées (caméra, photo, PDF) ; le champ et
  // « Chercher » tiennent sur une ligne.
  const form = el('form', { className: 'field' }, queryLabel,
    el('div', { className: 'field-row' }, query, el('button', {}, 'Chercher')));
  // S57 : une précommande n'a ni code-barres ni notice ; une adresse collée ci-dessus mène au même formulaire.
  const orderEntry = el('p', { className: 'note order-entry' }, 'Commandé, pas encore arrivé\u00a0? ',
    el('button', { type: 'button', className: 'link', onclick: () => { setContext(); renderOrder(); } }, 'Noter une souscription ou une commande'));
  // S170 : un magazine n'a de notice nulle part ; son titre et son numéro suffisent.
  const magazineEntry = el('p', { className: 'note order-entry' }, 'Un magazine\u00a0? ',
    el('button', { type: 'button', className: 'link', onclick: () => { setContext(); renderMagazine(); } }, 'Ajouter par son titre et son numéro'));
  // S41 (D20) : quand une carte de résultat s'affiche, l'annonce reste pour les lecteurs d'écran seulement (scan.css).
  const status = el('p', { className: 'note scan-status', role: 'status' });
  const result = el('div', { className: 'scan-result', 'aria-live': 'polite', tabIndex: -1 });
  // S188 : « l'avez-vous déjà ? », dit au-dessus de la fiche à ajouter quand la réponse est non.
  const answer = el('div', { className: 'scan-answer', 'aria-live': 'polite' });

  /**
   * Objet ouvert dans la carte (S52) : { code } de son entrée dans la file, { photo, keepPhoto }, { extra } exemplaires déjà
   * possédés quand on en ajoute un de plus, { fromQueue } si la carte vient de la file (l'objet suivant s'ouvre après l'ajout).
   */
  let context = {};
  // S141 : le jour d'arrivée, réglé une fois pour toute une pile ; il suit chaque objet dans la file.
  const arrival = mountArrivalChoice({
    entry: () => (context.code ? queueEntry(context.code) ?? null : null),
    onEntry: (arrive) => patchEntry(context.code, { arrive }),
  });
  const ownedNote = (entry) => (entry.fiche ? sameWorkNote(entry.choix ?? entry.type, entry.fiche.meta, entry.kind === 'sans-code' ? null : entry.code) : null);
  const queueBox = el('div', { className: 'queue' });
  const queue = mountQueuePanel(queueBox, { onOpen: (entry) => openEntry(entry), openCode: () => context.code ?? null, ownedNote });
  // S172 : les pages photographiées et pas encore relues
  const waiting = waitingPanel({
    entryName: (code) => { const entry = queueEntry(code); return entry ? entryTitle(entry) : null; },
    openEntry: (code) => {
      if (code === MAGAZINE) { setContext(); renderMagazine({ joints: true }); return; }
      openEntry(queueEntry(code));
      result.querySelector('.read-page button')?.click();
    },
    isOpen: (code) => Boolean(result.querySelector('.magazine-form')) && code === (context.code ?? MAGAZINE),
  });
  const runQueue = () => processQueue((text) => queue.showProgress(text));
  const showQueue = () => {
    queue.render();
  };
  /** Change l'objet ouvert ; la file se redessine (l'objet ouvert n'y est pas répété). */
  const setContext = (next = {}) => {
    context = next;
    answer.replaceChildren();
    showQueue();
    arrival.show();
    waiting.refresh();
  };
  /** Ferme la carte sans rien perdre : l'objet, s'il était dans la file, y reste. */
  const closeCard = (text = '') => {
    lookupToken += 1;
    result.replaceChildren();
    query.value = '';
    status.replaceChildren(...[text].flat()); // S83 : texte, ou texte et lien vers la fiche
    setContext();
  };
  /** S83 (F6) : le titre d'un volume ajouté mène à sa fiche, dans la Collection. */
  const recordLink = (item, id = item.id) => el('a', { href: volumeHref(id) }, summaryOf(item));

  /** L'écran au repos. */
  function showStart() {
    setContext();
    const editable = canEditLibrary();
    for (const node of [orderEntry, magazineEntry, arrival.node]) node.hidden = !editable;
    queryLabel.textContent = `ISBN ou code-barres, titre (et numéro de tome)${editable && getRelay() ? ', ou adresse d\'une page produit' : ''}`;
    query.placeholder = 'ISBN ou titre';
    lookupToken += 1;
    result.replaceChildren();
    status.textContent = editable
      ? 'Un code ou un titre : si vous l\'avez, Tlön le dit ; sinon, il propose de l\'ajouter.'
      : 'Un code ou un titre : Tlön dit s\'il est dans vos bibliothèques.';
  }

  // ——— L'avez-vous déjà ? ———
  /** Ce que l'on peut faire d'un volume trouvé. */
  function addAction(verdict) {
    if (!canEditLibrary()) return null;
    // S34 (revue n° 2, R16) : déjà lu et rendu, dans cette bibliothèque → l'emprunter de nouveau, sur la même fiche.
    const returned = verdict.kind === 'emprunte'
      && verdict.found.find(({ item, library }) => library.id === (getLibrary()?.id ?? '') && item.possession === 'emprunte' && item.emprunt?.rendu)?.item;
    if (returned) {
      const again = () => {
        const next = borrow(returned, { lieu: returned.emprunt.lieu }, today());
        saveItem(next);
        offerUndo(`Emprunté de nouveau à « ${next.emprunt.lieu} ».`, () => saveItem(returned));
        status.textContent = `Emprunté de nouveau à « ${next.emprunt.lieu} », à rendre le ${formatDay(next.emprunt.retour)}.`;
        result.replaceChildren();
      };
      return el('div', { className: 'actions' }, el('button', { type: 'button', onclick: again }, 'Je l\'emprunte de nouveau'));
    }
    return verdict.kind === 'attendu' ? arrivedButtons(verdict.found) : null;
  }

  /**
   * S83 (F7) : rien d'enregistré, mais l'objet attend dans la file (de ce compte, toutes bibliothèques) : on l'a scanné
   * sans l'ajouter, donc peut-être déjà acheté. Rien n'est écrit.
   */
  function withQueue(verdict, code, byTitle) {
    if (verdict.kind !== 'absent') return verdict;
    const queued = queuedMatches(withPressTitles(getBurst()), byTitle ? { title: code } : { code });
    if (!queued.length) return verdict;
    return { ...verdict, kind: 'file', text: 'Scanné, pas encore ajouté', queued };
  }

  /** Verdict « dans la file » : ouvrir l'objet pour l'ajouter, s'il attend dans la bibliothèque affichée. */
  function queuedAction(verdict) {
    const here = verdict.queued.find(({ bibliotheque }) => bibliotheque === (getLibrary()?.id ?? ''));
    if (!here || !canEditLibrary()) return null;
    return el('div', { className: 'actions' }, el('button', {
      type: 'button',
      onclick: () => openEntry(queueEntry(here.code) ?? here),
    }, 'L\'ouvrir dans la file'));
  }

  const askAgain = (text) => { query.value = text; form.requestSubmit(); };
  /** S82 : quelqu'un du cercle l'a peut-être ; d'après les copies déjà reçues, donc aussi hors ligne. */
  function friendsNote(verdict, text, byTitle) {
    const title = byTitle ? parseTitleQuery(text) : null;
    const known = verdict.found[0]?.item.meta;
    return circleNote(friendsWith(getFriendCatalogues(), title ? { titre: title.words.join(' '), tome: title.tome } : { code: text, titre: known?.titre, tome: known?.tome })) || '';
  }
  const spoken = (verdict) => `${verdict.text}${verdict.label ? ` — ${verdict.label}` : ''}${verdict.suggestion ? `. Vouliez-vous dire « ${verdict.suggestion} » ?` : ''}`;
  const lookFor = (text, byTitle) => withQueue(byTitle ? verdictForTitle(text) : verdictFor(text), text, byTitle);

  /** La réponse seule : trouvé, ou bibliothèque en consultation. Rien n'est enregistré. */
  function verify(text, { byTitle = false, verdict = lookFor(text, byTitle) } = {}) {
    lookupToken += 1;
    setContext();
    history.unshift(verdict);
    history.length = Math.min(history.length, HISTORY_SIZE);
    navigator.vibrate?.(verdict.kind === 'absent' ? 40 : [40, 60, 40]);
    status.textContent = spoken(verdict);
    const previous = history.length > 1 && el('details', { className: 'scan-history' }, el('summary', {}, 'Réponses précédentes'),
      el('ul', {}, ...history.slice(1).map((entry) => el('li', {}, `${entry.label ?? entry.text} : ${entry.text}`))));
    const card = verdictCard(verdict, verdict.kind === 'file' ? queuedAction(verdict) : addAction(verdict), askAgain);
    card.append(friendsNote(verdict, text, byTitle));
    result.replaceChildren(...[card, anyway(verdict, text, byTitle), previous].filter(Boolean));
    checkOtherEdition(verdict, card);
  }

  /** Trouvé, mais on veut quand même l'ajouter : un autre livre du même titre, un exemplaire de plus, une autre bibliothèque. */
  function anyway(verdict, text, byTitle) {
    if (!canEditLibrary() || verdict.kind === 'invalide') return '';
    if (byTitle) return el('div', { className: 'scan-actions' }, el('button', { type: 'button', onclick: () => addByTitle(text) }, 'Ce n\'est pas celui-là\u00a0: chercher pour l\'ajouter'));
    const here = findByCode(getItems(), verdict.code);
    if (here.length) return extraCopyButton(verdict.code, here);
    return el('div', { className: 'scan-actions' }, el('button', { type: 'button', onclick: () => addFromCode(verdict.code) }, `L'ajouter aussi à « ${getLibrary()?.nom} »`));
  }

  const addByTitle = (text) => { if (!asMagazine(text)) searchText(text); }; // S170 : « casus 58 »

  /** Pas chez vous : la réponse au-dessus de la fiche à ajouter. kept : l'objet vient d'entrer dans la file ; un geste l'en retire. */
  function sayAbsent(verdict, text, byTitle, kept = null) {
    const { kind, suggestion, series, label } = verdict;
    const box = el('div', { className: `verdict verdict-${suggestion ? 'emprunte' : kind}` },
      el('p', { className: 'verdict-text' }, verdict.text),
      suggestion && suggestionBox(suggestion, askAgain),
      series?.length ? el('ul', { className: 'verdict-series' }, ...series.map((entry) => el('li', {}, seriesLine(entry)))) : null,
      ...(!byTitle && !navigator.onLine ? [el('p', {}, 'Hors ligne, le titre de ce code reste inconnu : vous avez peut-être ce titre dans une autre édition. Tapez son titre pour le savoir.'), label && el('p', { className: 'note' }, label)] : []),
      navigator.onLine ? null : el('p', { className: 'note' }, freshness()),
      friendsNote(verdict, text, byTitle),
      kept && el('p', { className: 'answer-exit' }, el('button', {
        type: 'button', className: 'link',
        onclick: () => { const entry = queueEntry(kept); closeCard(); if (entry) dropEntry(entry, entryTitle(entry)); },
      }, 'Je vérifiais seulement\u00a0: ne pas le garder')));
    answer.dataset.code = byTitle ? '' : text;
    answer.replaceChildren(box);
  }
  /** Les notices ont donné le titre, et il n'est pas là non plus sous un autre code : le dire, avec ce que l'on a déjà autour (S195). */
  function confirmAbsent(type, meta) {
    const headline = answer.querySelector('.verdict > .verdict-text');
    if (!headline) return;
    if (headline.parentElement.classList.contains('verdict-absent')) headline.textContent = absentText();
    answer.querySelector('.verdict-around')?.remove();
    headline.after(aroundList(type, meta) ?? '');
  }

  /**
   * Code absent de la copie locale (S34) : les sources donnent le titre de cette édition, qui peut être une autre
   * édition d'un livre déjà lu ou possédé. Rien n'est enregistré ; hors ligne, rien n'est cherché.
   */
  let otherEditionToken = 0;
  function checkOtherEdition(verdict, card) {
    const token = ++otherEditionToken;
    if (verdict.kind !== 'absent' || !verdict.code || splitPress(verdict.code)) return; // un magazine n'a pas d'autre édition
    const unsure = (reason) => card.querySelector('.verdict-text')?.after(el('p', {}, `${reason} : vous avez peut-être ce titre dans une autre édition. Tapez son titre pour le savoir.`));
    if (!navigator.onLine) { unsure('Hors ligne, le titre de ce code reste inconnu'); return; }
    const parsed = parseCode(verdict.code);
    const keys = currentKeys();
    const pending = el('p', { className: 'note' }, 'Recherche d\'une autre édition déjà lue ou possédée…');
    card.append(pending);
    Promise.allSettled(sourcesForCode(parsed.kind, keys, parsed.code).map((source) => source.lookupByCode(lookupValue(parsed), keys)))
      .then((results) => {
        if (token !== otherEditionToken) return;
        pending.remove();
        const fallback = parsed.kind === 'isbn' ? 'livre' : 'album';
        for (const { fields } of results.flatMap((outcome) => (outcome.status === 'fulfilled' ? outcome.value : []))) {
          const text = sameWorkNote(fields.type ?? fallback, fields.meta, verdict.code);
          if (!text) continue;
          const headline = card.querySelector('.verdict-text');
          if (headline) headline.textContent = 'Cette édition est absente';
          card.classList.replace('verdict-absent', 'verdict-emprunte');
          headline?.after(sameWorkBox(text));
          status.textContent = text;
          navigator.vibrate?.([40, 60, 40]);
          return;
        }
        if (!results.some(({ status: s, value }) => s === 'fulfilled' && value.some(({ fields }) => fields.meta?.titre))) { unsure('Aucun catalogue n\'a donné le titre de ce code'); return; }
        const headline = card.querySelector('.verdict-text');
        if (headline) headline.textContent = absentText();
        const { fields } = results.flatMap((outcome) => (outcome.status === 'fulfilled' ? outcome.value : [])).find(({ fields: found }) => found.meta?.titre);
        headline?.after(aroundList(fields.type ?? fallback, fields.meta) ?? '');
        status.textContent = `${absentText()} — ${verdict.label}`;
      });
  }

  // ——— Mode Ajouter ———
  /** Lien de partage saisi pour le PDF en cours ; lève une erreur s'il n'est pas une adresse web. */
  function pdfOptions() {
    const link = pdfContext.link.trim();
    if (link && !/^https?:\/\/\S+$/i.test(link)) throw new Error('Lien du PDF : collez une adresse commençant par https://.');
    return { link, service: link ? cloudService(link) : null, paper: pdfContext.paper };
  }

  function closePdf() {
    pdfContext = null;
    pdfBox.replaceChildren();
  }

  function addDone(item, possession, onUndo = () => {}) {
    const { code: queuedCode, photo, keepPhoto, extra, fromQueue } = context;
    if (!canEditLibrary()) {
      status.textContent = `« ${getLibrary()?.nom} » est en consultation : choisissez une de vos bibliothèques en haut de l'écran pour ajouter.`;
      return;
    }
    item = inFamily(item, getItems(), today(), getUpkeep()); // S54 : genre et nom de la série, comme ses autres tomes
    if (pdfContext) item = withPdf(item, pdfOptions());
    const queuedEntry = queuedCode && queueEntry(queuedCode);
    const before = item;
    item = arrivedOn(item, queuedEntry ? entryArrival(queuedEntry) : arrival.arriving() ? today() : null); // S141 : le jour du scan
    const arrived = item !== before && arrivalOf(item).date;
    const withPhoto = photo && keepPhoto && !item.meta.couvertureUrl;
    if (withPhoto) item = { ...item, manuel: { ...item.manuel, photoCouverture: today() } };
    if (extra) item = markWanted(item); // exemplaire voulu : ni lui ni le premier ne seront signalés comme doublons
    const id = addItem(item);
    if (withPhoto) {
      savePhoto(id, photo);
      leatherFromCover(photo).then((couleur) => {
        const saved = couleur && getItem(id);
        if (saved) saveItem({ ...saved, dos: { ...saved.dos, couleur } });
      });
    }
    extra?.forEach((copy) => saveItem(markWanted(copy)));
    if (queuedCode || item.type === 'magazine') forgetPhotos({ compte: getUser()?.uid, entree: queuedCode ?? MAGAZINE }); // S172 : la page lue a servi
    closePdf();
    // S50 : un objet n'est retiré de la file qu'ici, une fois ajouté ; « Annuler » l'y remet.
    const queued = getBurst().filter(({ code }) => code === queuedCode || code === item.ids?.isbn || (code === item.ids?.ean && !extra && !isPeriodical(code))); // S171 : l'EAN d'un magazine vaut pour d'autres numéros
    if (queued.length) deleteBurstEntries(queued.map(({ code }) => code));
    offerUndoAdd(`Ajouté : ${summaryOf(item)}.`, [id], () => {
      cutShelving(); // S89 : annuler rend l'étagère d'avant, sans scène
      queued.forEach((entry) => putBurstEntry(entry));
      extra?.forEach((copy) => saveItem(copy));
      onUndo();
    });
    const where = getLibraries().length > 1 ? ` « ${getLibrary()?.nom} »` : '';
    const done = {
      wishlist: `Ajouté à la wishlist${where}`,
      attendu: `Ajouté aux attendus${where}`,
      emprunte: item.emprunt?.rendu ? `Noté comme lu à « ${item.emprunt.lieu} »` : `Noté comme emprunté à « ${item.emprunt?.lieu} »`,
    }[possession] ?? `Ajouté à la bibliothèque${where}`;
    // S89 « Ranger », S105 « Dévoiler » : le volume se retourne sur sa couverture ; la phrase dit sa place, et un fait vrai s'il y en a un.
    const shelved = shelveAdded([{ ...item, id }], { single: true, cover: withPhoto ? photo : null }); // S105 : seul, il se dévoile
    const told = shelved ? [placeText(shelved.place), shelved.find?.texte].filter(Boolean).map((text) => ` ${text}`).join('') : '';
    // S106 : un tome numéroté mène à l'album de sa série, où il se pose ; un volume de gamme, à sa gamme.
    const albumId = numberOf(item) != null ? seriesDocId(item) : null;
    const gamme = item.type === 'jdr' && item.meta.gamme?.trim();
    const page = albumId ? [' ', el('a', { href: seriesHref(albumId, id) }, item.type === 'magazine' ? 'Voir tous les numéros' : 'Voir l\'album'), '.'] : gamme ? [' ', el('a', { href: rangeHref(gamme) }, 'Voir la gamme'), '.'] : [];
    const when = arrived ? ` Arrivé ${arrived === today() ? 'aujourd\'hui' : `le ${formatDay(arrived)}`}.` : '';
    const moreText = [' ', el('button', { type: 'button', className: 'link', onclick: () => { const saved = getItem(id); if (saved) addTextTo(saved); } }, item.type === 'magazine' && !item.textes ? 'Ajouter le sommaire' : 'Ajouter du texte'), '.']; // S172 : son sommaire, tant qu'on l'a en main
    closeCard([`${done} : `, recordLink(item, id), `.${when}${told}`, ...page, ...moreText, ' Au suivant.']);
    // S52 : en traitant la file, l'objet suivant à trancher s'ouvre de lui-même.
    const next = fromQueue ? nextToConfirm(ownedNote) : null;
    if (next) {
      openEntry(next);
      status.replaceChildren(`${done} : `, recordLink(item, id), `.${when}${told}`, ...page, ...moreText, ` Suivant : ${entryTitle(next)}.`);
    }
    return id;
  }


  /**
   * Type de la fiche : pour un code hors ISBN, celui que donne la source ou l'utilisateur, null sinon (S50) ; livres, celui que propose une page (GRoG, Philibert : jeu de
   * rôle, 1.20.2) tant que l'utilisateur ne l'a pas changé, sinon celui mémorisé dans les réglages.
   */
  const typeOf = (state) => (state.kind === 'objet' ? state.objectType ?? null : state.bookType ?? state.supposed ?? state.defaut ?? getSettings().ajoutType);
  /** Type choisi ; lève une erreur lisible s'il manque. */
  const chosenType = (state) => {
    const type = typeOf(state);
    if (!type) throw new Error('Choisissez d\'abord la catégorie : ce code ne dit pas s\'il s\'agit d\'un disque, d\'un film ou d\'un jeu.');
    return type;
  };

  function typeSelect(state, onChange) {
    const music = state.kind === 'objet';
    // S27 : un code EAN peut être un disque, un film ou un jeu ; un ISBN, un livre, une BD, un JdR…
    // S52 : sans code-barres, l'objet peut être de n'importe quelle sorte.
    const choices = state.noCode
      ? [...ADD_CHOICES.livre, ...ADD_CHOICES.code.filter(([value]) => !ADD_CHOICES.livre.some(([known]) => known === value))]
      : [...ADD_CHOICES[music ? 'code' : 'livre']];
    // Catégorie reconnue par la source (« single:cd », S28) : ajoutée à la liste si elle n'y est pas.
    if (music && typeOf(state) && !choices.some(([value]) => value === typeOf(state))) choices.unshift([typeOf(state), kindLabel(typeOf(state))]);
    // S41 (D22) : pastilles de choix, comme les statuts de lecture, au lieu d'une liste déroulante.
    const choose = (value) => {
      if (music) {
        state.objectType = value;
        state.objectChosen = true;
      } else {
        state.bookType = value;
        state.bookChosen = true;
        saveSettings({ ...getSettings(), ajoutType: value });
      }
      if (context.code) patchEntry(context.code, { choix: value }); // S52 : gardé si l'on remet à plus tard
      if (value === 'magazine' && !pdfContext && !state.order) { renderMagazine({ ean: state.code }); return; } // S170 : ses deux champs, le code gardé
      onChange?.();
    };
    const pills = el('div', { className: 'type-pills' }, ...choices.map(([value, text]) => {
      const id = `scan-type-${value.replace(/[^a-z0-9-]/gi, '-')}`;
      const radio = el('input', { type: 'radio', name: 'scan-type', id, value, checked: typeOf(state) === value, className: 'visually-hidden' });
      radio.addEventListener('change', () => choose(value));
      return el('span', { className: 'type-pill' }, radio, el('label', { htmlFor: id }, text));
    }));
    // S50 : sur téléphone les pastilles défilent ; la catégorie proposée doit se voir sans les faire glisser.
    requestAnimationFrame(() => {
      const chosen = pills.querySelector('input:checked')?.parentElement;
      if (chosen) pills.scrollLeft += chosen.getBoundingClientRect().left - pills.getBoundingClientRect().left - (pills.clientWidth - chosen.offsetWidth) / 2;
    });
    return el('fieldset', { className: 'scan-type' }, el('legend', {}, 'Catégorie'), pills);
  }

  /** Champ « prix imprimé » (livres) ; read() → montant, null si vide ; lève une erreur si illisible. */
  function priceField(state, initial) {
    const input = el('input', { id: 'scan-price', inputMode: 'decimal', autocomplete: 'off', placeholder: 'ex. 39', value: state.price ?? initial ?? '' });
    input.addEventListener('input', () => { state.price = input.value; }); // survit aux redessins
    const node = el('div', { className: 'field scan-price' },
      el('label', { htmlFor: 'scan-price', title: 'Souvent à côté de l\'ISBN ; facultatif.' }, 'Prix imprimé (€)'), input);
    const read = () => {
      const text = input.value.trim().replace(',', '.').replace(/\s*€$/, '');
      if (!text) return null;
      const amount = Number(text);
      if (!Number.isFinite(amount) || amount < 0) throw new Error('Prix illisible : indiquez un nombre, par exemple 39 ou 12,50.');
      return amount;
    };
    return { node, read };
  }

  /** main : l'ajout à la bibliothèque est-il le geste principal de la carte ? before() : juste avant un ajout qui aboutit. */
  function addButtons(makeItem, price = null, { main = true, close = true, before = () => {}, added = () => {} } = {}) {
    // S50 : la ligne d'état est masquée quand une carte s'affiche (S41) ; un refus se dit donc dans la carte.
    const problem = el('p', { className: 'add-problem', hidden: true });
    // then : transformation après construction (emprunt, S29) ; la fiche est d'abord bâtie comme possédée.
    const add = (possession, then = (item) => item) => () => {
      try {
        const item = then(makeItem(['emprunte', 'attendu'].includes(possession) ? 'possede' : possession));
        const priced = price ? withPrintedPrice(item, price.read(), today()) : item;
        before();
        added(addDone(priced, possession));
      } catch (error) {
        status.textContent = error.message;
        problem.textContent = error.message;
        problem.hidden = false;
      }
    };
    // Médiathèque (S29) : emprunté et chez moi, ou lu sur place ; le lieu et la date de retour se corrigent ici.
    const lenders = knownLenders(getItems());
    const lender = el('input', { id: 'borrow-place', autocomplete: 'off', list: 'borrow-places', value: lenders[0] });
    const due = el('input', { id: 'borrow-due', type: 'date', value: addDays(today(), BORROW_DAYS), min: today() });
    const place = () => lender.value.trim();
    const borrowBox = el('div', { className: 'borrow-box', hidden: true },
      el('div', { className: 'field-row' }, el('label', { htmlFor: 'borrow-place' }, 'Emprunté à'), lender,
        el('datalist', { id: 'borrow-places' }, ...lenders.map((value) => el('option', { value })))),
      el('div', { className: 'field-row' }, el('label', { htmlFor: 'borrow-due' }, 'À rendre le'), due),
      el('div', { className: 'scan-actions' },
        el('button', { type: 'button', className: 'primary', onclick: add('emprunte', (item) => borrow(item, { lieu: place(), retour: due.value }, today())) }, 'Je l\'ai chez moi'),
        el('button', { type: 'button', onclick: add('emprunte', (item) => readOnSite(item, { lieu: place() }, today())) }, 'Lu sur place, déjà rendu')));
    const borrowToggle = el('button', {
      type: 'button',
      'aria-expanded': 'false',
      onclick: () => {
        borrowBox.hidden = !borrowBox.hidden;
        borrowToggle.setAttribute('aria-expanded', String(!borrowBox.hidden));
        if (!borrowBox.hidden) borrowBox.querySelector('.primary').focus();
      },
    }, 'Emprunté…');
    // S57 : commandé, pas encore arrivé ; ou, à l'inverse, l'objet en main est l'un de ceux qu'on attendait.
    const order = orderFields('scan-order', null, { campaigns: knownCampaigns(getItems()), today: today() });
    const orderBox = el('div', { className: 'borrow-box', hidden: true }, order.node,
      el('div', { className: 'scan-actions' }, el('button', { type: 'button', className: 'primary', onclick: add('attendu', (item) => placeOrder(item, order.read(), today())) }, 'Ajouter aux attendus')));
    const orderToggle = el('button', {
      type: 'button',
      'aria-expanded': 'false',
      onclick: () => {
        orderBox.hidden = !orderBox.hidden;
        orderToggle.setAttribute('aria-expanded', String(!orderBox.hidden));
        if (!orderBox.hidden) orderBox.querySelector('input').focus();
      },
    }, 'Commandé…');
    return el('div', {},
      awaitedBox(makeItem, problem),
      el('div', { className: 'scan-actions' },
        close ? el('button', { type: 'button', className: main ? 'primary' : '', onclick: add('possede') }, main ? 'Ajouter à la bibliothèque' : 'Ajouter et fermer') : '',
        el('button', { type: 'button', onclick: add('wishlist') }, 'Ajouter à la wishlist'),
        borrowToggle,
        orderToggle),
      problem,
      borrowBox,
      orderBox);
  }

  /** L'objet proposé est peut-être une commande qui arrive (S57) : la même œuvre d'abord, puis les autres attendus. */
  function awaitedBox(makeItem, problem) {
    const awaited = getItems().filter(isAwaited);
    if (!awaited.length || !canEditLibrary() || pdfContext) return '';
    let built = null;
    try {
      built = makeItem('possede');
    } catch { /* titre pas encore saisi, catégorie à choisir : aucune œuvre à rapprocher */ }
    const same = built ? sameWork(awaited, built, rayonOfType) : [];
    const list = [...same, ...awaited.filter((item) => !same.includes(item))];
    const select = el('select', { id: 'awaited-item' }, ...list.map((item) => el('option', { value: item.id },
      [summaryOf(item), item.meta.sousTitre, item.commande?.campagne !== item.meta.titre && item.commande?.campagne].filter(Boolean).join(' — '))));
    const receive = () => {
      try {
        const item = list.find(({ id }) => id === select.value);
        receiveNotice(item, makeItem('possede'));
      } catch (error) {
        problem.textContent = error.message;
        problem.hidden = false;
      }
    };
    return el('details', { className: 'awaited-box', open: same.length > 0 },
      el('summary', {}, same.length ? 'Vous attendiez cet objet' : 'C\'est un objet que j\'attendais'),
      el('label', { htmlFor: 'awaited-item' }, 'Souscription ou commande'), select,
      el('div', { className: 'scan-actions' }, el('button', { type: 'button', className: same.length ? 'primary' : '', onclick: receive }, 'C\'est arrivé')),
      el('p', { className: 'note' }, 'La notice complète la fiche de l\'objet attendu ; ce que vous y avez saisi est gardé.'));
  }

  const isAlone = (item) => campaignMembers(getItems(), item).length < 2;
  /** Objet attendu et arrivé : sa fiche est complétée par la notice, l'entrée de la file retirée. Annulable. */
  function receiveNotice(item, notice) {
    const next = receiveWith(item, notice, today(), { alone: isAlone(item) });
    const queued = getBurst().filter(({ code }) => [context.code, notice.ids?.isbn, notice.ids?.ean].includes(code));
    if (queued.length) deleteBurstEntries(queued.map(({ code }) => code));
    for (const { code } of queued) forgetPhotos({ compte: getUser()?.uid, entree: code });
    saveItem(next);
    offerUndo(`Arrivé : ${summaryOf(next)}.`, () => {
      saveItem(item);
      queued.forEach((entry) => putBurstEntry(entry));
    });
    closeCard(['Arrivé : ', recordLink(next), ', dans la bibliothèque. Au suivant.']);
  }

  /** « C'est arrivé » sous un verdict « Déjà commandé » : volumes attendus de la bibliothèque affichée. */
  function arrivedButtons(found) {
    const awaited = found.filter(({ item, library }) => isAwaited(item) && library.id === (getLibrary()?.id ?? '')).map(({ item }) => item);
    if (!awaited.length || !canEditLibrary() || pdfContext) return null;
    return el('div', { className: 'actions' }, ...awaited.slice(0, FOUND_SHOWN).map((item) => el('button', {
      type: 'button',
      className: 'primary',
      onclick: () => {
        saveItem(receiveOrder(item, today(), { alone: isAlone(item) }));
        offerUndo(`Arrivé : ${summaryOf(item)}.`, () => saveItem(item));
        closeCard(['Arrivé : ', recordLink(item), ', dans la bibliothèque.']);
      },
    }, awaited.length > 1 ? `C'est arrivé : ${summaryOf(item)}` : 'C\'est arrivé')));
  }

  /**
   * Noter une commande (S57) : seed { lien, titre, editeur, couvertureUrl, livraison, source } d'après une adresse ou une page copiée ;
   * commande : informations de la campagne, reprises pour un autre objet. Tout se corrige avant l'ajout.
   */
  function renderOrder(seed = {}, { commande = null, type = null, note = '' } = {}) {
    lookupToken += 1;
    const state = { kind: 'objet', noCode: true, code: null, objectType: type, objectChosen: Boolean(type), order: true };
    const title = el('input', { id: 'order-title', autocomplete: 'off', value: seed.titre ?? '' });
    const publisher = el('input', { id: 'order-publisher', autocomplete: 'off', value: seed.editeur ?? '', placeholder: 'facultatif' });
    const fields = orderFields('order', commande ?? { commandeLe: today(), lien: seed.lien, campagne: seed.source || seed.lien ? seed.titre : '', livraison: seed.livraison }, { campaigns: knownCampaigns(getItems()), today: today(), onName: () => lot.follow() });
    const problem = el('p', { className: 'add-problem', role: 'alert', hidden: true });
    // S179 : une contrepartie de plusieurs volumes, tous notés d'un coup
    const lot = lotEditor('order', {
      lots: seed.lots, campagne: () => fields?.name() || title.value.trim(), onLot: (chosen) => fields.set(chosen),
      onChange: (count) => { single.hidden = count > 0; another.hidden = count > 0; main.textContent = count ? `Ajouter ${plural(count, 'volume')} aux attendus` : 'Ajouter aux attendus'; },
    });
    const addLot = (volumes) => {
      const details = fields.read();
      const campagne = details.campagne.trim() || title.value.trim();
      if (!campagne) throw new Error('Nommez la souscription : elle réunit les volumes du lot.');
      const kind = chosenType(state);
      const items = volumes.map((volume) => {
        const meta = lotMeta(volume, { type: resolveKind(kind).type, commun: lot.commun(), editeur: publisher.value });
        const item = placeOrder(buildItem({ meta, ids: {}, sources: [{ nom: 'manuel', date: today(), champs: Object.keys(meta) }] }, { type: kind, possession: 'possede' }), { ...details, campagne }, today());
        return volume.plusieurs ? markWanted(item) : item;
      });
      const members = campaignMembers(getItems(), { id: null, ...items[0] });
      const aligned = alignCampaign(members, items[0].commande);
      const before = members.filter(({ id }) => aligned.some((other) => other.id === id));
      if (aligned.length) putItems(aligned);
      const text = `${plural(items.length, 'volume')} de « ${campagne} » ${items.length > 1 ? 'notés' : 'noté'}, pas encore ${items.length > 1 ? 'arrivés' : 'arrivé'}.`;
      offerUndoAdd(text, addItems(items), () => { if (before.length) putItems(before); });
      closeCard(text);
    };
    const add = (another) => () => {
      try {
        const volumes = lot.read();
        if (volumes.length) { addLot(volumes); return; }
        const values = { titre: title.value.trim(), editeur: publisher.value.trim(), ...(seed.couvertureUrl ? { couvertureUrl: seed.couvertureUrl } : {}) };
        if (!values.titre) throw new Error('Indiquez au moins un titre.');
        // Provenance : la page pour ce qu'elle a donné et qui n'a pas été changé, la saisie pour le reste.
        const meta = Object.fromEntries(Object.entries(values).filter(([, value]) => value));
        const given = Object.keys(meta).filter((field) => seed.source && seed[field] === meta[field]);
        const typed = Object.keys(meta).filter((field) => !given.includes(field));
        const sources = [given.length && { nom: seed.source, date: today(), champs: given }, typed.length && { nom: 'manuel', date: today(), champs: typed }].filter(Boolean);
        const kind = chosenType(state);
        const item = placeOrder(buildItem({ meta, ids: {}, sources }, { type: kind, possession: 'possede' }), fields.read(), today());
        const aligned = alignCampaign(campaignMembers(getItems(), item), item.commande);
        const before = getItems().filter(({ id }) => aligned.some((other) => other.id === id));
        if (aligned.length) putItems(aligned);
        addDone(item, 'attendu', () => { if (before.length) putItems(before); });
        if (another) renderOrder({}, { commande: item.commande, type: kind, note: `« ${meta.titre} » est noté. Un autre objet du même envoi :` });
      } catch (error) {
        problem.textContent = error.message;
        problem.hidden = false;
      }
    };
    const single = el('div', { className: 'order-field' }, el('label', { htmlFor: 'order-title' }, 'Titre'), title);
    const main = el('button', { className: 'primary' }, 'Ajouter aux attendus');
    const another = el('button', { type: 'button', onclick: add(true) }, 'Ajouter, puis un autre objet');
    status.textContent = note || 'Souscription ou commande à noter.';
    result.replaceChildren(el('form', { className: 'proposal order-form', onsubmit: (event) => { event.preventDefault(); add(false)(); } },
      el('h2', {}, 'Commandé, pas encore arrivé'),
      note ? el('p', {}, note) : '',
      seed.couvertureUrl ? el('img', { className: 'order-banner', src: seed.couvertureUrl, alt: '', referrerPolicy: 'no-referrer' }) : '',
      single,
      seed.titre && !seed.source ? el('p', { className: 'note' }, 'Titre tiré de l\'adresse : corrigez-le.') : '',
      el('div', { className: 'order-field' }, el('label', { htmlFor: 'order-publisher' }, 'Éditeur'), publisher),
      typeSelect(state),
      el('details', { className: 'lot-details', open: Boolean(seed.lots?.length) }, el('summary', {}, 'C\'est un lot de plusieurs volumes'), lot.node),
      fields.node,
      problem,
      el('div', { className: 'scan-actions' },
        main, another,
        el('button', { type: 'button', className: 'link', onclick: () => closeCard() }, 'Abandonner'))));
    title.focus();
  }

  /**
   * Ajouter un magazine (S170, magazine-form.js). seed : { typed, nom, numero, fiche, ean } ; onSearch : revenir à la recherche ordinaire.
   * « Ajouter et continuer » redonne le même formulaire, le titre choisi et le numéro suivant sélectionné.
   */
  function renderMagazine(seed = {}, { note = '', onSearch = null } = {}) {
    lookupToken += 1;
    const { press = null } = seed;
    // La fiche de titre, une fois : ce que l'on y ajoutera ensuite n'est pas effacé. S171 : le code du titre, et si son extension dit le numéro.
    const keepTitle = (fiche, item) => {
      const { serie, tome } = item.meta;
      const id = periodicalId(serie);
      const old = id && getPeriodicals().get(id);
      const patch = { ...(fiche && !old ? fiche : {}), ...(press ? pressMemory(press, tome, old ?? null) : {}) };
      if (id && Object.keys(patch).length) savePeriodical(id, old ? patch : { nom: serie, date: today(), ...patch });
    };
    status.textContent = note ? '' : 'Magazine : son titre et son numéro suffisent.';
    const items = getItems();
    const { dernier } = seed; // le numéro tout juste ajouté n'est peut-être pas encore revenu dans la copie locale
    const form = magazineForm(seed, {
      items: dernier && !items.some((item) => sameIssue(item, dernier)) ? [...items, dernier] : items, records: getPeriodicals(), today: today(), note, photo: context.keepPhoto === false ? null : context.photo ?? null, searchTitles: searchPeriodicals,
      onPhoto: (photo) => { context = { ...context, photo, keepPhoto: true }; },
      onAdd: keepTitle,
      onNext: (item, fiche, { details }) => {
        keepTitle(fiche, item);
        if (press) { // S171 : scannés l'un après l'autre, le suivant vient de la caméra ou de la file, pas du numéro d'après
          addDone(item, 'possede');
          return;
        }
        context = { ...context, fromQueue: false }; // la suite est le numéro suivant, pas l'objet suivant de la file
        addDone(item, 'possede');
        cutShelving(); // dix numéros à la suite : pas de scène entre deux
        renderMagazine({ nom: item.meta.serie, fiche, numero: nextIssue(item.meta.tome), details, dernier: item }, { note: [...status.childNodes] }); // les nœuds eux-mêmes : le lien vers la fiche garde son geste
      },
      otherButtons: (makeItem, before) => addButtons(makeItem, null, { main: false, close: !press, before }),
      onCancel: () => closeCard(),
      onSearch,
      onRead: () => readMagazinePage(form),
      onDropText: (id) => { dropPhotos([id]); },
      exits: press ? cardActions({}, { found: false }) || null : null,
    });
    result.replaceChildren(form);
    form.start();
    if (seed.joints || context.code) showJoined(form); // une saisie neuve ne reprend pas le sommaire d'une autre
  }

  // S178 : les textes joints au magazine en cours restent avec leur photo, sur cet appareil, jusqu'à l'ajout
  const pagesOf = (entree) => photosFor({ compte: getUser()?.uid, bibliotheque: getLibrary()?.id, entree }).catch(() => []);
  async function showJoined(form) {
    const pages = (await pagesOf(context.code ?? MAGAZINE)).filter(({ joint, texte }) => joint && texte?.trim());
    if (form.isConnected) form.showTexts(pages.map(({ id, texte }) => ({ id, texte })));
  }

  /** Le titre, le numéro et la date qu'une page dit d'un magazine ; la ligne imprimée près du code désigne aussi son titre. */
  function magazineFrom(texte, lignes, nom = '') {
    const known = knownPeriodicals(getItems(), getPeriodicals());
    const clues = magazineClues(texte, lignes, known, nom);
    if (!clues.presse || clues.titres.length) return clues;
    return { ...clues, titres: ['378', '379'].flatMap((prefix) => titlesForPress(known, { cle: `${prefix}${clues.presse.titre}`, issn: null })) };
  }

  /** S178 : une page du magazine en cours d'ajout. Son texte se joint au numéro ; ce qu'elle dit du numéro et de la date se reprend d'un geste. */
  function readMagazinePage(form) {
    const entree = context.code ?? MAGAZINE;
    openTextDesk({
      entree, nom: form.reading().nom || 'Un magazine à ajouter', onClose: () => waiting.refresh(),
      fiche: {
        cibles: [['titre', 'Magazine'], ['numero', 'Numéro']],
        verser: (name, value) => { form.fill(name === 'titre' ? { nom: value } : { numero: value }); },
        proposer: () => [],
        indices: (texte, lignes) => {
          const now = form.reading();
          const { titres, numero, parution } = magazineFrom(texte, lignes, now.choix ? '' : now.nom);
          const title = !now.nom && titres.length === 1 ? titres[0] : null;
          const faits = [title && ['Magazine', title.nom], numero && numero !== now.numero && ['Numéro', issueText(numero)], parution && parution !== now.parution && ['Parution', periodText(parution)]].filter(Boolean);
          return { faits, gestes: [{ label: 'Tout reprendre', faire: () => { form.fill({ nom: title?.nom, fiche: title?.fiche, numero, parution }); return 'Repris dans le formulaire : vérifiez sur la couverture.'; } }] };
        },
        joindre: async ({ id, texte }) => {
          const { length } = texte.trim();
          if (length > TEXT_MAX) throw new Error(`Texte trop long de ${(length - TEXT_MAX).toLocaleString('fr')} caractères : raccourcissez-le.`);
          if ((await pagesOf(entree)).filter((photo) => photo.joint && photo.id !== id).length >= TEXTS_MAX) throw new Error(`${TEXTS_MAX} textes au plus par numéro.`);
          await notePhoto(id, { texte, joint: true });
          await showJoined(form);
        },
      },
    });
  }

  /**
   * S178 : la photo d'un objet sans code-barres. Lue d'office ; un ISBN lance la recherche, un magazine connu ouvre son formulaire, sinon ses plus
   * grandes lignes se proposent comme titre. first : elle vient d'être prise, et rien n'a encore été tapé ; ensuite, on ne fait que proposer.
   */
  async function readObject(photo, first = false) {
    const code = photo.entree;
    const open = () => context.code === code && result.isConnected;
    const say = (text) => { if (open()) status.textContent = text; };
    try {
      await readKept(photo, { titres: true, onStep: first ? say : undefined });
    } catch (error) {
      if (first) say(`${error.message} En attendant, cherchez son titre.`);
      return;
    }
    if (!open()) return;
    const { texte, lignes } = photo;
    const book = bookClues(texte, lignes, knownNames(getItems()), today());
    const magazine = book.isbn.length ? null : magazineFrom(texte, lignes);
    const page = linesOf(texte).length >= PAGE_LINES || book.isbn.length > 0; // une page n'est pas une couverture
    if (page) {
      context.keepPhoto = false;
      const box = result.querySelector('#keep-photo');
      if (box) box.checked = false;
    }
    const asIssue = magazine && (magazine.titres.length || magazine.presse || magazine.sommaire) ? async () => {
      const { titres, numero, parution } = magazine;
      if (page) await notePhoto(photo.id, { joint: true }).catch(() => {});
      if (!open()) return;
      const [title] = titres.length === 1 ? titres : [];
      renderMagazine({ ...(title ? { nom: title.nom, fiche: title.fiche } : titres.length ? { among: titres.map(({ nom }) => nom) } : {}), numero, vus: { numero, parution } }, {
        note: 'D\'après la photo : vérifiez sur la couverture.',
        onSearch: async () => { await notePhoto(photo.id, { joint: false }).catch(() => {}); if (open()) openEntry(queueEntry(code)); },
      });
      status.textContent = title ? `Magazine reconnu sur la photo : ${issueTitle(title.nom, numero)}.` : 'La photo semble être celle d\'un magazine : dites lequel.';
    } : null;
    context.read = { book, asIssue, name: magazine?.titres.length === 1 ? issueTitle(magazine.titres[0].nom, magazine.numero) : 'à choisir', texte };
    context.showRead?.();
    if (!first) return;
    const title = result.querySelector('#manual-title');
    if (!title || title.value.trim()) return say('Photo lue.'); // on cherche déjà soi-même
    if (book.isbn.length === 1) { searchIsbn(book.isbn[0]); return; }
    if (asIssue) { await asIssue(); return; }
    say(texte ? 'Pas de code-barres : voici ce que dit la photo. L\'objet est gardé dans la file.' : 'Ni code-barres ni texte lisible : l\'objet est gardé dans la file. Cherchez son titre.');
  }
  /** Un ISBN lu sur une page : déjà possédé, ou à chercher. */
  function searchIsbn(isbn) {
    if (findByCode(getItems(), isbn).length) { addFromCode(isbn); return; }
    lookup(isbn);
    status.textContent = `ISBN lu sur la photo : ${isbn}.`;
  }
  /** Ce que la photo a dit, dans la carte de saisie : des recherches prêtes, à toucher. */
  function readClues(state) {
    if (!context.read) return [];
    const { book, asIssue, name, texte } = context.read;
    const button = (label, onclick) => el('button', { type: 'button', onclick }, label);
    const isbns = book.isbn.filter((isbn) => isbn !== state.code);
    const { titre } = book;
    const lines = [...new Set([...(titre ? [titre] : []), ...book.lignes])].slice(0, 5);
    if (!isbns.length && !asIssue && !lines.length) {
      return [el('p', { className: 'note' }, `${texte ? 'Aucun titre lisible' : 'Rien de lisible'} sur cette photo. La page de titre ou de copyright d'un livre, le sommaire d'un magazine se lisent bien mieux qu'une couverture.`)];
    }
    return [
      isbns.length || asIssue ? el('div', { className: 'scan-actions' }, ...isbns.map((isbn) => button(`Chercher l'ISBN ${isbn}`, () => searchIsbn(isbn))), asIssue ? button(`Magazine : ${name}`, asIssue) : '') : '',
      lines.length ? el('p', {}, 'Lu sur la photo. Touchez le titre pour le chercher :') : '',
      lines.length ? el('ul', { className: 'desk-lines' }, ...lines.map((line) => el('li', {}, button(line, () => {
        state.titre = line;
        searchText([line, line === titre ? splitAuthors(book.auteurs)[0] : ''].filter(Boolean).join(' '), { forState: state, titre: line });
      })))) : '',
    ];
  }

  /**
   * S172 : la page de titre ou de copyright d'un livre que les sources ne connaissent pas. Rien ne se remplit seul : une ligne touchée va dans le
   * champ que l'on dit ; un ISBN à la clé juste relance d'abord les sources.
   */
  function readTitlePage(state, progress) {
    const { code } = context;
    const still = () => context.code === code;
    const names = knownNames(getItems()); // S178 : les auteurs et les éditeurs de la bibliothèque aident à reconnaître les siens
    openTextDesk({
      entree: code, nom: state.titre || (state.code ? `Code ${state.code}` : 'Un objet à identifier'), onClose: () => waiting.refresh(),
      fiche: {
        cibles: [['titre', 'Titre'], ...PAGE_TARGETS],
        verser: (name, value) => {
          if (!still()) return 'Cet objet n\'est plus ouvert dans le Scanner.';
          context.lu = { ...context.lu, [name]: value };
          context.saisi = { ...context.saisi, [name]: value };
          if (name === 'titre') state.titre = value;
          renderManual(state, progress);
          return null;
        },
        indices: (texte, lignes, close) => {
          const book = bookClues(texte, lignes, names, today());
          const found = [['titre', 'Titre'], ...PAGE_TARGETS].filter(([name]) => book[name] && !(name === 'titre' ? state.titre?.trim() : context.saisi?.[name]?.trim()));
          const titre = state.titre?.trim() || book.titre;
          const take = () => {
            for (const [name] of found) {
              context.lu = { ...context.lu, [name]: book[name] };
              context.saisi = { ...context.saisi, [name]: book[name] };
              if (name === 'titre') state.titre = book.titre;
            }
            renderManual(state, progress);
          };
          return {
            faits: found.map(([name, label]) => [label, book[name]]),
            gestes: [
              { label: found.length > 1 ? 'Tout reprendre' : 'Reprendre', faire: () => { if (!still()) return 'Cet objet n\'est plus ouvert dans le Scanner.'; take(); return 'Repris dans la fiche, à corriger s\'il le faut.'; } },
              ...(titre ? [{ label: 'Reprendre et chercher ce titre', faire: () => {
                if (!still()) return 'Cet objet n\'est plus ouvert dans le Scanner.';
                take();
                close();
                const auteur = splitAuthors(context.saisi?.auteurs ?? '')[0];
                searchText([titre, auteur].filter(Boolean).join(' '), { forState: state, titre });
                return null;
              } }] : []),
            ],
          };
        },
        proposer: (text) => {
          const { isbn, issn } = findCodes(text);
          return [...isbn.map((found) => ({
            label: found === state.code ? `ISBN ${found}, déjà cherché` : `Chercher l'ISBN ${found}`,
            faire: (close) => {
              if (!still()) return 'Cet objet n\'est plus ouvert dans le Scanner.';
              if (found === state.code) return 'C\'est le code scanné : les sources ne le connaissent pas.';
              close();
              if (findByCode(getItems(), found).length) addFromCode(found);
              else lookup(found);
              return '';
            },
          })), ...issn.map((found) => ({ label: `Garder l'ISSN ${found}`, faire: () => { if (!still()) return ''; context.lu = { ...context.lu, issn: found }; return `ISSN ${found} gardé avec la fiche.`; } }))];
        },
      },
    });
  }

  /**
   * Code d'un magazine (S171) : le titre s'il est connu, le numéro et le prix s'ils se lisent ; rien n'est ajouté sans votre geste. L'objet entre
   * d'abord dans la file, sous son EAN et son extension. entry : ouvert depuis la file.
   */
  function addPress(found, { entry = null, fromQueue = false, copy = false } = {}) {
    const press = parsePress(found.ean, found.extension);
    const same = !entry && !copy && context.press?.ean === press.ean && result.childElementCount && (!press.extension || press.extension === context.press.extension);
    if (same && press.extension) return; // toujours devant la caméra
    if (same) { // même titre, même prix, numéro illisible : le même exemplaire, ou un autre ? On demande plutôt que d'en perdre un
      status.replaceChildren();
      result.querySelector('.press-again')?.remove();
      result.prepend(el('p', { className: 'press-again same-work', role: 'status' }, 'Même code, lu de nouveau sans son numéro. ',
        el('button', { type: 'button', className: 'link', onclick: () => { setContext(); addPress(found); } }, 'C\'est un autre numéro\u00a0: garder celui-ci dans la file')));
      return;
    }
    lookupToken += 1; // S193 : une recherche par titre encore en route ne recouvre pas ce magazine
    const { titles, title, lu } = pressTitle(press, getItems());
    const owned = title && lu.sur && !entry && !copy ? getItems().filter((item) => sameIssue(item, { type: 'magazine', meta: { serie: title.nom, tome: String(lu.numero) } })) : [];
    if (owned.length) {
      lookupToken += 1;
      setContext();
      status.textContent = `${issueTitle(title.nom, lu.numero)} est déjà dans la bibliothèque : rien n'a été ajouté.`;
      const verdict = verdictFor(joinPress(press));
      result.replaceChildren(verdictCard(verdict, arrivedButtons(verdict.found)), canEditLibrary() ? el('div', { className: 'scan-actions' },
        el('button', { type: 'button', onclick: () => addPress(found, { copy: true }) }, 'L\'ajouter quand même')) : '');
      return;
    }
    const kept = entry ? { entry, known: false } : canEditLibrary() ? keepPress(press) : null;
    setContext({ ...(kept ? { code: kept.entry.code, photo: kept.entry.photo, keepPhoto: true } : {}), press, fromQueue });
    renderMagazine({ press, ean: press.ean, ...(title ? { nom: title.nom, fiche: title.fiche } : {}), ...(titles.length > 1 ? { among: titles.map(({ nom }) => nom) } : {}) }, {
      note: title ? '' : titles.length > 1 ? 'Plusieurs de vos magazines portent ce code : choisissez le vôtre.' : 'Magazine encore inconnu\u00a0: dites une fois lequel, son code sera reconnu ensuite.',
    });
    status.textContent = `${title ? title.nom : 'Code de magazine lu'}${lu.numero == null ? '' : `, ${issueText(lu.numero)}`}${kept?.known ? ', déjà dans la file' : ''}.`;
  }

  /** « casus 58 » tapé dans le champ du Scanner, quand un magazine connu y répond : le formulaire, déjà rempli. */
  function asMagazine(text) {
    const issue = canEditLibrary() && !pdfContext && parseIssue(text);
    const known = issue ? knownPeriodicals(getItems(), getPeriodicals()) : [];
    if (!issue || !matchPeriodicals(known, issue.nom).length) return false;
    const found = resolveTitle(text, '', known);
    setContext();
    renderMagazine(found.choix ? { typed: text } : found, { onSearch: () => searchText(text) });
    return true;
  }

  /** Ajoute le code scanné aux identifiants ; une source reprise d'une autre édition est signalée dans la provenance. */
  function withScannedCode(merged, state) {
    if (!state.code) return merged;
    const key = state.kind === 'objet' ? 'ean' : 'isbn';
    const borrowed = Object.values(state.groups).flat().filter(({ otherEdition }) => otherEdition).map(({ source }) => source);
    return {
      ...merged,
      ids: { [key]: state.code, ...merged.ids },
      sources: merged.sources.map((entry) => (borrowed.includes(entry.nom) ? { ...entry, autreEdition: true } : entry)),
    };
  }

  /** Fiche fusionnée, avec ce que l'utilisateur a choisi dans la carte (S53, S117) : désaccords tranchés, couverture. */
  const settled = (state, merged) => settleAll(merged, { ...state.couverture, ...answersOf(choicesOf(merged), state.choix ?? {}, { tout: false }) }, today());
  /** Pour l'affichage : une valeur en cours de saisie, pas encore valable, attend. */
  const shownWith = (state, merged) => {
    try { return settled(state, merged); } catch { return merged; }
  };

  /** Pourquoi cette fiche est proposée (S52) : sources d'accord, ou ce qui reste à vérifier. */
  function trust(state, merged, picks, rejected, allPicks) {
    if (state.pending.size || !state.code || Object.values(picks).some(({ otherEdition }) => otherEdition)) return '';
    const { confirme, raisons } = triage({ statut: 'trouve', kind: state.kind === 'isbn' ? 'isbn' : 'objet', type: typeOf(state), candidats: state.groups, fiche: merged }, { label: sourcePhrase });
    const doubts = raisons.filter((text) => !/éditions possibles/.test(text)); // les éditions sont listées plus bas
    return el('p', { className: `note proposal-trust${doubts.length ? ' is-doubtful' : ''}` }, doubts.length ? doubts.join(' ') : `${confirme}.`);
  }

  /** Photo prise faute de code-barres (S52) : elle peut servir de couverture si aucune source n'en donne. */
  function photoChoice(hasCover) {
    if (!context.photo || hasCover) return '';
    const box = el('input', { type: 'checkbox', id: 'keep-photo', checked: context.keepPhoto });
    box.addEventListener('change', () => { context.keepPhoto = box.checked; });
    return el('div', { className: 'check' }, box, el('label', { htmlFor: 'keep-photo' }, 'Garder cette photo comme couverture'));
  }

  /** Sorties de la carte (S52) : plus tard (l'objet reste dans la file), mauvaise notice, ne pas ajouter. */
  function cardActions(state, { found = true } = {}) {
    const entry = context.code && queueEntry(context.code);
    if (!entry) return '';
    const link = (text, onclick) => el('button', { type: 'button', className: 'link', onclick }, text);
    return el('div', { className: 'card-exits' },
      link('Plus tard', () => closeCard('Gardé plus bas, dans la file.')),
      found && state.code ? link('Ce n\'est pas le bon', () => {
        lookupToken += 1;
        patchEntry(entry.code, { statut: 'inconnu', refusee: true, fiche: null, candidats: null });
        renderManual({ ...state, groups: {}, choice: {}, sources: [], errors: {}, pending: new Set(), refused: true }, '');
      }) : '',
      link('Ne pas ajouter', () => {
        const kept = queueEntry(entry.code) ?? entry;
        closeCard();
        dropEntry(kept, entryTitle(kept));
      }));
  }

  /** Proposition de fiche, redessinée à chaque réponse de source. */
  function renderProposal(state) {
    const done = state.pending.size === 0;
    // S51 : à défaut de choix, la notice qui s'accorde avec les autres sources plutôt que la première.
    const retained = { ...agreeingChoice(state.groups), ...state.choice };
    const allPicks = Object.fromEntries(Object.entries(state.groups).map(([source, list]) => [source, list[retained[source]]]));
    if (state.kind === 'objet' && !state.objectChosen) {
      // Catégorie et support d'après la notice retenue, tant que l'utilisateur ne les a pas changés.
      state.objectType = detectedKind(allPicks) ?? state.objectType;
    }
    if (state.kind !== 'objet' && !state.bookChosen) {
      const proposed = detectedKind(allPicks);
      state.bookType = ADD_CHOICES.livre.some(([value]) => value === proposed) ? proposed : null;
      state.supposed = null;
    }
    const { picks, rejected } = consistentPicks(allPicks, typeOf(state), { trusted: state.trusted });
    const progress = el('ul', { className: 'scan-sources note' }, ...state.sources.map(({ name }) => {
      const list = state.groups[name];
      let text = 'en cours…';
      if (state.errors[name]) text = state.errors[name];
      else if (rejected.includes(name)) text = `écartée (titre sans rapport : « ${allPicks[name].fields.meta.titre} »)`;
      else if (list) text = list.length === 1 ? '1 notice' : `${list.length} notices`;
      else if (!state.pending.has(name)) text = 'aucune notice';
      return el('li', {}, `${SOURCE_LABELS[name]} : ${text}`);
    }));

    if (!Object.keys(picks).length) {
      if (!done) return result.replaceChildren(el('p', {}, `Recherche ${state.label}…`), progress);
      return renderManual(state, progress);
    }

    let merged = mergeCandidates(picks, typeOf(state), today());
    if (state.kind !== 'objet' && !state.bookChosen && !state.bookType) { // S173 : la catégorie du scan d'avant ne vaut pas pour celui-ci si sa série ou sa notice en disent une autre
      const type = supposedType(typeOf(state), merged, getItems());
      if (type !== typeOf(state)) {
        state.supposed = type;
        merged = mergeCandidates(picks, type, today());
      }
    }
    const chosen = shownWith(state, merged);
    const { meta } = chosen;
    // S117 : les choix se comparent à la fiche des sources, pas à la fiche déjà tranchée : ils restent visibles et modifiables.
    const board = done ? choiceBoard(merged, { prefix: 'scan', draft: (state.choix ??= {}), tout: false, source: false, onChange: (id) => { renderProposal(state); document.getElementById(id)?.focus({ preventScroll: true }); } }) : null;
    const price = state.kind === 'objet' ? null
      : priceField(state, meta.prixInitial?.devise === 'EUR' ? euros(meta.prixInitial.montant) : '');
    const borrowed = Object.values(picks).find(({ otherEdition }) => otherEdition);
    // Des notices indiscernables (mêmes année, éditeur, pages…) ne sont pas un vrai choix.
    const ambiguous = Object.entries(state.groups)
      // S52 : une seule liste, celle de la source qui donne la fiche ; les autres ne font que la compléter.
      .filter(([source, list]) => source === merged.sources.find(({ champs }) => champs.includes('titre'))?.nom && new Set(distinctions(list)).size > 1);
    const editions = ambiguous.map(([source, list]) => {
      const labels = distinctions(list); // S52 : seulement ce qui distingue les éditions
      return el('fieldset', { className: 'scan-editions' },
        el('legend', {}, `${list.length} ${state.kind !== 'objet' ? 'éditions portent cet ISBN' : isMusicType(resolveKind(typeOf(state)).type) ? 'pressages portent ce code' : 'éditions portent ce code'} (${SOURCE_LABELS[source]}) : ${retained[source] > 0 && state.choice[source] == null ? 'celle que confirment les autres sources est retenue' : 'une seule est retenue, à changer ici'}.`),
        ...list.map((_, index) => {
          const id = `edition-${source}-${index}`;
          const radio = el('input', { type: 'radio', name: `edition-${source}`, id, checked: retained[source] === index });
          radio.addEventListener('change', () => { state.choice[source] = index; state.trusted = source; state.choix = {}; state.couverture = {}; renderProposal(state); document.getElementById(id)?.focus(); });
          return el('div', { className: 'radio' }, radio, el('label', { htmlFor: id }, labels[index]));
        }));
    });

    const known = sameWorkNote(typeOf(state), meta, state.code);
    if (!known && done) confirmAbsent(typeOf(state), meta);
    result.replaceChildren(el('article', { className: 'proposal' },
      sameWorkBox(known) || '',
      el('div', { className: 'proposal-summary' },
        meta.couvertureUrl || context.photo ? el('img', { className: 'cover', src: meta.couvertureUrl ?? context.photo, alt: '', onerror: ({ target }) => target.remove() }) : null,
        el('div', {},
          el('h2', {}, [meta.titre, tomeText(meta), meta.sousTitre].filter(Boolean).join(' — ')),
          el('p', {}, factsOf(meta)),
          meta.serie && el('p', { className: 'note' }, `Série : ${meta.serie}`),
          distinctionsOf(meta) && !isMusicType(resolveKind(typeOf(state)).type) && el('p', { className: 'note' }, capitalize(distinctionsOf(meta))), // S50
          borrowed && el('p', { className: 'note' }, 'Fiche reprise d\'une autre édition du même livre : année, pages et couverture restent à compléter.'),
          trust(state, merged, picks, rejected, allPicks),
          why(`D'après : ${merged.sources.map(({ nom }) => SOURCE_LABELS[nom] ?? nom).join(', ')}.`,
            ...(borrowed ? [`Aucune source ne connaît ce code ; ${SOURCE_LABELS[borrowed.source]} connaît une autre édition, dont on garde l'œuvre (${Object.keys(borrowed.fields.meta).join(', ')}). L'ISBN scanné est conservé, et la fiche garde la trace de chaque source.`] : [])))),
      // S41 (D19) : catégorie et prix sur une ligne, puis l'action principale ; les éditions possibles ensuite.
      el('div', { className: 'proposal-options' }, typeSelect(state), price?.node ?? ''),
      addButtons((possession) => buildItem(withScannedCode(settled(state, mergeCandidates(picks, typeOf(state), today())), state), { type: chosenType(state), possession }), price, { added: (id) => { state.added = id; } }),
      ...editions,
      // Les réponses complètes seulement : une liste qui change sous le doigt se touche mal.
      board ? el('div', { className: 'proposal-choices' }, el('h3', {}, 'Les sources se contredisent'), el('p', { className: 'note' }, 'Sans choix de votre part, la valeur en place est gardée et le désaccord reste à trancher plus tard.'), board.node)
        : done ? coverChoices(chosen, (couvertureUrl) => { state.couverture = { couvertureUrl }; renderProposal(state); }) : '',
      photoChoice(meta.couvertureUrl),
      cardActions(state),
      progress));
    // S41 (D19) : l'action principale vient dans l'écran (petit téléphone, caméra ouverte), et y reste tant que
    // des sources répondent (chaque réponse redessine la carte) ; plus après la dernière, ni si l'on fait défiler.
    if (!state.revealed) {
      if (!state.watchingScroll) {
        state.watchingScroll = true;
        const stop = () => { state.revealed = true; };
        for (const type of ['wheel', 'touchstart', 'keydown']) window.addEventListener(type, stop, { once: true, passive: true });
      }
      if (done) state.revealed = true;
      // Sans animation : un défilement doux serait interrompu par le redessin suivant.
      requestAnimationFrame(() => result.querySelector('.proposal .primary')?.scrollIntoView({ block: 'nearest' }));
    }
  }

  function renderManual(state, progress) {
    const title = el('input', { id: 'manual-title', required: true, autocomplete: 'off', placeholder: state.kind === 'objet' ? 'Titre, artiste ou auteurice' : 'Titre, auteurice', value: state.titre ?? '' });
    title.addEventListener('input', () => { state.titre = title.value; });
    // S172 : ce qui a été versé depuis la photo d'une page, à corriger ici ; S187 : toujours là, un livre sans notice se décrit d'un coup
    const read = MANUAL_FIELDS.map(([name, label]) => {
      const input = el('input', { id: `manual-${name}`, autocomplete: 'off', value: context.saisi?.[name] ?? '', placeholder: 'facultatif', ...(name === 'annee' ? { inputMode: 'numeric' } : {}) });
      input.addEventListener('input', () => { context.saisi = { ...context.saisi, [name]: input.value }; });
      return el('div', { className: 'order-field' }, el('label', { htmlFor: input.id }, label), input);
    });
    /** La fiche saisie : le titre, ce qui vient de la photo, et l'éditeur probable à défaut. */
    const written = () => {
      if (!title.value.trim()) throw new Error('Indiquez au moins un titre.');
      const { auteurs = '', editeur = '', annee = '', serie = '', tome = '' } = Object.fromEntries(Object.entries(context.saisi ?? {}).map(([name, value]) => [name, value.trim()]));
      if (annee && !/^\d{4}$/.test(annee)) throw new Error('Année illisible : quatre chiffres, par exemple 1998.');
      const guessed = publisher && !editeur;
      const { issn } = context.lu ?? {};
      return {
        meta: {
          titre: title.value.trim(), ...(auteurs ? { auteurs: splitAuthors(auteurs) } : {}), ...(annee ? { annee: Number(annee) } : {}),
          ...(editeur || guessed ? { editeur: editeur || publisher.editeur } : {}), ...(serie ? { serie } : {}), ...(tome ? { tome } : {}),
        },
        ids: { ...(state.code ? { [state.kind === 'objet' ? 'ean' : 'isbn']: state.code } : {}), ...(issn ? { issn } : {}) },
        sources: [...photoSources(context.lu ?? {}, { titre: title.value.trim(), auteurs, editeur, annee, serie, tome, ...(issn ? { issn } : {}) }, today()),
          ...(guessed ? [{ nom: 'prefixe-isbn', date: today(), champs: ['editeur'], deduit: true }] : [])],
      };
    };
    const price = state.kind === 'objet' ? null : priceField(state, '');
    const search = el('button', { type: 'button', onclick: () => {
      const text = title.value.trim();
      if (text) searchText(text, { forState: state });
      else title.focus();
    } }, 'Chercher ce titre');
    // Éditeur probable : déduit des volumes de la collection au même préfixe ISBN, marqué comme tel dans la provenance.
    const publisher = state.kind === 'isbn' ? probablePublisher(getItems(), state.code) : null;
    // S50 : aussi pour une boîte ou un livret sans ISBN (jeu de rôle, jeu de société).
    const manualPage = pageField(state, () => title.value.trim());
    title.addEventListener('input', () => manualPage.refreshLinks());
    // S44 (C8) : toutes les sources en panne n'est pas « aucune ne connaît ce code ».
    const clues = el('div', { className: 'read-clues' }); // S178 : arrive après, sans redessiner ce que l'on tape
    context.showRead = () => clues.replaceChildren(...readClues(state));
    context.showRead();
    const outage = state.sources.length > 0 && state.sources.every(({ name }) => state.errors[name]);
    result.replaceChildren(el('article', { className: 'proposal' },
      context.photo && el('img', { className: 'manual-photo', src: context.photo, alt: 'Votre photo de l\'objet' }),
      el('p', {}, state.refused ? 'Notice écartée. Cherchez le titre imprimé, ou saisissez-le : le code est gardé.'
        : state.typed ? 'Seul le titre est obligatoire. Le reste se complète quand vous voulez.'
        : state.noCode ? 'Cherchez le titre de cet objet, ou saisissez-le simplement.' : outage
        ? `Recherche impossible : aucune source n'a répondu. ${navigator.onLine ? 'Réessayez dans un instant, ou saisissez' : 'Cet appareil est hors ligne. Saisissez'} le volume simplement.`
        : `Aucune source ne connaît ${state.label}. Cherchez le titre, ou saisissez-le simplement.`),
      state.noCode || state.refused ? '' : why('Les catalogues interrogés (BnF, Sudoc, Open Library, Inventaire…) ignorent souvent les livres récents ou de petits éditeurs. Chercher par titre trouve une autre édition : on en reprend l\'œuvre (titre, auteurices, série) en gardant l\'ISBN scanné.'),
      clues,
      state.typed ? '' : manualPage,
      publisher && el('div', {},
        el('p', { className: 'note' }, `Éditeur probable : ${publisher.editeur}. Il sera repris dans la fiche, modifiable.`),
        why(`Déduit du début de l'ISBN (${publisher.prefixe}), attribué à cet éditeur : ${plural(publisher.volumes, 'volume')} de votre collection le portent aussi.`)),
      el('div', { className: 'field' }, el('label', { htmlFor: 'manual-title' }, 'Titre'),
        el('div', { className: 'field-row' }, title, search)),
      el('div', { className: 'order-fields' }, ...read),
      context.code && !pdfContext ? el('div', { className: 'read-page' }, el('button', { type: 'button', onclick: () => readTitlePage(state, progress) }, 'Lire une page en photo'),
        el('p', { className: 'note' }, 'La page de titre donne le titre et l\'auteurice ; celle de copyright, l\'éditeur, l\'année et souvent un ISBN.')) : '',
      typeSelect(state),
      price?.node ?? '',
      addButtons((possession) => buildItem(written(), { type: chosenType(state), possession }), price),
      photoChoice(false),
      cardActions(state, { found: false }),
      state.typed ? manualPage : '',
      progress));
  }

  /**
   * ISBN inconnu des sources : le relais ne cherche pas par ISBN (aucun des sites lus ne le permet), il lit la page
   * dont on colle l'adresse. Lien de recherche web de l'ISBN pour la trouver ; l'ISBN scanné est gardé.
   */
  function pageField(state, queryOf = () => '') {
    const code = state?.code ?? null;
    const web = el('a', {
      href: `https://www.google.com/search?q=${encodeURIComponent(code ?? '')}`, target: '_blank', rel: 'noopener noreferrer',
    }, 'Chercher ce code sur le web');
    // Liens par site : titre saisi s'il y en a un, sinon l'ISBN ; mis à jour à la frappe.
    const siteLinks = el('span', { className: 'page-search-links' });
    const refreshLinks = () => {
      const links = pageSearchLinks(queryOf() || code);
      siteLinks.replaceChildren(...(links.length ? ['Chercher la page : '] : []), ...links.flatMap(({ label, url }, index) => [
        index ? ' · ' : '',
        el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label),
      ]));
    };
    refreshLinks();
    // Librairies : pour vérifier soi-même titre, auteur, éditeur et couverture ; pages non lisibles par le relais.
    const shopLinks = el('span', { className: 'page-search-links' });
    const refreshShops = () => {
      const links = bookshopSearchLinks(queryOf() || code);
      shopLinks.replaceChildren(...(links.length ? ['En librairie : '] : []), ...links.flatMap(({ label, url }, index) => [
        index ? ' · ' : '',
        el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label),
      ]), ...(links.length ? [' (à recopier vous-même)'] : []));
    };
    refreshShops();
    const relay = Boolean(getRelay());
    // S36 : la fiche copiée par le favori « Copier la fiche » se colle ici, avec ou sans relais.
    const url = el('input', {
      id: 'manual-page', type: relay ? 'url' : 'text', inputMode: 'url', autocomplete: 'off',
      placeholder: relay ? 'https://www.legrog.org/jeux/… ou fiche copiée' : 'Fiche copiée par le favori',
    });
    takeClip(url, code);
    const read = () => {
      const value = url.value.trim();
      if (isClip(value)) useClip(value, code);
      else if (pastedClip && value === pastedClip.url) useClip(pastedClip.text, code);
      else if (value && relay) readPage(value, code);
      else if (value) status.textContent = 'Sans relais de lecture, collez la fiche copiée par le favori « Copier la fiche » (Menu → Avancé).';
      else url.focus();
    };
    const clipHint = el('p', { className: 'note' },
      'Sur la page de l\'ouvrage (GRoG, librairie, site d\'occasion…), cliquez sur le favori « Copier la fiche », puis collez ici.');
    url.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      read();
    });
    const pageBlock = el('div', { className: 'field' },
      el('label', { htmlFor: 'manual-page' }, relay
        ? 'Adresse de la page du produit (GRoG, Black Book Éditions, Philibert) ou fiche copiée'
        : 'Fiche copiée depuis la page de l\'ouvrage'),
      el('div', { className: 'field-row' }, url, el('button', { type: 'button', onclick: read }, 'Lire la page'),
        canReadClipboard() ? el('button', { type: 'button', onclick: () => pasteFromClipboard(url, code) }, 'Coller la fiche') : null),
      clipHint,
      el('p', { className: 'note' }, siteLinks),
      el('p', { className: 'note' }, ...(code ? [web, ', ou ouvrez'] : ['Ouvrez']), ' un de ces liens (nouvel onglet), puis copiez ici l\'adresse de la fiche trouvée.'),
      el('p', { className: 'note' }, shopLinks));
    pageBlock.refreshLinks = () => { refreshLinks(); refreshShops(); };
    return pageBlock;
  }

  /** S174 : ajouté avant la dernière réponse (la couverture vient souvent après le titre), le volume prend ce qui manquait ; rien si l'ajout est annulé. */
  function completeAdded(state) {
    const item = getItem(state.added);
    if (!item || !canEditLibrary()) return;
    const retained = { ...agreeingChoice(state.groups), ...state.choice };
    const groups = Object.fromEntries(Object.entries(state.groups).map(([source, list]) => [source, [list[retained[source] ?? 0]]]));
    const next = completeLate(item, groups, today());
    if (next !== item) saveItem(next);
  }

  /** Interroge toutes les sources en parallèle ; la fiche s'affiche dès la première réponse. */
  function lookup(code, preferred = null, seed = null) {
    const parsed = parseCode(code);
    const kind = parsed.kind === 'isbn' ? 'isbn' : 'objet';
    const value = lookupValue(parsed);
    const token = ++lookupToken;
    const keys = currentKeys();
    const sources = sourcesForCode(parsed.kind, keys, parsed.code);
    if (queueEntry(value)) claimCode(value);
    const state = {
      defaut: queueEntry(value)?.defaut,
      kind, code: value, label: kind === 'isbn' ? `l'ISBN ${value}` : `le code ${value}`, objectType: null,
      sources, groups: {}, choice: {}, errors: {}, pending: new Set(sources.map(({ name }) => name)),
    };
    if (seed) {
      // Page produit déjà lue : son candidat rejoint ceux des sources interrogées par le code qu'elle porte.
      state.groups[seed.source] = [seed];
      state.sources = [...sources, { name: seed.source }];
    }
    renderProposal(state);
    for (const source of sources) {
      source.lookupByCode(value, keys)
        .then((candidates) => {
          if (candidates.length) state.groups[source.name] = candidates;
          if (preferred?.source === source.name) {
            const index = candidates.findIndex(({ fields }) => JSON.stringify(fields.ids) === JSON.stringify(preferred.fields.ids));
            if (index >= 0) {
              state.choice[source.name] = index;
              state.trusted = source.name; // résultat choisi dans la recherche par titre
            }
          }
        })
        .catch((error) => { state.errors[source.name] = error.message.replace(/^\w+ : /, ''); })
        .finally(() => {
          state.pending.delete(source.name);
          // S52 : la réponse range aussi l'objet dans la file, même si l'on est déjà passé au suivant.
          if (!state.pending.size) settleEntry(value, Object.fromEntries(Object.entries(state.groups).filter(([, list]) => !list.some((item) => item === seed))), { failures: Object.keys(state.errors).length, total: sources.length });
          if (!state.pending.size && state.added) completeAdded(state);
          if (token === lookupToken) renderProposal(state);
        });
    }
  }

  /** PDF d'un livre déjà en fiche : le rattacher plutôt que créer un doublon. */
  function attachButtons(items) {
    return el('div', { className: 'scan-actions' }, ...items.map((item) => el('button', {
      type: 'button',
      className: 'primary',
      onclick: () => {
        try {
          saveItem(attachPdf(item, pdfOptions()));
          status.textContent = `PDF rattaché à « ${summaryOf(item)} ».`;
          result.replaceChildren();
          closePdf();
        } catch (error) {
          status.textContent = error.message;
        }
      },
    }, `Rattacher le PDF à « ${summaryOf(item)} »`)));
  }

  /** Panneau du PDF en cours : indices trouvés, lien de partage, exemplaire papier. */
  function renderPdfBox(found) {
    const link = el('input', { id: 'pdf-link', type: 'url', inputMode: 'url', autocomplete: 'off', placeholder: 'https://…', value: pdfContext.link });
    const service = el('p', { className: 'note' }, 'Lien de partage de votre cloud (Drive, Nextcloud, Dropbox…), facultatif : le fichier n\'est ni envoyé ni conservé.');
    link.addEventListener('input', () => {
      pdfContext.link = link.value;
      const name = /^https?:\/\//i.test(link.value) && cloudService(link.value);
      service.textContent = name ? `Service : ${name}.` : 'Lien de partage de votre cloud (Drive, Nextcloud, Dropbox…), facultatif : le fichier n\'est ni envoyé ni conservé.';
    });
    const paper = el('input', { type: 'checkbox', id: 'pdf-paper', checked: pdfContext.paper });
    paper.addEventListener('change', () => { pdfContext.paper = paper.checked; });
    const clue = (text, action) => el('li', {}, el('button', { type: 'button', className: 'link', onclick: action }, text));
    const clues = [
      ...found.isbns.map(({ isbn, from }) => clue(`ISBN ${isbn} (${from})`, () => addFromCode(isbn))),
      ...found.titles.map(({ text, from }) => clue(`« ${text} » (${from})`, () => searchText(text))),
    ];
    pdfBox.replaceChildren(el('article', { className: 'proposal' },
      el('h2', {}, `PDF : ${pdfContext.fileName}`),
      el('p', { className: 'note' }, `${plural(found.pages, 'page')}, lu sur cet appareil.${found.isbns.length ? '' : ' Aucun ISBN trouvé dans les métadonnées ni sur les premières et dernières pages.'}`),
      clues.length ? el('div', {}, el('p', {}, 'Indices (choisissez-en un autre si la proposition ne convient pas) :'), el('ul', { className: 'pdf-clues' }, ...clues)) : null,
      el('div', { className: 'field' }, el('label', { htmlFor: 'pdf-link' }, 'Lien du PDF'), link, service),
      el('div', { className: 'check' }, paper, el('label', { htmlFor: 'pdf-paper' }, 'J\'ai aussi l\'exemplaire papier')),
      el('div', { className: 'actions' }, el('button', { type: 'button', onclick: () => { closePdf(); showStart(); } }, 'Abandonner ce PDF'))));
  }

  /** Exemplaire de plus d'un volume possédé (S52) : même fiche, marquée comme voulue. */
  function extraCopyButton(code, existing) {
    const mine = existing.filter(({ possession }) => possession === 'possede');
    if (!mine.length || !canEditLibrary()) return '';
    return el('div', { className: 'scan-actions' }, el('button', {
      type: 'button',
      onclick: () => {
        setContext({ extra: mine });
        lookup(code);
      },
    }, 'Ajouter un exemplaire de plus'));
  }

  function addFromCode(input, { fromQueue = false } = {}) {
    const press = splitPress(input);
    if (press && !pdfContext) return addPress(press, { fromQueue });
    const code = press?.ean ?? input;
    const parsed = parseCode(code);
    if (!parsed) {
      status.textContent = `Code non reconnu : ${code}. Vérifiez la saisie (clé de contrôle).`;
      return;
    }
    const value = lookupValue(parsed);
    if (context.code === value && result.childElementCount) return; // toujours devant la caméra : la carte est déjà ouverte
    const existing = findByCode(getItems(), parsed.code);
    if (existing.length && !isPeriodical(parsed.code)) { // S50 : PDF d'un magazine
      lookupToken += 1;
      setContext();
      status.textContent = 'Ce code est déjà dans la bibliothèque : rien n\'a été ajouté.';
      const verdict = verdictFor(parsed.code);
      result.replaceChildren(verdictCard(verdict, arrivedButtons(verdict.found)), pdfContext ? attachButtons(existing) : extraCopyButton(parsed.code, existing));
      return;
    }
    // S52 : l'objet entre dans la file avant toute recherche ; rien ne se perd si l'on passe au suivant, hors ligne compris.
    // Un PDF n'y entre pas : son lien de partage ne vit que le temps de cette saisie.
    const keep = canEditLibrary() && !pdfContext;
    const known = keep && queueEntry(value);
    if (known?.statut === 'trouve' || known?.refusee) {
      openEntry(known);
      status.textContent = `${entryTitle(known)} : déjà dans la file.`;
      return;
    }
    if (keep) enqueueCode(parsed.code);
    if (!navigator.onLine && keep) {
      closeCard(`Hors ligne : ${value} est gardé dans la file, cherché au retour du réseau.`);
      return;
    }
    setContext(keep ? { code: value, fromQueue } : {});
    status.textContent = parsed.kind === 'isbn' ? `ISBN ${parsed.isbn13} lu.` : `Code-barres ${parsed.code} lu.`;
    lookup(parsed.code);
  }

  /** Ouvre un objet de la file dans la carte, avec les notices déjà reçues : aucune nouvelle recherche (S52). */
  function openEntry(entry) {
    const pressed = entry.kind === 'periodique' || (isPeriodical(entry.code) && !entry.candidats); // avant S171, le code seul
    if (pressed) {
      const press = { ean: entry.ean ?? entry.code, extension: entry.extension ?? null };
      query.value = joinPress(press);
      addPress(press, { entry, fromQueue: true });
      result.scrollIntoView({ block: 'start' });
      return;
    }
    if (entry.statut === 'attente' || entry.statut === 'erreur' || (entry.statut === 'trouve' && !entry.candidats)) return addFromCode(entry.code, { fromQueue: true });
    lookupToken += 1;
    const noCode = entry.kind === 'sans-code';
    const groups = entry.candidats ?? {};
    setContext({ code: entry.code, photo: entry.photo, keepPhoto: true, fromQueue: true });
    query.value = noCode ? '' : entry.code;
    status.textContent = `${entryTitle(entry)} : ouvert depuis la file.`;
    if (entry.choix === 'magazine') { // S170
      renderMagazine({ typed: entry.titre ?? '', ean: noCode ? null : entry.code });
      result.scrollIntoView({ block: 'start' });
      return;
    }
    const books = entry.kind === 'isbn';
    renderProposal({
      kind: books ? 'isbn' : 'objet', noCode, code: noCode ? null : entry.code, label: noCode ? 'cet objet' : books ? `l'ISBN ${entry.code}` : `le code ${entry.code}`,
      titre: entry.titre, refused: entry.refusee, defaut: entry.defaut,
      ...(books ? { bookType: entry.choix ?? null, bookChosen: Boolean(entry.choix) } : { objectType: entry.choix ?? null, objectChosen: Boolean(entry.choix) }),
      sources: Object.keys(groups).map((name) => ({ name })), groups, choice: {}, errors: {}, pending: new Set(),
    });
    // La liste est plus bas : la carte vient à l'écran, et le focus avec elle.
    result.scrollIntoView({ block: 'start' });
    result.focus({ preventScroll: true });
    if (noCode) pagesOf(entry.code).then((photos) => { const photo = photos.find(({ objet }) => objet); if (photo) readObject(photo); }); // S178
  }

  /** Recherche par titre. Avec forState (code inconnu des sources), le résultat choisi garde le code scanné. */
  async function searchText(text, { forState = null, titre = text } = {}) {
    const token = ++lookupToken;
    if (forState && context.code) patchEntry(context.code, { titre }); // retrouvé si l'on remet à plus tard (S52)
    if (!forState) setContext();
    status.textContent = `Recherche de « ${text} »…`;
    result.replaceChildren();
    const keys = currentKeys();
    // Un PDF n'est jamais un disque : sources de livres seulement.
    // S50 : la catégorie choisie décide des sources, pas la nature du code (une boîte de JdR porte un EAN) ; sans catégorie, toutes.
    const wanted = pdfContext ? 'livre' : forState && typeOf(forState);
    const category = wanted ? resolveKind(wanted).type : null; // S35 : Wikidata n'est interrogé que pour un jeu ou sans catégorie
    const books = category && isBookKind(category);
    const sources = !category ? activeSources(keys)
      : sourcesForCode(books ? 'isbn' : 'ean', keys).filter(({ name }) => !['discogs', 'musicbrainz'].includes(name) || rayonOfType(category) !== 'ludotheque');
    // BnF (S31) : vidéos pour un film ou une série, textes imprimés pour un livre ou un JdR, les deux sans catégorie ; rien sinon.
    const doctypes = !category ? 'a h' : books ? 'a' : rayonOfType(category) === 'films' ? 'h' : null;
    const list = el('ol', { className: 'search-results' });
    let framed = null; // ce que l'entourage de la liste supposait : des résultats, ou aucun
    const shown = new Set(); // S193 : une ligne montrée ne bouge plus ; les suivantes s'ajoutent dessous
    const asks = sources.map(async (source) => source.search(text, keys, { doctypes, category }));
    return asTheyCome(asks, ({ values, failures, waiting }) => {
      // S50 : même échelle de pertinence pour toutes les sources (js/ranking.js).
      const fresh = rankCandidates(values.flat(), text).slice(0, 20).filter((candidate) => !shown.has(candidate));
      for (const candidate of fresh) shown.add(candidate);
      list.append(...fresh.map(resultLine));
      const failed = failures.length ? ` (${failures.join(' ; ')})` : '';
      const still = `${plural(waiting, 'source')} ${waiting > 1 ? 'n\'ont' : 'n\'a'} pas encore répondu`;
      if (waiting) status.textContent = shown.size ? `${plural(shown.size, 'résultat')} ; ${still}.` : `Rien pour l'instant ; ${still}.`;
      else {
        status.textContent = shown.size ? `${plural(shown.size, 'résultat')}${failed}.`
          // S44 (C8) : une panne n'est pas une absence.
          : sources.length && failures.length === sources.length
            ? `Recherche impossible : aucune source n'a répondu. ${navigator.onLine ? 'Réessayez dans un instant.' : 'Cet appareil est hors ligne.'}`
            : `Aucun résultat${failed}.`;
      }
      if (framed !== shown.size > 0 || (!waiting && !shown.size)) frame(shown.size, !waiting); // sinon rien ne bouge : une adresse s'y tape peut-être
    }, { isCurrent: () => token === lookupToken });

    /** Ce qui entoure la liste : « le saisir », « garder », les pages de jeu de rôle. Posé à la première réponse, revu à la dernière. */
    function frame(count, done) {
      framed = count > 0;
      // Jeux de rôle : les sources ouvertes en connaissent peu ; liens vers les pages lisibles par le relais.
      const rpg = (count || done) && resolveKind(forState ? typeOf(forState) : getSettings().ajoutType).type === 'jdr' && !pdfContext;
      const rpgPages = rpg ? el('div', { className: 'rpg-pages' },
        el('h3', {}, count ? 'Pas dans la liste ?' : 'Jeu de rôle introuvable dans les sources ouvertes'),
        pageField(forState, () => text)) : '';
      // S52 : rien trouvé, rien perdu — le titre rejoint la file, à identifier plus tard.
      const keepTitle = done && !count && !pdfContext && canEditLibrary() ? el('div', { className: 'scan-actions' }, el('button', {
        type: 'button',
        onclick: () => {
          if (!context.code) keepObject({ titre: text });
          closeCard(`« ${text} » est gardé dans la file, à identifier.`);
        },
      }, forState ? 'Garder pour plus tard' : `Garder « ${text} » pour plus tard`)) : '';
      // S187 : toujours possible, même quand la liste n'est pas vide mais ne contient pas le bon livre.
      const typeIt = !pdfContext && canEditLibrary() ? el('div', { className: 'scan-actions' }, el('button', {
        type: 'button', onclick: () => { lookupToken += 1; renderManual(forState ? { ...forState, titre } : typedState(titre), ''); result.scrollIntoView({ block: 'start' }); },
      }, count ? 'Ce n\'est aucun de ceux-là : le saisir' : 'Le saisir moi-même')) : '';
      const focused = result.contains(document.activeElement);
      result.replaceChildren(count ? '' : typeIt, keepTitle, rpgPages && !count ? rpgPages : '', list, count ? typeIt : '', count ? rpgPages : '');
      if (focused) result.focus({ preventScroll: true });
    }

    function resultLine(candidate) {
      const { meta, ids } = candidate.fields;
      const choose = () => {
        lookupToken += 1; // S193 : les réponses encore en route ne recouvrent pas ce choix
        if (forState?.code) {
          return renderProposal({ ...forState, sources: [], groups: { [candidate.source]: [asOtherEdition(candidate)] }, choice: {}, errors: {}, pending: new Set() });
        }
        const code = ids?.isbn ?? ids?.ean;
        if (code && findByCode(getItems(), code).length) return addFromCode(code);
        if (code) return lookup(code, candidate); // un objet photographié garde sa photo et sa place dans la file (context)
        // Disque, film, jeu (S31) ; un jeu de rôle reconnu par la BnF (S50) s'ajoute comme un livre.
        const object = candidate.source === 'musicbrainz' || (candidate.fields.type && !isBookKind(candidate.fields.type));
        const state = {
          kind: object ? 'objet' : 'isbn', code: null, label: '', objectType: null,
          sources: [], groups: { [candidate.source]: [candidate] }, choice: {}, errors: {}, pending: new Set(),
        };
        return renderProposal(state);
      };
      return el('li', {},
        // S50 : la couverture aide à reconnaître l'édition ; place gardée quand aucune source ne la donne.
        meta.couvertureUrl ? el('img', { className: 'search-cover', src: meta.couvertureUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }) : el('span', { className: 'search-cover', 'aria-hidden': 'true' }),
        el('div', {}, el('strong', {}, [meta.titre, tomeText(meta), meta.sousTitre].filter(Boolean).join(' — ')), resultBadge(candidate.fields),
          el('span', { className: 'note' }, ` — ${candidate.fields.type ? `${kindLabel(candidate.fields.type)} · ` : ''}${factsOf(meta)} (${SOURCE_LABELS[candidate.source]})`),
          distinctionsOf(meta) && !isMusicType(resolveKind(candidate.fields.type).type) ? el('span', { className: 'note search-distinction' }, capitalize(distinctionsOf(meta))) : ''),
        el('button', { type: 'button', onclick: choose, 'aria-label': `Choisir ${meta.titre}${meta.annee ? `, ${meta.annee}` : ''}` }, 'Choisir'));
    }
  }

  /** Une fiche à saisir, sans code ni notice ; la catégorie est celle du dernier ajout (S187). */
  const typedState = (titre) => ({
    kind: 'objet', noCode: true, typed: true, code: null, label: 'ce titre', titre, objectType: getSettings().ajoutType ?? null,
    sources: [], groups: {}, choice: {}, errors: {}, pending: new Set(),
  });

  /**
   * Adresse d'une page produit collée : lue par le relais, puis complétée par les sources si elle porte un code.
   * scannedCode : ISBN déjà scanné, gardé dans la fiche si la page n'en porte pas.
   */
  async function readPage(url, scannedCode = null, clip = null, titre = '') {
    const token = ++lookupToken;
    result.replaceChildren();
    // S57 : page d'un financement participatif, copiée par le favori ou par sa seule adresse → une commande à noter.
    if (canEditLibrary() && isCampaignPage(clip ? parseClip(clip).url : url)) {
      if (clip) {
        const page = parseClip(clip);
        return renderOrder(campaignFromPage(page.html, page.url));
      }
      if (!getRelay() || !campaignTarget(url)) return renderOrder(campaignFromUrl(url));
      // S58 : lue par le relais ; en cas d'échec, l'adresse suffit à commencer la saisie.
      status.textContent = 'Lecture de la page de souscription…';
      let seed = campaignFromUrl(url);
      let note = '';
      try {
        seed = await readCampaign(url, getRelay());
      } catch (error) {
        note = `${error.message}. Complétez à la main.`;
      }
      if (token === lookupToken) renderOrder(seed, { note });
      return;
    }
    if (!clip && !isKnownPage(url)) {
      status.textContent = 'Pages lisibles : fiches d\'ouvrage du GRoG, pages produit de Black Book Éditions et de Philibert.';
      if (titre) {
        status.textContent = 'Ce site ne peut pas être lu directement.';
        result.replaceChildren(el('div', { className: 'actions' }, el('button', { type: 'button', className: 'primary', onclick: () => { query.value = titre; searchText(titre); } }, `Chercher « ${titre} »`)));
      }
      if (canEditLibrary()) result[titre ? 'append' : 'replaceChildren'](el('p', {}, 'Vous l\'avez commandé sur ce site\u00a0? ', el('button', { type: 'button', className: 'link', onclick: () => renderOrder({ lien: url }) }, 'Noter la commande')));
      return;
    }
    status.textContent = clip ? 'Lecture de la fiche copiée…' : 'Lecture de la page…';
    let candidates;
    try {
      // S36 : fiche copiée par le favori « Copier la fiche » (tout site, sans relais), sinon page lue par le relais.
      candidates = clip ? fromClip(clip) : await fromProductPage(url, getRelay());
    } catch (error) {
      if (token === lookupToken) status.textContent = error.message;
      return;
    }
    if (token !== lookupToken) return;
    let [page] = candidates;
    if (page && scannedCode && !page.fields.ids?.isbn && !page.fields.ids?.ean) {
      const key = parseCode(scannedCode)?.kind === 'isbn' ? 'isbn' : 'ean'; // S50 : une boîte porte un EAN
      page = { ...page, fields: { ...page.fields, ids: { ...page.fields.ids, [key]: scannedCode } } };
    }
    if (!page) {
      status.textContent = 'Cette page n\'est pas une fiche d\'ouvrage ou de produit : ouvrez la page du livre lui-même.';
      return;
    }
    const code = page.fields.ids?.isbn ?? page.fields.ids?.ean;
    if (code && findByCode(getItems(), code).length) return addFromCode(code);
    if (page.photo) context = { ...context, photo: page.photo, keepPhoto: true }; // couverture jointe par le favori
    status.textContent = `Page lue (${SOURCE_LABELS[page.source]})${code ? ` : code ${code}, recherche dans les autres sources.` : '.'}${page.rappel ? ` ${page.rappel}` : ''}`;
    if (code) return lookup(code, null, page);
    lookupToken += 1;
    return renderProposal({
      kind: page.fields.type && !isBookKind(page.fields.type) ? 'objet' : 'isbn', code: null, label: '', objectType: null, sources: [], groups: { [page.source]: [page] }, choice: {}, errors: {}, pending: new Set(),
    });
  }

  /** S74 : une page que l'application sait lire est lue ; sinon l'ISBN de son adresse ; sinon son titre. */
  function receiveShared({ url, titre, code }) {
    setContext();
    query.value = url ?? code ?? titre;
    if (!canEditLibrary()) return code ? verify(code) : verify(titre, { byTitle: true });
    if (url && (isCampaignPage(url) || (isKnownPage(url) && getRelay()))) return readPage(url);
    if (code) return onCode(code);
    if (url) return readPage(url, null, null, titre);
    return onTitle(titre);
  }

  function onCode(code) {
    cutShelving(); // S89 : un nouveau scan coupe la scène
    query.value = code;
    if (!canEditLibrary()) return verify(code);
    const parsed = !splitPress(code) && parseCode(code);
    if (!parsed || pdfContext) { // un magazine se reconnaît à son numéro (addPress), un PDF se joint à sa fiche
      navigator.vibrate?.(40);
      return addFromCode(code);
    }
    const value = lookupValue(parsed);
    if (context.code === value && result.childElementCount) return; // toujours devant la caméra : la carte est déjà ouverte
    if (answer.childElementCount && answer.dataset.code === code) return; // … ou, hors ligne, la réponse
    const verdict = verdictFor(code);
    if (verdict.found.length) return verify(code, { verdict });
    const waited = queueEntry(value);
    navigator.vibrate?.(waited ? [40, 60, 40] : 40);
    addFromCode(code);
    sayAbsent(waited ? { ...verdict, text: 'Scanné, pas encore ajouté' } : verdict, code, false, waited ? null : value);
  }

  /** Un titre : la réponse d'abord, puis les catalogues s'il n'est pas chez vous. */
  function onTitle(text) {
    cutShelving();
    if (pdfContext) return searchText(text);
    const verdict = lookFor(text, true);
    if (!canEditLibrary() || verdict.found.length || ['file', 'invalide'].includes(verdict.kind)) return verify(text, { byTitle: true, verdict });
    addByTitle(text);
    sayAbsent(verdict, text, true);
  }

  /** Fiche copiée (S36) : lue pour l'ajouter ; en consultation, son code ou son titre est cherché. */
  function useClip(clip, scannedCode = null) {
    if (canEditLibrary()) {
      let campaign = null; // S57 : déjà commandé ?
      try {
        const page = parseClip(clip);
        campaign = isCampaignPage(page.url) && campaignFromPage(page.html, page.url).titre;
      } catch { /* readPage dira ce qui manque */ }
      const verdict = campaign && lookFor(campaign, true);
      return verdict && verdict.found.length ? verify(campaign, { byTitle: true, verdict }) : readPage(null, scannedCode, clip);
    }
    try {
      const page = parseClip(clip);
      if (isCampaignPage(page.url)) { // S57 : déjà commandé ?
        query.value = campaignFromPage(page.html, page.url).titre;
        return verify(query.value, { byTitle: true });
      }
      const [{ fields }] = fromClip(clip);
      const code = fields.ids?.isbn ?? fields.ids?.ean;
      query.value = code ?? fields.meta?.titre ?? '';
      return code ? verify(code) : verify(fields.meta?.titre ?? '', { byTitle: true });
    } catch (error) {
      status.textContent = error.message;
    }
  }
  // Collée, la fiche n'entre pas dans le champ (tout le HTML) : son adresse s'y affiche, la fiche est lue aussitôt.
  let pastedClip = null;
  const takeClip = (input, scannedCode = null) => input.addEventListener('paste', (event) => {
    const text = event.clipboardData?.getData('text') ?? '';
    if (!isClip(text)) return;
    event.preventDefault();
    try {
      input.value = parseClip(text).url;
    } catch {
      input.value = '';
    }
    pastedClip = { url: input.value, text };
    useClip(text, scannedCode);
  });
  takeClip(query);
  /** Bouton « Coller la fiche » : presse-papiers lu directement ; input : champ où afficher l'adresse. */
  const pasteFromClipboard = async (input, scannedCode = null) => {
    try {
      const text = await clipFromClipboard();
      input.value = parseClip(text).url;
      pastedClip = { url: input.value, text };
      useClip(text, scannedCode);
    } catch (error) {
      status.textContent = error.message;
    }
  };
  clipButton?.addEventListener('click', () => pasteFromClipboard(query));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    cutShelving();
    const text = query.value.trim();
    if (!text) return;
    if (isClip(text)) return useClip(text);
    if (pastedClip && text === pastedClip.url) return useClip(pastedClip.text);
    const campaign = isCampaignPage(text) && lookFor(campaignFromUrl(text).titre, true); // S57 : déjà commandé ?
    if (campaign && (campaign.found.length || !canEditLibrary())) return verify(campaignFromUrl(text).titre, { byTitle: true, verdict: campaign });
    if (/^https?:\/\//i.test(text)) {
      if (!canEditLibrary()) { status.textContent = 'Cette bibliothèque est en consultation : tapez plutôt le titre.'; return; }
      setContext();
      readPage(text);
    }
    else if (/^[\d\s-]+X?$/i.test(text) && text.replace(/\D/g, '').length >= 8) onCode(text); // S188 : « 1984 » est un titre
    else onTitle(text);
  });

  // S45 : Retour arrête la caméra avant de quitter le Scanner.
  const cameraLayer = createLayer(() => { if (stopCamera) cameraButton.click(); });
  cameraButton.addEventListener('click', async () => {
    if (stopCamera) {
      stopCamera();
      stopCamera = null;
      video.hidden = true;
      cameraButton.textContent = 'Activer la caméra';
      cameraLayer.sync(false);
      return;
    }
    cameraButton.disabled = true;
    status.textContent = 'Ouverture de la caméra…';
    try {
      video.hidden = false;
      stopCamera = await startCamera(video, onCode, {
        press: knownPeriodicals(getItems(), getPeriodicals()).length > 0,
        onPress: () => { status.textContent = 'Magazine : gardez aussi à l\'image le petit code imprimé à droite, il porte le numéro.'; },
      });
      cameraButton.textContent = 'Arrêter la caméra';
      cameraLayer.sync(true);
      status.textContent = 'Visez le code-barres, à une dizaine de centimètres.';
    } catch (error) {
      video.hidden = true;
      status.textContent = error.name === 'NotAllowedError'
        ? 'Accès à la caméra refusé : autorisez-le dans le navigateur, ou utilisez une photo ou la saisie.'
        : `Caméra indisponible (${error.message}). Utilisez une photo ou la saisie.`;
    } finally {
      cameraButton.disabled = false;
    }
  });

  photoInput.addEventListener('change', async () => {
    const [file] = photoInput.files;
    photoInput.value = '';
    if (!file) return;
    status.textContent = 'Lecture de la photo…';
    try {
      const code = await detectCode(await createImageBitmap(file));
      if (code) onCode(code);
      else if (!canEditLibrary()) status.textContent = 'Aucun code-barres lisible sur cette photo : rapprochez-vous et évitez les reflets.';
      else {
        // S52 : pas de code, pas d'impasse ; l'objet entre dans la file avec sa photo.
        const entry = keepObject({ photo: await photoToDataUrl(file) });
        openEntry(entry);
        status.textContent = 'Pas de code-barres sur cette photo : lecture de son texte…';
        // S178 : la photo entière, pour la lire ; sans base locale, elle se lit quand même tout de suite.
        const page = { compte: getUser()?.uid, bibliotheque: getLibrary()?.id, entree: entry.code, nom: 'Objet photographié', image: file, objet: true };
        await readObject(await keepPhoto(page).catch(() => ({ id: crypto.randomUUID(), tours: 0, zone: null, ...page })), true);
      }
    } catch (error) {
      status.textContent = error.message;
    }
  });

  pdfInput.addEventListener('change', async () => {
    const [file] = pdfInput.files;
    pdfInput.value = '';
    if (!file) return;
    lookupToken += 1;
    result.replaceChildren();
    pdfBox.replaceChildren();
    status.textContent = `Lecture de ${file.name} sur cet appareil…`;
    try {
      const found = await identifyPdf(file);
      pdfContext = { fileName: file.name, link: '', paper: false };
      renderPdfBox(found);
      const [first] = found.isbns;
      if (first) {
        status.textContent = `ISBN ${first.isbn} trouvé (${first.from}).`;
        addFromCode(first.isbn);
      } else if (found.titles.length) {
        searchText(found.titles[0].text);
      } else {
        status.textContent = 'Ni ISBN ni titre exploitable dans ce PDF : cherchez le titre ci-dessus.';
      }
    } catch (error) {
      status.textContent = error.message;
    }
  });

  root.replaceChildren(
    heading, viewfinder ?? '',
    getLibraries().length > 1 ? el('p', { className: 'note' }, `Bibliothèque : ${getLibrary()?.nom ?? ''}${canEditLibrary() ? '' : ' (en consultation : vous pouvez seulement vérifier)'} — à changer en haut de l'écran. Un livre est cherché dans toutes vos bibliothèques.`) : '',
    phone ? '' : arrival.node,
    el('div', { className: 'scan-inputs' },
      hasCamera() && !viewfinder ? cameraButton : null,
      el('label', { htmlFor: 'scan-photo', className: 'button' }, ...twoLabels('Lire une photo', 'Photo')),
      photoInput,
      el('label', { htmlFor: 'scan-pdf', className: 'button' }, ...twoLabels('Importer un PDF', 'PDF')),
      pdfInput,
      clipButton),
    viewfinder ? '' : video, form, phone ? arrival.node : '', magazineEntry, orderEntry, answer, status, pdfBox, result, waiting.node, queueBox);
  showStart();
  // Lancé depuis l'icône (appui long) : la caméra s'ouvre d'elle-même ; sans caméra, le champ de saisie prend le focus.
  if (shared) receiveShared(shared);
  else if (searched) {
    query.value = searched;
    form.requestSubmit();
  } else if (launch) {
    if (hasCamera()) cameraButton.click();
    else query.focus();
  }
  // Objets gardés hors ligne (ici ou sur un autre appareil) : cherchés à l'ouverture et au retour du réseau.
  runQueue();
  window.addEventListener('online', runQueue);
  window.addEventListener('offline', showQueue);
  // La file seule fait redessiner : le reste du store (une photo, une lecture) n'y change rien.
  let shown = getBurst();
  const stopWatch = subscribe(() => {
    if (getBurst() === shown) return;
    shown = getBurst();
    showQueue();
    waiting.refresh();
  });

  return () => {
    lookupToken += 1;
    stopCamera?.();
    stopWatch();
    waiting.stop();
    window.removeEventListener('online', runQueue);
    window.removeEventListener('offline', showQueue);
  };
}
