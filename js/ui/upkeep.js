// Écran « Collation » (« Entretien » jusqu'à S139, et toujours #/entretien ; S25 ; par volume depuis S114) : trois piles — à valider, à chercher, à remplir à la main — et une carte par
// volume, avec tout ce qui le concerne. La répartition et ce qu'une carte change sont dans js/piles.js.

import { titleWithTome } from '../issues.js';
import { localDay } from '../day.js';
import { ADD_CHOICES, CATEGORY_LABELS, peopleLabel, publisherLabel } from '../catalog.js';
import { allowMobileData, collateNow, compareAll, getSearch, holdItem, isMobileAllowed, onSearch, pauseSearch, pilesNow, readPages, reviseAll, searchNow } from '../background-search.js';
import { isOnShelf } from '../finds.js';
import { cleanGuardian, rooms, shownPearls, shownTraits } from '../guardian.js';
import { FIELD_LABELS, codeOf } from '../completion.js';
import { ANOMALIES, unmarkNormal } from '../diagnosis.js';
import { markWanted, unmarkWanted } from '../duplicates.js';
import { linkEditions } from '../work.js';
import { genreSuggestions } from '../genre.js';
import { PILES, isSingleGenre, leaveCard, putOffRest, settleCard, singleCard } from '../piles.js';
import { detailsOf, headOf } from '../notice.js';
import { markOf, questionOf } from '../question.js';
import { POSSESSION_LABELS } from '../schema.js';
import { canRevise } from '../reprise.js';
import { toCopyAgain } from '../pages.js';
import { bookmarkletHref, canReadClipboard } from '../pageclip.js';
import { seriesDocId } from '../series.js';
import { SOURCE_LABELS, currentKeys } from '../sources/index.js';
import { canEditLibrary, getGuardian, getItems, getLibrary, getSettings, getUpkeep, putItems, saveItem, saveUpkeep, subscribe } from '../store.js';
import { coverRatio, createColorLookup, describeItem, spineSize, spineTitle } from '../spine.js';
import { salleOf, spineCloth } from '../style.js';
import { getRelay } from '../keys.js';
import { toAskSeries } from '../sources/bedetheque-series.js';
import { workSearchLinks } from '../sources/productpage.js';
import { LATER_DAYS, postpone, resume, setAside } from '../upkeep.js';
import { agree, capitalize, countOf } from '../words.js';
import { explain, lineButton } from './answers.js';
import { askSeriesOf, canAskSeries } from './ask-series.js';
import { conflictBlock } from './conflict-block.js';
import { headNode } from './catalogue-view.js';
import { choiceBoard } from './choice-board.js';
import { queueRecordOpen } from './collection.js';
import { coverImage, plate } from './cover.js';
import { el } from './dom.js';
import { guardianFigure } from './guardian-figure.js';
import { growsHere } from './guardian-watch.js';
import { getPages, goOn, onPages, pastePage, startPages, stopPages } from './page-session.js';
import { attachSwipe } from './swipe-card.js';
import { deleteWithUndo, offerUndo } from './undo.js';
import { formatDay, plural } from './view-helpers.js';

const today = () => localDay();
const phoneScreen = window.matchMedia('(max-width: 40rem)');
const titleOf = ({ type, meta }) => titleWithTome(meta, type);
/** Un guillemet ne reste pas seul en bout de ligne. */
const unbreakable = (text) => text.replaceAll('« ', '«\u00a0').replaceAll(' »', '\u00a0»');

const PILE_TEXTS = {
  valider: { nom: 'À valider', vide: 'Aucune réponse n\'attend votre accord.' },
  chercher: { nom: 'À chercher', vide: '' },
  remplir: { nom: 'À remplir à la main', vide: 'Aucune fiche à remplir à la main.' },
};
const LIST_SHOWN = 30;
// Gardés d'un écran à l'autre : on revient de la fiche ouverte là où l'on en était.
const visit = { pile: null, current: {}, wanted: null, listOpen: false, asideOpen: false, picks: new Map() };

/**
 * À chercher (S113 ; en fond depuis S123, js/background-search.js) : la recherche avance seule tant que l'application est ouverte.
 * Cet écran dit où elle en est, l'arrête ou la relance ; les réponses attendent dans « À valider ».
 */
function searchSection({ onAnswers }) {
  const heading = el('h2', { id: 'upkeep-task', tabIndex: -1 }, 'Chercher dans les catalogues');
  const line = el('p', {}); // change à chaque volume : pas annoncé
  const status = el('p', { id: 'search-progress', className: 'note', role: 'status' }); // seulement quand tout s'arrête
  const main = el('button', { type: 'button' });
  const answers = el('button', { type: 'button', onclick: onAnswers }, 'Voir les réponses');
  const errors = el('details', {});
  const compareButton = el('button', { type: 'button', onclick: () => compareAll(!getSearch().comparing) });
  const compareLine = el('p', { className: 'note', role: 'status' });
  // S153 : le navigateur ne dit pas toujours s'il est en Wi-Fi ; le réglage n'a de sens que là où il le dit (Chrome).
  const mobileBox = el('input', { type: 'checkbox', id: 'search-mobile', checked: isMobileAllowed(), onchange: () => allowMobileData(mobileBox.checked) });
  const mobileRow = navigator.connection ? el('p', { className: 'check' }, mobileBox, el('label', { htmlFor: mobileBox.id }, 'Chercher aussi hors Wi-Fi, sur cet appareil')) : '';
  main.addEventListener('click', () => {
    const { attente } = getSearch();
    if (!attente) pauseSearch(true);
    else if (attente === 'pause') pauseSearch(false);
    else searchNow();
  });

  const WAITING = {
    pause: 'La recherche est en pause sur cet appareil.',
    horsLigne: 'La recherche demande une connexion ; elle reprendra d\'elle-même.',
    mobile: 'La recherche attend le Wi-Fi, pour épargner vos données mobiles ; cochez « Chercher aussi hors Wi-Fi » pour ne plus l\'attendre.',
    ailleurs: 'La recherche avance dans un autre onglet.',
    appareil: 'La recherche avance sur un autre de vos appareils ; ses réponses arriveront ici.',
    panne: 'Les catalogues ne répondent pas ; nouvel essai dans quelques minutes.',
  };
  const summary = ({ found, none, down, others, resumes }) => [
    resumes ? `${countOf(resumes, 'résumé ajouté', 'résumés ajoutés')}.` : '',
    found ? `${countOf(found, 'réponse à valider', 'réponses à valider')}.` : '',
    none ? `${countOf(none, 'volume')} sans rien de nouveau : pas ${agree(none, 'redemandé', 'redemandés')} avant six mois.` : '',
    down ? `${countOf(down, 'volume')} à redemander plus tard : une source était en panne.` : '',
    others ? `${countOf(others, 'autre ouvrage', 'autres ouvrages')} selon les sources : voir « À remplir à la main ».` : '',
  ].filter(Boolean).join(' ');

  function refresh() {
    const search = getSearch();
    const { running, attente, reste, faits, titre } = search;
    const active = running && !attente;
    const text = attente && reste ? `${WAITING[attente]} ${countOf(reste, 'volume')} à chercher.`
      : active && reste ? `Recherche en cours : ${faits + 1} sur ${(faits + reste).toLocaleString('fr')}${titre ? `, « ${titre} »` : ''}…`
        : reste ? 'La recherche commence dans quelques secondes.' : 'Rien à chercher pour le moment.';
    line.textContent = unbreakable(text);
    main.hidden = !reste || ['horsLigne', 'ailleurs', 'appareil'].includes(attente);
    main.textContent = !attente ? 'Mettre en pause' : attente === 'pause' ? 'Reprendre' : 'Chercher maintenant';
    main.classList.toggle('primary', Boolean(attente));
    answers.hidden = !pilesNow().valider.length;
    const done = active ? '' : summary(search);
    if (status.textContent !== done) status.textContent = done;
    errors.hidden = !search.errors.length;
    if (search.errors.length) errors.replaceChildren(el('summary', {}, `${countOf(search.errors.length, 'recherche')} sans réponse`), el('ul', { className: 'record-list' }, ...search.errors.map((error) => el('li', {}, error))));
    drawReprise(search.reprise);
    compareBox.hidden = Boolean(search.reprise) || !search.aComparer && !search.comparing && !search.comparees;
    compareButton.hidden = !search.aComparer;
    compareButton.textContent = search.comparing ? 'Arrêter la comparaison' : `Comparer ${countOf(search.aComparer, 'fiche')} aux sources`;
    compareLine.textContent = search.comparees || search.comparing ? `${countOf(search.comparees, 'fiche comparée', 'fiches comparées', { none: 'Comparaison en cours' })}${search.conflits ? `, ${search.conflits.toLocaleString('fr')} avec un désaccord` : ''}${search.comparing ? '…' : '.'}` : '';
  }

  // S152 : « Tout reprendre ».
  const redoLine = el('p', { role: 'status' });
  const redoBar = el('progress', { 'aria-label': 'Fiches reprises' });
  const redoStart = el('button', { type: 'button', onclick: () => reviseAll() });
  const redoStop = el('button', { type: 'button', className: 'link', onclick: () => reviseAll(false) }, 'Arrêter la reprise');
  function drawReprise(reprise) {
    const items = getItems();
    const over = reprise && reprise.faites >= reprise.total;
    redoBar.hidden = !reprise || over;
    if (reprise) Object.assign(redoBar, { max: Math.max(1, reprise.total), value: reprise.faites });
    // La barre suit chaque fiche ; la phrase, annoncée, ne change qu'aux étapes.
    const text = !reprise ? '' : over ? `Reprise terminée : ${countOf(reprise.total, 'fiche')}, depuis le ${formatDay(reprise.depuis)}. Un volume ajouté ensuite est repris tout seul.`
      : `Reprise commencée le ${formatDay(reprise.depuis)}. Fermer l'application ne perd rien : elle continue à la prochaine ouverture.${reprise.enVain ? ` Des fiches seront redemandées : ${reprise.absentes.length ? `sans réponse de ${reprise.absentes.map(sourceName).join(', ')}` : 'aucune source n\'a répondu'}.` : ''}`;
    if (redoLine.textContent !== text) redoLine.textContent = text;
    redoLine.hidden = !text;
    const count = items.filter(canRevise).length;
    redoStart.hidden = !count || (reprise && (!over || reprise.depuis >= today()));
    redoStart.textContent = over ? 'Reprendre à nouveau' : `Tout reprendre : ${countOf(count, 'fiche')}`;
    redoStop.hidden = !reprise || over;
    drawGrog(toCopyAgain(items));
    drawShops(getSearch().pages);
    drawSeries();
  }

  // S153 : les pages des sites. Le GRoG, d'un clic par page ; les boutiques, toutes seules, par le relais.
  const grogLine = el('p', { role: 'status' });
  const grogStart = el('button', { type: 'button', onclick: () => startPages() });
  const grogSkip = el('button', { type: 'button', onclick: () => goOn({ skip: true }) }, 'Passer cette page');
  const grogPaste = canReadClipboard() ? el('button', { type: 'button', onclick: () => pastePage() }, 'Coller la fiche copiée') : null;
  const grogStop = el('button', { type: 'button', className: 'link', onclick: () => stopPages() }, 'Terminer');
  const grogList = el('ul', { className: 'aside-list' });
  const grogMore = el('details', { className: 'why' }, el('summary', {}, 'Voir la liste'), grogList);
  const favorite = el('a', { className: 'bookmarklet', href: bookmarkletHref(), onclick: (event) => event.preventDefault() }, 'Copier la fiche');
  const grogBox = el('div', { className: 'pages-box' }, el('h3', {}, 'Compléter depuis le GRoG'),
    el('p', { className: 'note' }, 'La page s\'ouvre dans un onglet. Cliquez-y sur le favori « Copier la fiche » : la fiche se complète et la page suivante arrive. Le GRoG ne se lit pas en série ; chaque page demande votre clic.'),
    el('p', { className: 'note' }, 'Les pages lues avant le 2 janvier 2027 reviennent une fois : couverture, graphisme et maquette n\'étaient pas gardés. Vous pouvez vous arrêter et reprendre quand vous voulez.'),
    el('p', { className: 'note' }, 'Refaites d\'abord le favori, celui d\'avant ne sait que copier : faites glisser ', favorite, ' dans la barre de favoris. Sur téléphone, son code est dans Menu → Avancé.'),
    grogLine, el('div', { className: 'actions' }, ...[grogStart, grogSkip, grogPaste, grogStop].filter(Boolean)), grogMore);
  function drawGrog(old) {
    const session = getPages()?.suite ? getPages() : null;
    const current = session?.id && old.find(({ id }) => id === session.id);
    grogBox.hidden = !old.length && !session;
    const text = [session?.message, current ? `Page ouverte : ${titleOf(current)}.` : session ? 'Plus aucune page à ouvrir.' : ''].filter(Boolean).join(' ');
    if (grogLine.textContent !== text) grogLine.textContent = text;
    grogLine.hidden = !text;
    grogStart.hidden = Boolean(session) || !old.length;
    grogStart.textContent = `Compléter ${countOf(old.length, 'fiche')}`;
    grogSkip.hidden = !current;
    if (grogPaste) grogPaste.hidden = !current;
    grogStop.hidden = !session;
    grogMore.hidden = !old.length;
    if (grogMore.dataset.count === String(old.length)) return;
    grogMore.dataset.count = String(old.length);
    grogList.replaceChildren(...old.map((item) => el('li', {}, el('a', { href: '#/', onclick: () => queueRecordOpen(item.id) }, titleOf(item)))));
  }

  const shopLine = el('p', { role: 'status' });
  const shopBar = el('progress', { 'aria-label': 'Pages relues' });
  const shopStart = el('button', { type: 'button', onclick: () => readPages() });
  const shopStop = el('button', { type: 'button', className: 'link', onclick: () => readPages(false) }, 'Arrêter la lecture');
  const shopErrors = el('details', {});
  const shopBox = el('div', { className: 'pages-box' }, el('h3', {}, 'Relire les pages gardées'),
    el('p', { className: 'note' }, 'Les pages Philibert, Black Book, SensCritique et Letterboxd dont vos fiches gardent l\'adresse, une à la fois, par votre relais de lecture. Noms des illustrations ajoutés, champs vides à valider.'),
    shopLine, shopBar, el('div', { className: 'actions' }, shopStart, shopStop), shopErrors);
  function drawShops({ depuis, total, faites, nouvelles, relais, erreurs }) {
    shopBox.hidden = !total;
    const over = depuis && faites >= total;
    const text = !relais ? 'Il faut d\'abord un relais de lecture : Menu → Avancé.' : over ? `${countOf(total, 'page')} : lecture terminée.` : depuis ? 'Lecture en cours. Fermer l\'application ne perd rien : elle continue à la prochaine ouverture, sur cet appareil.' : '';
    if (shopLine.textContent !== text) shopLine.textContent = text;
    shopLine.hidden = !text;
    shopBar.hidden = !relais || !depuis || over;
    Object.assign(shopBar, { max: Math.max(1, total), value: faites });
    shopStart.hidden = !relais || (depuis && !over);
    shopStart.textContent = nouvelles ? `Relire ${countOf(nouvelles, 'page')}` : 'Tout relire';
    shopStop.hidden = !relais || !depuis || over;
    shopErrors.hidden = !erreurs.length;
    if (erreurs.length) shopErrors.replaceChildren(el('summary', {}, `${countOf(erreurs.length, 'page')} sans réponse utile`), el('ul', { className: 'record-list' }, ...erreurs.map((error) => el('li', {}, error))));
  }
  // S175 : les séries de BD et de comics, une à la fois, tant que cet écran reste ouvert.
  const BDT_GAP_MS = 10000;
  let bdtRun = null; // { faites, total, gains, erreur }
  const bdtLine = el('p', { role: 'status' });
  const bdtBar = el('progress', { 'aria-label': 'Séries demandées' });
  const bdtStart = el('button', { type: 'button', onclick: () => askSeries() });
  const bdtStop = el('button', { type: 'button', className: 'link', onclick: () => { bdtRun = null; drawSeries(); } }, 'Arrêter');
  const bdtBox = el('div', { className: 'pages-box' }, el('h3', {}, 'Compléter depuis la Bédéthèque'),
    el('p', { className: 'note' }, 'Vos séries de bande dessinée et de comics où il manque une couverture, un tome, un·e auteurice, un éditeur, un genre ou les contributions, par votre relais de lecture, une page toutes les dix secondes. Gardez cet écran ouvert ; les réponses attendent dans « À valider ».'),
    bdtLine, bdtBar, el('div', { className: 'actions' }, bdtStart, bdtStop));
  function drawSeries() {
    const left = toAskSeries(getItems(), today());
    const running = bdtRun && !bdtRun.finie;
    bdtBox.hidden = !left.length && !bdtRun;
    const text = !getRelay() ? 'Il faut d\'abord un relais de lecture : Menu → Avancé.' : !bdtRun ? ''
      : [running ? `${bdtRun.faites} sur ${countOf(bdtRun.total, 'série')}.` : bdtRun.faites < bdtRun.total ? `Lecture arrêtée après ${countOf(bdtRun.faites, 'série')}.` : `${countOf(bdtRun.faites, 'série')} : lecture terminée.`, bdtRun.gains ? `${countOf(bdtRun.gains, 'fiche')} à valider.` : '', bdtRun.erreur ? `${bdtRun.erreur}.` : ''].filter(Boolean).join(' ');
    if (bdtLine.textContent !== text) bdtLine.textContent = text;
    bdtLine.hidden = !text;
    bdtBar.hidden = !running;
    if (running) Object.assign(bdtBar, { max: Math.max(1, bdtRun.total), value: bdtRun.faites });
    bdtStart.hidden = !getRelay() || Boolean(running) || !left.length;
    bdtStart.textContent = `Demander ${countOf(left.length, 'série')}`;
    bdtStop.hidden = !running;
  }
  async function askSeries() {
    const groups = toAskSeries(getItems(), today());
    const run = bdtRun = { faites: 0, total: groups.length, gains: 0, erreur: '', finie: false };
    const library = getLibrary()?.id;
    const pause = () => new Promise((resolve) => { setTimeout(resolve, BDT_GAP_MS); });
    const still = () => bdtRun === run && bdtBox.isConnected && getLibrary()?.id === library && canEditLibrary();
    let misses = 0;
    drawSeries();
    for (const group of groups) {
      if (!still()) return;
      try {
        const answer = await askSeriesOf(group[0], { pause, still });
        if (!answer) return;
        run.gains += answer.gains;
        run.faites += 1;
        misses = 0;
      } catch (error) { // rien n'est marqué : la série se redemandera une autre fois. Un refus arrête tout de suite, on n'insiste pas ; une panne, à la deuxième de suite
        run.erreur = error.message;
        misses += 1;
        if (misses === 2 || [400, 403, 429].includes(error.status)) break;
        run.faites += 1;
      }
      drawSeries();
      await pause();
    }
    run.finie = true;
    if (bdtBox.isConnected) drawSeries();
  }

  const redoBox = el('section', { className: 'reprise', 'aria-labelledby': 'reprise-title' }, el('h3', { id: 'reprise-title' }, 'Tout reprendre'),
    el('p', { className: 'note' }, 'Redemande chaque fiche à ses catalogues, et son univers à Wikidata. Les noms de la traduction, des illustrations et de la préface s\'ajoutent aux fiches ; champs vides, univers et désaccords attendent dans « À valider ». Rien de ce que vous avez rempli n\'est remplacé.'),
    redoLine, redoBar, el('div', { className: 'actions' }, redoStart, redoStop), bdtBox, shopBox, grogBox);

  const compareBox = el('details', { className: 'why' }, el('summary', {}, 'Comparer aussi les fiches déjà remplies'),
    el('p', { className: 'note' }, 'Quand deux catalogues se contredisent (année, éditeur, titre…), la fiche garde la valeur du plus fiable et le désaccord vient dans « À valider ». Les noms que la BnF donne pour la traduction, les illustrations et la préface rejoignent la fiche et l\'Index. Rien ne presse. La comparaison avance aussi en fond.'),
    el('div', { className: 'actions' }, compareButton), compareLine);
  const node = el('section', { className: 'upkeep-card', 'aria-labelledby': 'upkeep-task' }, heading, line,
    el('p', { className: 'note' }, 'Elle avance seule tant que l\'application est ouverte, même sur un autre écran.'),
    el('div', { className: 'actions' }, main, answers), mobileRow, status, errors,
    explain(`Une seule recherche par volume, d'après son ISBN ou son EAN, pour tout ce qui lui manque (${Object.entries(FIELD_LABELS).filter(([field]) => field !== 'univers').map(([, label]) => label).join(', ')}). Un livre dont le genre manque, ou n'est que « Roman », est aussi cherché dans ses autres éditions. Rien n'est enregistré dans la fiche sans votre validation, et un champ déjà rempli n'est jamais remplacé sans vous le dire ; un disque qui n'a qu'un style peut en recevoir d'autres. Un volume cherché n'est pas redemandé avant six mois, ou sept jours si une source était en panne. La recherche s'arrête quand Ajouter est ouvert.${currentKeys().discogs ? '' : ' Sans jeton Discogs (Menu → Avancé), le genre et les styles des disques ne viennent que de MusicBrainz, souvent incomplet.'}`, false),
    redoBox, compareBox);
  refresh();
  return { node, refresh };
}

/** Devant un doublon, le gardien a une lune de trop ; seulement s'il passe, dans sa bibliothèque. Décoratif : le texte dit tout. */
function hronNode() {
  const guardian = cleanGuardian(getGuardian());
  if (!growsHere() || !guardian.rencontre || getSettings().gardien !== 'passe') return '';
  const node = el('div', { className: 'card-hron', 'aria-hidden': 'true' });
  node.append(guardianFigure({ stage: 'entier', traits: shownTraits(guardian), perles: shownPearls(guardian).length, rooms: rooms(getItems().filter(isOnShelf)), style: getSettings().style, hron: true }));
  return node;
}

/** Un groupe de doublons : ses fiches, et les réponses possibles : en trop, voulu, ou deux éditions (S169). */
function duplicateEntry({ raison, items: members }, rerender) {
  const deleteButton = (item) => {
    const button = el('button', { type: 'button', className: 'danger' }, 'Supprimer celui-ci');
    button.addEventListener('click', async () => { // annulable quelques secondes (S20)
      button.disabled = true;
      await deleteWithUndo(item);
      rerender();
    });
    return button;
  };
  return el('div', { className: 'card-duplicate' }, hronNode(),
      el('p', {}, el('strong', {}, `Doublon\u00a0? ${members.length} fiches`), `, ${raison === 'code' ? 'même ISBN ou EAN' : 'même titre, tome et édition'}`),
      el('ul', {}, ...members.map((item) => el('li', {},
        [
          POSSESSION_LABELS[item.possession].toLowerCase(),
          item.meta.editeur, item.meta.annee, item.ids?.isbn ?? item.ids?.ean,
          item.manuel?.emplacement && `rangé : ${item.manuel.emplacement}`,
          item.dates?.ajout && `ajouté le ${formatDay(localDay(item.dates.ajout))}`,
        ].filter(Boolean).join(' · '),
        ' ', deleteButton(item)))),
      el('div', { className: 'actions' }, el('button', {
        type: 'button',
        onclick: () => {
          const before = members.filter(({ manuel }) => !manuel?.doublonVu);
          putItems(before.map(markWanted));
          offerUndo(`${titleOf(members[0])} : exemplaires voulus.`, () => putItems(before));
          rerender();
        },
      }, 'Ce sont des exemplaires voulus'),
      raison === 'code' ? '' : el('button', { // même code : le même objet, pas deux éditions
        type: 'button',
        onclick: () => {
          const linked = members.slice(1).reduce((all, member) => {
            const changed = new Map(linkEditions(all, all.find(({ id }) => id === members[0].id), all.find(({ id }) => id === member.id)).map((item) => [item.id, item]));
            return all.map((item) => changed.get(item.id) ?? item);
          }, getItems());
          const before = getItems().filter((item, index) => linked[index] !== item);
          putItems(linked.filter((item, index) => getItems()[index] !== item));
          offerUndo(`${titleOf(members[0])} : éditions reliées.`, () => putItems(before));
          rerender();
        },
      }, members.length > 2 ? 'Ce sont des éditions différentes' : 'Ce sont deux éditions')));
}

// --- La carte ---

/** Propositions, confirmation : une ligne chacune. */
function lineNode({ cle, sorte, texte, sur, value, sources, field }, prefix) {
  const id = `${prefix}-${cle}`;
  const from = sorte === 'trouve' && sources.length ? `, d'après ${sources.map((name) => SOURCE_LABELS[name] ?? name).join(', ')}` : '';
  return el('div', { className: 'check' }, el('input', { type: 'checkbox', id, checked: sur, 'data-line': cle }),
    el('label', { htmlFor: id }, unbreakable(capitalize(texte)), from ? el('span', { className: 'note' }, from) : '',
      field === 'couvertureUrl' ? el('img', { src: value, alt: '', className: 'completion-cover', loading: 'lazy', referrerPolicy: 'no-referrer' }) : ''));
}

const fieldText = (item, field) => {
  const value = field === 'isbn' || field === 'ean' ? item.ids?.[field] : item.meta[field];
  return Array.isArray(value) ? value.join(', ') : String(value ?? '');
};
const FIELD_NAMES = { isbn: 'ISBN', ean: 'Code-barres (EAN)', titre: 'Titre', annee: 'Année', genre: 'Genre', serie: 'Série', tome: 'Tome', gamme: 'Gamme', couvertureUrl: 'Couverture (adresse d\'une image)' };
/** Case à remplir : vide si le champ manque, avec sa valeur s'il paraît faux. */
function fieldNode(item, field, prefix) {
  const id = `${prefix}-${field}`;
  if (field === 'type') { // S173 : seulement en collationnant un volume depuis sa fiche
    const choices = ADD_CHOICES.livre.filter(([value]) => value !== 'magazine');
    if (!choices.some(([value]) => value === item.type)) choices.unshift([item.type, CATEGORY_LABELS[item.type]]);
    return el('div', { className: 'field' }, el('label', { htmlFor: id }, 'Catégorie'),
      el('select', { id, name: field, 'data-before': item.type }, ...choices.map(([value, text]) => el('option', { value, selected: value === item.type }, text))));
  }
  const label = field === 'auteurs' ? peopleLabel(item) : field === 'editeur' ? publisherLabel(item) : FIELD_NAMES[field];
  const known = { genre: () => genreSuggestions(getItems(), item.type), serie: () => names('serie', item), gamme: () => names('gamme', item), editeur: () => names('editeur', item) }[field]?.();
  const value = fieldText(item, field);
  return el('div', { className: 'field' }, el('label', { htmlFor: id }, label),
    el('input', { id, name: field, value, defaultValue: value, autocomplete: 'off', type: field === 'couvertureUrl' ? 'url' : 'text',
      ...(['isbn', 'ean', 'annee'].includes(field) ? { inputMode: 'numeric' } : {}), ...(known?.length ? { list: `${id}-list` } : {}) }),
    known?.length ? el('datalist', { id: `${id}-list` }, ...known.map((option) => el('option', { value: option }))) : '',
    field === 'auteurs' ? el('p', { className: 'note' }, 'À séparer par des virgules.') : '');
}
/** Valeurs déjà utilisées dans la même catégorie, pour ne pas les retaper. */
const names = (field, { type }) => [...new Set(getItems().filter((item) => item.type === type).map(({ meta }) => meta[field]?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));

/** La couverture, ou la plaque titrée : l'objet est toujours là, c'est lui que l'on examine. */
let colors = { items: null, of: null }; // recalculées quand la bibliothèque change
function colorOf(item) {
  const items = getItems();
  if (colors.items !== items) colors = { items, of: createColorLookup(items) };
  return colors.of(item);
}
function objectOf(item, className = '', props = {}) {
  const node = coverImage(item, { className, ...props }) ?? plate(className, colorOf(item), spineTitle(item), item.meta.tome);
  node.style.setProperty('--ratio', coverRatio(item));
  return node;
}
const volumeHead = (item, ...text) => el('div', { className: 'upkeep-volume' },
  objectOf(item, 'upkeep-cover'), el('div', {}, el('p', {}, el('strong', {}, titleOf(item))),
    el('p', { className: 'note' }, [CATEGORY_LABELS[item.type], item.meta.auteurs?.join(', '), codeOf(item)].filter(Boolean).join(' · ')), ...text));

let cardCount = 0; // identifiants uniques d'une carte à l'autre
/** Une carte ; act : { save, later, leave, rerender }. */
function cardNode(card, act) {
  const { item, lignes, problemes, champs, doublon, versions, envie, seul } = card;
  const prefix = `card${(cardCount += 1)}`;
  const title = (text) => el('div', { className: 'upkeep-head' }, el('h2', { id: 'upkeep-task', tabIndex: -1 }, text.replaceAll(/-(?=t-|il\b)/g, '-\u2060'))); // « manque-t-il » d'un seul tenant
  const later = el('button', { type: 'button', className: 'link', onclick: () => act.later(card) }, seul ? 'Revenir à la fiche' : 'Plus tard');
  const open = el('a', { href: '#/', onclick: () => queueRecordOpen(item.id) }, 'Ouvrir la fiche');

  if (isSingleGenre(card)) { // S110 : un genre seul se tranche d'un glissement, ou par deux boutons équivalents
    const { cle, proposal } = lignes[0];
    const sheet = el('div', { className: 'swipe-card', 'data-salle': salleOf(item.type) },
      el('span', { className: 'swipe-stamp is-keep', 'aria-hidden': 'true' }, 'Gardé'),
      el('span', { className: 'swipe-stamp is-drop', 'aria-hidden': 'true' }, 'Écarté'),
      volumeHead(item, el('p', { className: 'swipe-genre' }, proposal.genre), el('p', {}, unbreakable(capitalize(proposal.raison)))));
    const decide = attachSwipe(sheet, (outcome) => act.save(card, { coches: new Set(outcome === 'garder' ? [cle] : []) }));
    return el('section', { className: 'upkeep-card', 'aria-labelledby': 'upkeep-task' }, title(questionOf(card)), sheet,
      el('p', { className: 'note' }, 'Glissez à droite pour le garder, à gauche pour l\'écarter : il ne sera plus proposé pour ce volume.'),
      el('div', { className: 'actions swipe-actions' },
        el('button', { type: 'button', onclick: () => decide('ecarter') }, 'Écarter'),
        el('button', { type: 'button', onclick: () => decide('garder') }, `Garder : ${proposal.genre}`), later));
  }

  const alert = el('p', { className: 'card-error', role: 'alert' });
  const board = lignes.some(({ sorte }) => sorte === 'desaccord') ? choiceBoard(item, { prefix }) : null; // S117
  const proposals = lignes.filter(({ sorte }) => sorte !== 'autre');
  const simple = proposals.filter(({ sorte }) => sorte !== 'desaccord');
  const confirm = lignes.filter(({ sorte }) => sorte === 'autre');
  const form = el('form', { className: 'upkeep-card', 'data-salle': salleOf(item.type), 'aria-labelledby': 'upkeep-task', noValidate: true },
    title(questionOf(card)), volumeHead(item, seul ? '' : el('p', {}, open)),
    versions ? conflictBlock(item, act.rerender) : '',
    doublon ? duplicateEntry(doublon, act.rerender) : '',
    envie ? el('div', { className: 'card-duplicate' }, el('p', {}, unbreakable(envie)), el('button', { type: 'button', className: 'danger', onclick: async ({ target }) => { // annulable quelques secondes
      target.disabled = true;
      await deleteWithUndo(item);
      act.rerender();
    } }, 'Retirer de la wishlist')) : '',
    simple.length ? el('div', { className: 'card-lines' }, ...simple.map((line) => lineNode(line, prefix))) : '',
    board?.node ?? '',
    ...problemes.map(({ anomalie, texte }) => el('p', { className: 'card-problem' }, anomalie === 'incomplet' ? '' : el('strong', {}, `${ANOMALIES[anomalie].titre}. `), unbreakable(texte))),
    confirm.length ? el('div', { className: 'card-lines' }, ...confirm.map((line) => lineNode(line, prefix))) : '',
    champs.length ? el('div', { className: 'card-fields' }, ...champs.map((field) => fieldNode(item, field, prefix))) : '',
    alert,
    el('div', { className: 'actions' },
      proposals.length || confirm.length || champs.length ? el('button', { className: 'primary' }, ...(seul ? ['Enregistrer'] : ['Enregistrer', el('span', { className: 'label-more' }, ' et suivant')])) : '',
      (doublon || versions) && !proposals.length && !champs.length || (seul && !lignes.length && !problemes.length && !envie) ? '' : el('button', { type: 'button', onclick: () => act.leave(card) }, envie ? 'La garder' : 'Laisser tel quel'), later));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    alert.textContent = '';
    const coches = new Set([...form.querySelectorAll('[data-line]:checked')].map((box) => box.dataset.line));
    const saisies = Object.fromEntries([...form.querySelectorAll('.card-fields input')].filter((input) => input.value.trim() !== input.defaultValue.trim()).map((input) => [input.name, input.value]));
    const category = form.querySelector('.card-fields select');
    if (category && category.value !== category.dataset.before) saisies.type = category.value;
    try {
      act.save(card, { coches, choix: board?.read() ?? {}, saisies });
    } catch (error) {
      alert.textContent = error.message;
    }
  });
  return form;
}

// --- La pile en liste ---

const safeLines = ({ lignes }) => lignes.filter(({ sur }) => sur);
const summaryOf = ({ lignes, problemes, doublon, versions, envie }) => [
  envie ?? '',
  ...lignes.filter(({ sorte }) => sorte !== 'autre').map(({ sorte, texte, conflict }) => (sorte === 'desaccord' ? `désaccord sur ${{ titre: 'le titre', auteurs: 'l\'auteurice', editeur: 'l\'éditeur', annee: 'l\'année', pages: 'les pages', tome: 'le tome', langue: 'la langue' }[conflict.field]}` : texte)),
  ...problemes.map(({ texte }) => texte.replace(/\.$/, '')), doublon ? 'doublon possible' : '', versions ? 'modifié sur deux appareils' : '',
].filter(Boolean).join(' ; ');

/** Toute la pile : aller à un volume, ou en traiter plusieurs d'un coup. Seules les lignes sûres s'enregistrent ainsi ; rien n'est refusé. */
function listNode(pile, cards, editable, act) {
  const shown = cards.slice(0, LIST_SHOWN);
  const usable = (card) => (pile === 'valider' ? safeLines(card).length > 0 : true);
  const picked = (card) => usable(card) && (visit.picks.get(card.item.id) ?? pile === 'valider');
  const button = el('button', { type: 'button', onclick: () => act.bulk(pile, shown.filter(picked)) });
  const count = () => {
    const n = shown.filter(picked).length;
    button.disabled = !n;
    button.textContent = pile === 'valider' ? `Enregistrer ${countOf(n, 'volume coché', 'volumes cochés', { none: 'les volumes cochés' })}` : `Laisser ${countOf(n, 'volume coché tel quel', 'volumes cochés tels quels', { none: 'les volumes cochés tels quels' })}`;
  };
  const boxes = [];
  const list = el('ul', { className: 'pile-list' }, ...shown.map((card) => {
    const { item } = card;
    const id = `pile-${item.id}`;
    const box = editable && usable(card) ? el('input', { type: 'checkbox', id, checked: picked(card), onchange: () => { visit.picks.set(item.id, box.checked); count(); } }) : '';
    if (box) boxes.push([card, box]);
    return el('li', {}, box, el(box ? 'label' : 'div', box ? { htmlFor: id } : {}, el('strong', {}, titleOf(item)), el('span', { className: 'note' }, unbreakable(summaryOf(card)))),
      editable ? lineButton('Voir', titleOf(item), () => act.show(pile, item.id)) : '');
  }));
  count();
  const all = el('button', { type: 'button', className: 'link', onclick: () => {
    const on = !boxes.every(([, box]) => box.checked);
    for (const [card, box] of boxes) { box.checked = on; visit.picks.set(card.item.id, on); }
    count();
  } }, 'Tout cocher ou décocher');
  return el('div', {}, list,
    cards.length > shown.length ? el('p', { className: 'note' }, `… et ${plural(cards.length - shown.length, 'autre volume')}, après ceux-ci.`) : '',
    editable && boxes.length ? el('div', { className: 'actions' }, button, all) : '',
    editable && pile === 'valider' ? el('p', { className: 'note' }, 'En liste, seul ce qui est sûr s\'enregistre : désaccords et doublons se tranchent sur leur carte.') : '');
}

const QUEUE_SHOWN = 24;
const CART_SHOWN = 14; // deux tablettes de chariot
const PROOFS_SHOWN = 10; // une page d'épreuves
const styleNow = () => document.documentElement.dataset.style;
const sourceName = (name) => SOURCE_LABELS[name] ?? name;
const queueShown = () => ({ rayonnage: CART_SHOWN, classique: PROOFS_SHOWN }[styleNow()] ?? QUEUE_SHOWN);

/** Ce qui se montre d'une longue pile : une fenêtre qui commence un peu avant la question en cours. */
function windowOf(rows, currentId, size) {
  const at = Math.max(0, rows.findIndex(({ item }) => item.id === currentId));
  return rows.slice(Math.max(0, Math.min(at - 1, rows.length - size)), Math.max(0, Math.min(at - 1, rows.length - size)) + size);
}
const rowButton = (row, currentId, onPick, className, ...children) => el('button', {
  type: 'button', className, 'aria-label': `${describeItem(row.item)} : ${markOf(row, sourceName).signet}`, title: titleOf(row.item), ...(row.item.id === currentId ? { 'aria-current': 'true' } : {}), onclick: () => onPick(row.item, row.pile),
}, ...children);

/** Rayonnage (S137) : le chariot de retour. Chaque volume attend, un signet dit ce qui lui manque ; celui de la question est tiré du rang. */
function cartNode(rows, others, currentId, onPick) {
  const total = rows.length + others.length;
  return el('section', { className: 'upkeep-queue cart', 'aria-labelledby': 'upkeep-queue-title' },
    el('h2', { id: 'upkeep-queue-title' }, 'Sur le chariot'),
    el('p', { className: 'note' }, `${countOf(total, 'volume')} avant de retourner au rayon. Chaque étiquette dit ce qui manque.`),
    el('ul', {}, ...[...windowOf(rows, currentId, CART_SHOWN), ...others].slice(0, CART_SHOWN).map((row) => {
      const { width, height } = spineSize(row.item);
      const spine = el('span', { className: 'cart-spine' }, el('span', {}, spineTitle(row.item)));
      const { cloth, clair } = spineCloth(row.item, colorOf(row.item));
      spine.style.setProperty('--leather', cloth);
      if (clair) spine.style.setProperty('--spine-ink', 'var(--cloth-ink)');
      Object.assign(spine.style, { width: `calc(${Math.max(28, Math.round(width * 1.2))}px * var(--cart-width, 1))`, height: `calc(${Math.round(height * 1.1)}px * var(--cart-height, 1))` }); // S147 : plus petit sur téléphone
      return el('li', {}, rowButton(row, currentId, onPick, 'cart-volume', el('span', { className: 'cart-tag' }, markOf(row, sourceName).signet), spine));
    })));
}

/** Classique (S137) : les errata. La notice, une valeur douteuse barrée ou un manque marqué, et la correction en marge. */
function proofsNode(rows, others, currentId, onPick) {
  const proof = (row) => {
    const { item } = row;
    const { marge, detail, field, faux } = markOf(row, sourceName);
    const tete = headOf(item);
    const doubted = faux && field ? fieldText(item, field) : '';
    const strike = (text) => (doubted && text === doubted ? el('s', {}, text) : text);
    const caret = !doubted && field ? el('span', { className: 'proof-caret' }) : '';
    return el('li', {}, rowButton(row, currentId, onPick, 'proof',
      el('span', { className: 'proof-text' }, ...(tete ? [...headNode(tete), ', '] : []), el('cite', {}, strike(spineTitle(item))),
        ...detailsOf(item).flatMap((detail) => [', ', strike(detail)]), caret ? ' ' : '', caret, '.'),
      el('span', { className: 'proof-mark' }, el('strong', {}, marge), el('small', {}, detail))));
  };
  return el('section', { className: 'upkeep-queue proofs', 'aria-labelledby': 'upkeep-queue-title' },
    el('h2', { id: 'upkeep-queue-title' }, 'Errata'),
    el('p', { className: 'note' }, `${countOf(rows.length + others.length, 'notice')}, une marque en marge par doute`),
    el('ul', {}, ...[...windowOf(rows, currentId, PROOFS_SHOWN), ...others].slice(0, PROOFS_SHOWN).map(proof)));
}

/** Le reste de la pile (S133) : les volumes eux-mêmes, dans l'ordre où ils viendront. Toucher l'un d'eux le fait passer devant. */
function queueNode(rows, others, currentId, onPick) {
  if (rows.length + others.length && styleNow() === 'rayonnage') return cartNode(rows, others, currentId, onPick);
  if (rows.length + others.length && styleNow() === 'classique') return proofsNode(rows, others, currentId, onPick);
  const at = rows.findIndex(({ item }) => item.id === currentId);
  const rest = at < 0 ? rows : [...rows.slice(at + 1), ...rows.slice(0, at)];
  if (!rest.length) return '';
  return el('section', { className: 'upkeep-queue', 'aria-labelledby': 'upkeep-queue-title' },
    el('h2', { id: 'upkeep-queue-title' }, at < 0 ? countOf(rest.length, 'volume') : `Encore ${rest.length.toLocaleString('fr')}`),
    el('ul', {}, ...rest.slice(0, QUEUE_SHOWN).map(({ item }) => el('li', {}, el('button', { type: 'button', 'aria-label': describeItem(item), title: titleOf(item), onclick: () => onPick(item) }, objectOf(item, 'queue-cover', { loading: 'lazy' }))))));
}

const ASIDE_SHOWN = 100;

/** « Mis de côté » (S113) : tout ce qu'on a remis ou laissé, et de quoi y revenir. */
function asideSection(items) {
  const entries = setAside(getUpkeep(), items, today());
  if (!entries.length) return '';
  const say = ({ sorte, cle, texte, jour }) => ({
    plusTard: `revient le ${formatDay(jour)}`, normal: `${ANOMALIES[cle]?.titre ?? 'vérifié'}, laissé tel quel`, refus: `${texte}, écarté`,
  }[sorte] ?? `${texte}${sorte === 'laisse' ? ', laissé tel quel' : ''}`);
  const back = (entry) => {
    if (entry.sorte === 'normal') saveItem(unmarkNormal(entry.item, entry.cle));
    else if (entry.sorte === 'voulu') saveItem(unmarkWanted(entry.item));
    else saveUpkeep(resume(getUpkeep(), entry));
    (document.querySelector('#upkeep-aside > summary') ?? document.getElementById('pile-tab-valider')).focus();
  };
  const nameOf = ({ item, cle }) => (item ? titleOf(item) : seriesNameOf(items, cle));
  return el('details', { id: 'upkeep-aside', className: 'upkeep-all', open: visit.asideOpen, ontoggle: ({ target }) => { visit.asideOpen = target.open; } },
    el('summary', {}, `Mis de côté (${entries.length.toLocaleString('fr')})`),
    el('ul', { className: 'aside-list' }, ...entries.slice(0, ASIDE_SHOWN).map((entry) => el('li', {},
      el('div', {}, el('strong', {}, nameOf(entry)), el('span', { className: 'note' }, unbreakable(say(entry)))),
      lineButton('Reprendre', nameOf(entry), () => back(entry))))),
    entries.length > ASIDE_SHOWN ? el('p', { className: 'note' }, `… et ${plural(entries.length - ASIDE_SHOWN, 'autre')}.`) : '');
}
const seriesNameOf = (items, key) => items.find((item) => `serie:${seriesDocId(item)}` === key)?.meta.serie ?? 'Une série';

/**
 * Un seul volume, depuis sa fiche (S173, « #/entretien?volume=… ») : les catalogues sont interrogés tout de suite, puis la même carte que
 * dans les piles, avec toujours de quoi corriger ce qui le range. On revient à la fiche.
 */
function renderSingle(root, id) {
  const place = el('div', { className: 'upkeep-place' });
  const status = el('p', { className: 'note', role: 'status' });
  const find = () => getItems().find((item) => item.id === id);
  let gone = false;
  let card = null; // une fois montrée, elle ne se redessine plus d'elle-même : une saisie peut être en cours
  const back = () => { queueRecordOpen(id); location.hash = '#/'; };
  const write = (changed, upkeep, message) => {
    const memory = getUpkeep() ?? null;
    const before = changed.map((item) => getItems().find((entry) => entry.id === item.id));
    if (changed.length) putItems(changed);
    if (upkeep !== memory) saveUpkeep(upkeep ?? {});
    if (changed.length || upkeep !== memory) offerUndo(message, () => { if (before.length) putItems(before); if (upkeep !== memory) saveUpkeep(memory ?? {}); });
    back();
  };
  const act = {
    rerender: () => (find() ? show() : back()),
    save(shown, answers) {
      // Ce que montre la carte s'applique à la fiche telle qu'elle est maintenant.
      const { item, upkeep } = settleCard({ ...shown, item: find() ?? shown.item }, answers, getUpkeep() ?? null, today());
      write(item === find() ? [] : [item], upkeep, `${titleOf(item)} : enregistré.`);
    },
    leave(shown) {
      const { changed, upkeep } = leaveCard({ ...shown, item: find() ?? shown.item }, getUpkeep() ?? null, today());
      write(changed, upkeep, `${titleOf(shown.item)} : laissé tel quel.`);
    },
    later: back,
  };
  function show() {
    card = singleCard(getItems(), getUpkeep() ?? null, today(), id);
    if (!card) { place.replaceChildren(el('p', {}, 'Ce volume n\'est plus dans cette bibliothèque. ', el('a', { href: '#/' }, 'Voir la Collection'))); return; }
    holdItem(id);
    place.replaceChildren(cardNode(card, act));
    place.querySelector('#upkeep-task').focus({ preventScroll: true });
  }
  async function start() {
    const item = find();
    if (!item || !canEditLibrary()) return show();
    const drawn = canAskSeries(item);
    if (!canRevise(item) && !drawn) { status.textContent = 'Sans ISBN ni code-barres, les catalogues ne peuvent pas être interrogés.'; return show(); }
    if (!navigator.onLine) { status.textContent = 'Hors ligne : les catalogues n\'ont pas été interrogés.'; return show(); }
    const skip = el('button', { type: 'button', onclick: () => { status.textContent = 'Les réponses, si elles viennent, attendront à la Collation.'; show(); } }, 'Corriger sans attendre');
    const step = el('p', { role: 'status' }, 'Les catalogues sont interrogés…');
    place.replaceChildren(el('div', { className: 'upkeep-card' }, volumeHead(item), step, el('div', { className: 'actions' }, skip)));
    const over = () => gone || card;
    const said = [];
    if (canRevise(item)) {
      try {
        const pannes = await collateNow(id);
        said.push(pannes.length ? `Sans réponse de ${pannes.map(sourceName).join(', ')}.` : codeOf(item) ? 'Les catalogues ont répondu.' : 'Sans ISBN ni code-barres, seul son univers a pu être cherché.');
      } catch (error) {
        said.push(`Les catalogues n'ont pas pu être interrogés : ${error.message}.`);
      }
      if (over()) return undefined;
    }
    if (drawn) { // S176 : sa série entière, une page toutes les deux secondes ; un refus n'est pas insisté
      step.textContent = 'La Bédéthèque est interrogée…';
      try {
        const answer = await askSeriesOf(find() ?? item, { pause: () => new Promise((resolve) => { setTimeout(resolve, 2000); }), still: () => !gone });
        const others = answer ? answer.reconnus - 1 : 0;
        const [search] = workSearchLinks([item.meta.serie, item.meta.titre].filter(Boolean).join(' '), item.type);
        said.push(answer?.reconnus ? `La Bédéthèque a reconnu ${others > 0 ? `${answer.reconnus} volumes de la série` : 'le volume'}${answer.parus ? ` et donné ${countOf(answer.parus.tomes.length, 'tome paru', 'tomes parus')}` : ''}.`
          : el('span', {}, 'La Bédéthèque ne l\'a pas sous ce nom : ', el('a', { href: search.url, target: '_blank', rel: 'noopener noreferrer' }, 'cherchez sa page'), ', puis collez son adresse dans « Modifier ».'));
      } catch (error) {
        said.push(`${error.message}.`);
      }
      if (over()) return undefined;
    }
    status.replaceChildren(...said.flatMap((part) => [part, ' ']));
    return show();
  }
  root.replaceChildren(el('h1', {}, 'Collation'), status, place, el('p', { className: 'note' }, el('a', { href: '#/entretien' }, 'Toute la Collation')));
  start();
  return () => { gone = true; holdItem(null); };
}

export function renderMaintenance(root) {
  const single = new URLSearchParams(location.hash.split('?')[1] ?? '').get('volume');
  if (single && canEditLibrary()) return renderSingle(root, single);
  const editable = canEditLibrary();
  let quiet = false; // plusieurs écritures pour un seul geste : un seul dessin
  let shownCard = null; // carte affichée : gardée telle quelle tant qu'elle ne change pas, une saisie peut être en cours
  const tabs = el('div', { className: 'piles', role: 'group', 'aria-label': 'Piles' });
  const place = el('div', { className: 'upkeep-place' });
  const list = el('details', { className: 'upkeep-all', open: visit.listOpen, ontoggle: () => { if (visit.listOpen !== list.open) { visit.listOpen = list.open; render(); } } });
  const queue = el('div', { className: 'upkeep-side' });
  const aside = el('div');
  const search = editable ? searchSection({ onAnswers: () => { visit.pile = 'valider'; visit.current.valider = null; render(); focusCard(); } }) : null;

  const focusCard = () => {
    const heading = root.querySelector('#upkeep-task, .upkeep-done');
    heading?.focus({ preventScroll: true });
    root.querySelector('.piles')?.scrollIntoView({ block: 'nearest' });
  };
  /** Écrit volumes et mémoire en un geste, annulable en un geste, puis passe à la carte suivante. */
  function commit({ changed, upkeep, message, pile, back, following }) {
    const memory = getUpkeep() ?? null;
    const before = changed.map(({ id }) => getItems().find((item) => item.id === id));
    const write = (items, mind) => {
      quiet = true;
      try {
        if (items.length) putItems(items);
        if (mind !== getUpkeep()) saveUpkeep(mind ?? {});
      } finally { quiet = false; }
    };
    write(changed, upkeep);
    visit.wanted = null;
    visit.pile = pile;
    visit.current[pile] = following;
    offerUndo(message, () => {
      write(before, memory);
      visit.pile = pile;
      visit.current[pile] = back;
      visit.wanted = back; // la fiche rétablie revient du magasin un instant plus tard : on l'attend (S133)
      if (root.isConnected && root.dataset.screen === 'entretien') render();
    });
    render();
    focusCard();
  }
  const after = (pile, id) => {
    const cards = pilesNow()[pile];
    const index = cards.findIndex(({ item }) => item.id === id);
    return cards[index + 1]?.item.id ?? cards.find(({ item }) => item.id !== id)?.item.id ?? null;
  };
  const replaced = (changed) => { const byId = new Map(changed.map((item) => [item.id, item])); return getItems().map((item) => byId.get(item.id) ?? item); };

  const act = {
    rerender: () => { render(); focusCard(); },
    show(pile, id) { visit.wanted = null; visit.pile = pile; visit.current[pile] = id; render(); focusCard(); },
    save(card, answers) {
      const pile = visit.pile;
      const { item, upkeep } = settleCard(card, answers, getUpkeep() ?? null, today());
      const changed = item === card.item ? [] : [item];
      const rest = putOffRest(replaced(changed), item.id, upkeep, today());
      const only = isSingleGenre(card) ? `${card.lignes[0].proposal.genre} ${answers.coches.size ? 'gardé' : 'écarté'}` : 'enregistré';
      commit({ changed, upkeep: rest.upkeep, pile, back: item.id, following: after(pile, item.id), message: `${titleOf(item)} : ${only}.${rest.reste ? ` Ce qui reste reviendra dans ${LATER_DAYS} jours.` : ''}` });
    },
    leave(card) {
      const pile = visit.pile;
      commit({ ...leaveCard(card, getUpkeep() ?? null, today()), pile, back: card.item.id, following: after(pile, card.item.id), message: `${titleOf(card.item)} : laissé tel quel.` });
    },
    later(card) {
      const pile = visit.pile;
      const ids = (card.doublon?.items ?? [card.item]).map(({ id }) => id);
      commit({ changed: [], upkeep: postpone(getUpkeep() ?? null, ids, today()), pile, back: card.item.id, following: after(pile, card.item.id), message: `${titleOf(card.item)} : de retour dans ${LATER_DAYS} jours.` });
    },
    bulk(pile, cards) {
      let upkeep = getUpkeep() ?? null;
      const changed = new Map();
      for (const card of cards) {
        if (pile === 'valider') {
          const { item } = settleCard(card, { coches: new Set(safeLines(card).map(({ cle }) => cle)), partiel: true }, upkeep, today());
          changed.set(item.id, item);
        } else {
          const left = leaveCard(card, upkeep, today());
          upkeep = left.upkeep;
          for (const item of left.changed) changed.set(item.id, item);
        }
        visit.picks.delete(card.item.id);
      }
      commit({ changed: [...changed.values()], upkeep, pile, back: cards[0].item.id, following: null, message: pile === 'valider' ? `${countOf(cards.length, 'volume enregistré', 'volumes enregistrés')}.` : `${countOf(cards.length, 'volume laissé tel quel', 'volumes laissés tels quels')}.` });
    },
  };

  function render() {
    if (quiet) return;
    // S147 : au Rayonnage, sur téléphone, le chariot passe devant : on y prend le volume, puis on répond.
    const cartFirst = phoneScreen.matches && styleNow() === 'rayonnage';
    if (cartFirst !== (queue.nextSibling === place)) place[cartFirst ? 'before' : 'after'](queue);
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const piles = pilesNow();
    if (!visit.pile) visit.pile = PILES.find((name) => piles[name].length) ?? 'valider';
    const pile = visit.pile;
    const cards = piles[pile];
    tabs.replaceChildren(...PILES.map((name) => el('button', { type: 'button', id: `pile-tab-${name}`, className: 'pile-tab', 'aria-pressed': String(name === pile), onclick: () => { visit.wanted = null; visit.pile = name; visit.current[name] = null; render(); } },
      el('span', { className: 'pile-count' }, piles[name].length.toLocaleString('fr')), el('span', {}, PILE_TEXTS[name].nom))));

    search?.refresh();
    const others = PILES.filter((name) => name !== pile && piles[name].length);
    if (pile === 'chercher' && editable) {
      shownCard = null;
      if (place.firstChild !== search.node) place.replaceChildren(search.node);
    } else if (!cards.length || !editable) {
      shownCard = null;
      place.replaceChildren(editable ? el('div', { className: 'upkeep-card' }, el('p', { className: 'upkeep-done', tabIndex: -1 }, PILES.some((name) => piles[name].length) ? PILE_TEXTS[pile].vide : 'Rien à faire : vos fiches sont en ordre.'),
        others.length ? el('div', { className: 'actions' }, ...others.map((name) => el('button', { type: 'button', onclick: () => { visit.pile = name; render(); focusCard(); } }, `${PILE_TEXTS[name].nom} (${piles[name].length.toLocaleString('fr')})`))) : '')
        : el('p', { className: 'note' }, 'Bibliothèque en consultation : ses membres qui peuvent la modifier s\'en occupent.'));
    } else {
      const card = cards.find(({ item }) => item.id === (visit.wanted ?? visit.current[pile])) ?? cards.find(({ item }) => item.id === visit.current[pile]) ?? cards[0];
      if (card.item.id === visit.wanted) visit.wanted = null;
      visit.current[pile] = card.item.id;
      const key = JSON.stringify([pile, card.item.id, card.lignes.map(({ cle, texte }) => [cle, texte]), card.champs, card.problemes, card.doublon?.items.map(({ id }) => id), card.item.conflits]);
      if (shownCard?.key !== key || shownCard.item !== card.item) {
        shownCard = { key, item: card.item };
        place.replaceChildren(cardNode(card, act));
      }
    }
    holdItem(shownCard?.item.id ?? null);
    const rowsOf = (name) => (name === 'chercher' ? piles[name].map((item) => ({ item, lignes: [], problemes: [], doublon: null })) : piles[name]);
    const rows = rowsOf(pile);
    // S137 : le chariot et les épreuves portent aussi les autres piles, après celle qu'on traite.
    const here = new Set(rows.map(({ item }) => item.id));
    const beside = styleNow() === 'cabinet' ? [] : PILES.filter((name) => name !== pile).flatMap((name) => rowsOf(name).map((row) => ({ ...row, pile: name }))).filter(({ item }) => !here.has(item.id) && here.add(item.id));
    const key = JSON.stringify([styleNow(), pile, shownCard?.item.id, windowOf(rows, shownCard?.item.id, queueShown() + 1).map((row) => [row.item.id, row.item.dates?.maj, styleNow() === 'cabinet' ? '' : markOf(row, sourceName).marge]), rows.length, beside.length, beside.slice(0, queueShown()).map(({ item }) => [item.id, item.dates?.maj])]);
    if (queue.dataset.key !== key) {
      queue.dataset.key = key;
      queue.replaceChildren(editable ? queueNode(rows, beside, shownCard?.item.id, (item, from = pile) => { if (from === 'chercher') { queueRecordOpen(item.id); location.hash = '#/'; } else act.show(from, item.id); }) : '');
    }
    list.hidden = !rows.length;
    list.replaceChildren(el('summary', {}, `Toute la pile (${rows.length.toLocaleString('fr')})`), visit.listOpen ? listNode(pile, rows, editable && pile !== 'chercher', act) : '');
    aside.replaceChildren(editable ? asideSection(getItems()) : '');
    // Un redessin (réponse d'une recherche, autre appareil) ne fait pas perdre sa place au clavier.
    if (focused && !focused.isConnected && focused.id) document.getElementById(focused.id)?.focus({ preventScroll: true });
  }

  root.replaceChildren(el('h1', {}, 'Collation'), tabs, place, queue, list, aside,
    el('p', { className: 'note' }, 'Ailleurs : ', el('a', { href: '#/serie' }, 'tomes manquants'), ', ', el('a', { href: '#/gamme' }, 'gammes'), ', ', el('a', { href: '#/inventaire' }, 'cotes et volumes à estimer'), '.'));
  render();
  phoneScreen.addEventListener('change', render);
  const stopSearch = search ? onSearch(search.refresh) : () => {};
  const stopPagesWatch = search ? onPages(search.refresh) : () => {};
  const stopStore = subscribe(() => {
    // Pas de redessin pendant une confirmation de suppression.
    if (!root.querySelector('[data-confirm]')) render();
  });
  return () => { stopSearch(); stopPagesWatch(); stopStore(); phoneScreen.removeEventListener('change', render); holdItem(null); };
}
