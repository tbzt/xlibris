// Fiche d'un item, en notice (S47) : cartouche ; mon exemplaire (statut, note, actions) ; la série ou la gamme ;
// l'estimation ; les sources ; la notice complète, repliée.

import { isMagazine, issueText, periodText, titleWithTome, tomeText } from '../issues.js';
import { arrivalText } from '../arrival.js';
import { localDay } from '../day.js';
import { editionLabel, endWord, factsText, seriesLabel, tomeLabel, printed } from '../media.js';
import { ageText, durationText, playersText } from '../games.js';
import { learnRatio, trueRatio } from '../cover-ratio.js';
import { SALLES, salleOf, viewOf } from '../style.js';
import { canLend, currentLoan, giveBack, lend, withDeducedUniverse, withReview } from '../item-edit.js';
import { ACTIVITY_LABELS, activityOfType, categoryOf, categoryPath, formOf, peopleLabel, publisherLabel, statusChoicesFor, statusLabelsFor } from '../catalog.js';
import { POSSESSION_LABELS, REVIEW_MAX, RPG_STATE_LABELS, SUPPORT_LABELS } from '../schema.js';
import { SOURCE_LABELS, currentKeys, lookupReport } from '../sources/index.js';
import { deducedStyles, disagreements, otherCovers, settleField, solidGenre, trustSummary } from '../evidence.js';
import { settleAll } from '../choices.js';
import { markNormal } from '../diagnosis.js';
import { compareToSources, noticesOf, replaceNotice } from '../recheck.js';
import { getRelay } from '../keys.js';
import { gainText, isGrogPage, readInto, shopPageOf, speaksOf } from '../pages.js';
import { fromUrl, siteLabelOf } from '../sources/productpage.js';
import { refusedFor } from '../upkeep.js';
import { openPageFor } from './page-session.js';
import { FIELD_LABELS, applyCompletion, completionFor, describeFields } from '../completion.js';
import { correctionList, coverChoices, disagreementList, noticeList, trustSentence } from './trust-view.js';
import { quoteTrend, refreshQuote } from '../market.js';
import { findForItem, handles as wikidataHandles } from '../sources/wikidata.js';
import { addComparable, removeComparable, searchLinks, valueReason } from '../estimation.js';
import {
  dateReading, isMusic, listenedRecently, listeningDays, markBought, markListened, removeListening, removePastReading, repeatReading, setReadingStatus, timesRead, toggleFavorite, toggleRpgState,
} from '../reading.js';
import { familyMembers, loanDuration, memberNamed, reservationState, sharesLibrary } from '../family.js';
import {
  getReadings,
  addItems, askToBorrow, cancelGift, cancelRequest, canEditLibrary, clearGranted, getMyRequest, getSharing, memberProfile, ownsLibrary, requestsOpen, setRequestState, deletePhoto, getItem, getItems, getUpkeep, getLibraries, getLibrary, getReservation, getSettings, getPhoto, getLibraryReader, getUser, putItems, reserveGift, restoreItem, saveItem, saveReading,
} from '../store.js';
import { formatNumbers, seriesDocId, tomeNumber, wishlistTome } from '../series.js';
import { seriesHref } from './series-album.js';
import { THOUGHT_MAX, canTrack, forgetPlace, inPercent, noteProgress, progressOf, removeThought, ribbonOf, ribbonText, spotText, thoughtsOf } from '../progress.js';
import { editionsTitle, natureOf, noticeTitles, orderFor, sortRows } from '../nature.js';
import { editionText, linkEditions, linkedByYou, otherEditions, proposedEditions, refusalKey, unlinkEdition } from '../work.js';
import { leave } from './answers.js';
import { MEMORY_MAX, PLAY_LABELS, WITH_MAX, addPlay, knownCompany, playsOf, removePlay, tableSummary } from '../play.js';
import { stampCard } from './stamp-card.js';
import { handsCard } from './hands-card.js';
import { friendVolume } from '../circle.js';
import { WORD_MAX, canBeAsked, requestText } from '../requests.js';
import { exlibris } from './plate.js';
import { companions, headingOf, nearest, sameName } from '../companions.js';
import { searchItems } from '../search.js';
import { coverRatio, describeItem, spineTitle, tileScale } from '../spine.js';
import { choiceBoard } from './choice-board.js';
import { coverImage, plate } from './cover.js';
import { dailyPick, driftFrom } from '../drift.js';
import { beyondCard } from './beyond-card.js';
import { el, icon } from './dom.js';
import { renderEditForm } from './record-edit.js';
import { correctable } from '../notice-fields.js';
import { noticeRow } from './quick-edit.js';
import { offerUndo, offerUndoAdd } from './undo.js';
import { volumeHref } from '../volume-link.js';
import { summaryChoice } from './summary-choice.js';
import { chooseSummary } from '../blurb.js';
import { WISH_LABELS, siteOf, withWish } from '../wish.js';
import { DUE_SOON_DAYS, borrow, daysBetween, dueText, extendBorrow, giveBackBorrowed, isAtHome } from '../borrow.js';
import { alignCampaign, campaignMembers, deliveryText, isAwaited, isLate, knownCampaigns, placeOrder, receiveOrder } from '../orders.js';
import { orderFields } from './order-form.js';
import { lotEditor } from './lot-form.js';
import { sharePrice, splitLot } from '../lots.js';
import { attachPdf } from '../merge.js';
import { cloudService } from '../pdf.js';
import { campaignTarget, isCampaignPage, readCampaign } from '../sources/campaign.js';
import { capitalize, countOf, firstNames, longestWord, ofName, splitLong } from '../words.js';
import { around } from '../around.js';
import { rangeHref, rangeSentence } from './range.js';
import { nameHref, tiesOf } from '../names.js';
import { ROLES, contributionsOf, othersOf } from '../roles.js';
import { conflictBlock } from './conflict-block.js';
import { textsOfRecord } from './page-texts.js';
import { formatDay } from './view-helpers.js';
import { ownNotes, resumeOf, resumeSource } from '../summary.js';

const wideScreen = window.matchMedia('(min-width: 64rem)');
const phoneScreen = window.matchMedia('(max-width: 40rem)');
const joinLabels = (values, labels) => (values ?? []).map((value) => labels[value]).join(', ');
const today = () => localDay();
/**
 * Repères (S24, revue UX U5), seulement dans une bibliothèque partagée : « personnel » (statut, note, avis : à vous)
 * ou « commun » (la fiche elle-même, visible et modifiable par les membres).
 */
const sharedLibrary = () => sharesLibrary(getLibrary(), getUser()?.uid);
function scopeTag(kind) {
  if (!sharedLibrary() || (kind === 'personnel' && getLibraryReader().id)) return ''; // S61 : « Lecture de Léo » le dit déjà
  const help = kind === 'commun'
    ? `Fiche commune : les membres de « ${getLibrary()?.nom ?? ''} » la voient et peuvent la modifier.`
    : (getSettings().partageLectures
      ? 'À vous : vos lectures terminées sont visibles des membres (Menu → Famille) ; note et avis restent à vous.'
      : 'À vous uniquement : les autres membres ne le voient pas.');
  return el('span', { className: `scope-tag ${kind}`, title: help }, kind);
}

const sourceLabel = (name) => (name === 'manuel' ? 'Saisie manuelle' : SOURCE_LABELS[name] ?? name);

function cover(item, color) {
  const node = coverImage(item, { className: 'cover record-cover' }) ?? plate('cover record-cover', color, item.meta.titre, item.meta.tome);
  const styled = document.documentElement.dataset.style !== 'classique'; // S68 : proportions vraies, hors du Classique
  node.style.setProperty('--ratio', styled ? trueRatio(item) : coverRatio(item));
  if (styled && node.tagName === 'IMG') {
    node.addEventListener('measured', () => node.style.setProperty('--ratio', trueRatio(item)));
    node.addEventListener('load', () => {
      learnRatio(item, node);
      node.style.setProperty('--ratio', trueRatio(item));
    });
  }
  return node;
}

/** Strate de la fiche : intitulé à gauche, précision à droite, contenu dessous. */
const strate = (className, title, side, ...children) => el('section', { className: `record-part ${className}` },
  el('div', { className: 'record-head' }, el('h3', { className: 'record-label' }, ...[title].flat()), side ? el('span', { className: 'note' }, ...[side].flat()) : ''),
  ...children);

/** Souscription (S139) : la page est celle d'une campagne, ou, sans adresse, une campagne est nommée. Tout autre achat est une commande. */
const isSubscription = (commande) => Boolean(commande?.lien ? isCampaignPage(commande.lien) : commande?.campagne);
/** « Mon exemplaire », selon ce que l'on en a. */
const ownTitle = ({ possession, commande }) => ({ wishlist: 'En wishlist', emprunte: 'Mon emprunt', attendu: isSubscription(commande) ? 'Ma souscription' : 'Ma commande' }[possession] ?? (sharedLibrary() ? 'L\'exemplaire' : 'Mon exemplaire'));

/**
 * Un volet au milieu d'un texte (S157) : la suite reprend sur place, sans rien couper ni répéter. Gardé ouvert pour la visite.
 */
function unfoldable(key, rest, more, less, className) {
  const tail = el('span', { hidden: !unfolded.has(key) }, ...rest);
  const button = el('button', { type: 'button', className: `link ${className}` });
  const show = () => {
    button.textContent = tail.hidden ? more : less;
    button.setAttribute('aria-expanded', String(!tail.hidden));
  };
  button.addEventListener('click', () => {
    tail.hidden = !tail.hidden;
    if (tail.hidden) unfolded.delete(key);
    else unfolded.add(key);
    show();
  });
  show();
  return [tail, button];
}

/** Texte long : son début, jusqu'à la fin d'une phrase, puis la suite à la demande, dans le même texte. */
function longText(text, key) {
  const [head, rest] = splitLong(text, phoneScreen.matches ? { max: 240, min: 90 } : {});
  if (!rest) return el('p', { className: 'long-head' }, text);
  const [tail, button] = unfoldable(key, [rest], 'Lire la suite', 'Replier', 'long-more');
  return el('div', { className: 'long-text' }, el('p', { className: 'long-head' }, head, tail), button);
}

/**
 * Nom qui mène aux volumes qui le partagent (S72). values : un nom ou plusieurs ; criteriaOf(nom) : { query } ou un filtre de la
 * Collection. Rien n'est cliquable si le volume est le seul à le porter : le geste ne mènerait qu'à lui.
 */
function names(values, criteriaOf, onBrowse, deduced = []) {
  const list = [values].flat().filter(Boolean);
  if (!list.length) return null;
  return el('span', {}, ...list.flatMap((nom, index) => {
    const criteria = criteriaOf(nom);
    const shared = onBrowse && searchItems(getItems(), criteria).length > 1;
    return [index ? ', ' : '', shared
      ? el('button', { type: 'button', className: 'link name-link', title: `Voir les volumes : ${nom}`, onclick: () => onBrowse(criteria) }, nom) : nom, deduced.includes(nom) ? ' (déduit)' : ''];
  }));
}
/** S131 : un nom de personne, d'éditeur ou d'univers mène à sa page de l'Index, même s'il n'est que sur ce volume. */
function indexed(kind, values, item = null) {
  const list = [values].flat().filter(Boolean);
  const known = item ? contributionsOf(item) : [];
  if (!list.length) return null;
  const links = (names, first) => names.flatMap((nom, index) => [index || !first ? ', ' : '', el('a', { className: 'name-link', href: nameHref(kind, nom, known.find((entry) => entry.nom === nom.trim())?.autorite) }, nom)]);
  // S157 : cinquante noms repoussaient le titre et la suite hors de l'écran
  const [head, rest] = firstNames(list);
  if (!rest.length) return el('span', {}, ...links(list, true));
  const [tail, button] = unfoldable(`noms-${item?.id}-${list[0]}`, links(rest, false), `et ${rest.length} autres`, 'Moins de noms', 'name-more');
  return el('span', {}, ...links(head, true), tail, ' ', button);
}
/**
 * S157 : au Cabinet, un groupe de voisins posé au mur autour du volume ouvert, avec sa raison ; chacun ouvre sa fiche à son tour.
 */
function sceneGroup({ raison, href, volumes, total }, { colorOf, onOpen }, className) {
  return el('div', { className: `scene ${className}` },
    el('ul', {}, ...volumes.map((other) => {
      const face = coverImage(other, { className: 'strip-cover', loading: 'lazy' }) ?? plate('strip-cover', colorOf(other), spineTitle(other), other.meta.tome);
      const li = el('li', {}, el('button', { type: 'button', 'data-near': other.id, title: other.meta.titre, 'aria-label': `${describeItem(other)}. ${raison}`, onclick: () => onOpen(other.id) }, face));
      li.style.setProperty('--ratio', trueRatio(other));
      li.style.setProperty('--scale', tileScale(other));
      if (face.tagName === 'IMG') face.addEventListener('load', () => { learnRatio(other, face); li.style.setProperty('--ratio', trueRatio(other)); });
      return li;
    })),
    el('p', { className: 'scene-why' }, href ? el('a', { href }, raison) : raison, total > volumes.length ? el('span', {}, ` ${total.toLocaleString('fr')} volumes`) : ''));
}
/** Voisins qui ne tiennent pas dans la largeur : retirés, plutôt que coupés ou hors d'atteinte. Celui du bord peut dépasser d'un tiers. */
function trimScene(group) {
  const list = [...group.querySelectorAll('li')];
  for (const li of list) li.hidden = false; // déjà réglée, elle peut l'être de nouveau (adoptRecord)
  const box = group.getBoundingClientRect();
  const all = list.map((li) => ({ li, rect: li.getBoundingClientRect() }));
  for (const { li, rect } of all.slice(1)) li.hidden = rect.left < box.left - rect.width / 3 || rect.right > box.right + rect.width / 3;
}

/** Ce qu'un nom a fait ici, en un verbe ; sans verbe juste, son rôle. */
const DID = { auteur: 'a écrit', scenariste: 'a écrit', dessinateur: 'a dessiné', illustrateur: 'a illustré', traducteur: 'a traduit', prefacier: 'a préfacé', postfacier: 'a postfacé', realisateur: 'a réalisé', adaptateur: 'a adapté' };
/**
 * Ce qui le relie (S134) : l'auteur, le traducteur, l'univers, chacun suivi des volumes d'ici qu'il amène. Le nom mène à sa page, un volume à sa fiche.
 */
/** prose (S140) : les volumes par leur titre, comme dans une notice ; sinon par leur couverture. */
function tiesBlock(ties, { colorOf, onOpen }, { prose = false } = {}) {
  if (!ties.length || !onOpen) return null;
  return strate('record-ties', 'Ce qui le relie', 'parmi vos volumes', ...ties.map(({ noms, volumes, total }) => (
    el('div', { className: prose ? 'tie is-prose' : 'tie' },
      el('p', { className: 'tie-name' }, ...noms.map(({ entry, role }) => el('span', { className: 'tie-who' }, el('a', { href: nameHref(entry.kind, entry.nom, entry.autorite) }, entry.nom), el('span', {}, role ? DID[role] ?? ROLES[role]?.mot ?? '' : 'même univers'))),
        total > volumes.length ? el('span', {}, `${total.toLocaleString('fr')} volumes, dont ceux-ci`) : ''),
      el('ul', {}, ...volumes.map((other) => {
        if (prose) return el('li', {}, el('button', { type: 'button', className: 'tie-title', 'aria-label': describeItem(other), onclick: () => onOpen(other.id) }, titleWithTome(other.meta, other.type)));
        const face = coverImage(other, { className: 'strip-cover', loading: 'lazy' }) ?? plate('strip-cover', colorOf(other), spineTitle(other));
        face.style.setProperty('--ratio', coverRatio(other));
        face.style.setProperty('--scale', tileScale(other));
        return el('li', { 'data-salle': salleOf(other.type) }, el('button', { type: 'button', title: other.meta.titre, 'aria-label': describeItem(other), onclick: () => onOpen(other.id) }, face));
      })))
  )));
}
const byText = (nom) => ({ query: nom.replace(/(^|\s)-+/g, '$1') }); // un tiret en tête exclurait le mot
const byFilter = (name) => (nom) => ({ [name]: nom });

/** Notice complète : l'œuvre, cette édition, mon exemplaire (S47). Une rubrique vide n'est pas montrée. */
function notice(item, onBrowse, rerender = null) {
  const specs = rerender ? correctable(item, getItems()) : null; // S198 : une ligne se corrige en la touchant
  const { meta, univers, possession, lecture, jdr, ids, manuel, etiquettes, souhait, supports, commande } = item;
  const statuses = statusLabelsFor(item);
  const form = formOf(item); // S122 : un livre seulement ; « Roman » n'est pas dit deux fois, comme forme et comme genre
  const isForm = form && meta.genre?.trim().toLocaleLowerCase('fr') === form.label.toLocaleLowerCase('fr');
  const [workTitle, objectTitle] = noticeTitles(item); // S169 : « L'album », « Ce pressage »…
  // Une ligne par rôle (S131) ; sur un film, « Réalisation » est déjà la ligne principale : les noms s'y joignent.
  const main = peopleLabel(item);
  const roles = othersOf(item).map(({ role, noms }) => [capitalize(ROLES[role].mot), noms]);
  const alsoMain = roles.find(([label]) => label === main)?.[1] ?? [];
  const parts = {
    [workTitle]: {
      Titre: specs && meta.titre,
      Catégorie: categoryPath(item), // S27 : rayon et catégorie (« Livres › Roman »)
      [main]: indexed('personne', [...(meta.auteurs ?? []), ...alsoMain], item),
      ...Object.fromEntries(roles.filter(([label]) => label !== main).map(([label, noms]) => [label, indexed('personne', noms, item)])),
      [seriesLabel(item.type)]: names(meta.serie, byText, onBrowse),
      [tomeLabel(item.type)]: meta.tome,
      Gamme: names(meta.gamme, byText, onBrowse),
      'Titre original': meta.titreOriginal, // S50
      Univers: univers?.valeur && el('span', {}, indexed('univers', univers.valeur), univers.deduit ? ' (déduit)' : ''),
      Forme: form && form.label !== 'Livre' && names(form.label, byFilter('type'), onBrowse, form.deduit ? [form.label] : []),
      Genre: !isForm && names(meta.genre, byFilter('genre'), onBrowse, meta.genre && !solidGenre(item) ? [meta.genre] : []), // S119
      Styles: names(meta.styles, byFilter('style'), onBrowse, deducedStyles(item)),
      'Système de jeu': meta.systeme, // S34
      Joueureuses: playersText(meta), // S35 : jeux
      Durée: durationText(meta),
      Âge: ageText(meta),
      Mécanismes: meta.mecanismes?.join(', '),
    },
    [objectTitle]: {
      [publisherLabel(item)]: indexed('editeur', meta.editeur),
      'Collection de l\'éditeur': indexed('collection', meta.collection),
      [editionLabel(item.type)]: meta.edition,
      'Type d\'ouvrage': meta.typeOuvrage,
      Parution: periodText(meta.parution), // S170
      Année: !meta.parution && meta.annee,
      Pages: meta.pages,
      Hauteur: meta.hauteur && `${meta.hauteur.toLocaleString('fr')} cm`, // S132
      Langue: meta.langue,
      ISBN: ids?.isbn,
      EAN: ids?.ean,
      ISSN: ids?.issn,
      'Prix d\'origine': meta.prixInitial && `${meta.prixInitial.montant.toLocaleString('fr')} ${meta.prixInitial.devise}`,
    },
    [ownTitle(item)]: {
      Possession: POSSESSION_LABELS[possession],
      Support: supports?.map((support) => SUPPORT_LABELS[support]).filter(Boolean).join(', '),
      Envie: possession === 'wishlist' && WISH_LABELS[souhait?.envie],
      'Prix visé': possession === 'wishlist' && souhait?.prixVise != null && `${souhait.prixVise.toLocaleString('fr')} €`,
      'Vu chez': possession === 'wishlist' && souhait?.lien
        && el('a', { href: souhait.lien, target: '_blank', rel: 'noopener noreferrer' }, siteOf(souhait.lien) ?? souhait.lien),
      // S57 : d'où vient l'objet, une fois arrivé ; avant, « Ma commande » le dit en tête de fiche.
      [isSubscription(commande) ? 'Souscription' : 'Commande']: commande?.campagne && (commande.lien
        ? el('a', { href: commande.lien, target: '_blank', rel: 'noopener noreferrer' }, commande.campagne) : commande.campagne),
      'Commandé le': commande?.recu && commande.commandeLe && formatDay(commande.commandeLe),
      'Arrivé le': commande?.recu && formatDay(commande.recu),
      // S42 (revue design n° 4, D26) : statut, dates et états JdR sont déjà des commandes de la fiche (readingBlock) ;
      // ils ne sont redits que pour un volume sans ces commandes.
      'Commencé le': !statuses && lecture?.debut && formatDay(lecture.debut),
      'Terminé le': !statuses && lecture?.fin && formatDay(lecture.fin),
      'États JdR': item.type !== 'jdr' && joinLabels(jdr?.etats, RPG_STATE_LABELS),
      État: manuel?.etat,
      Emplacement: names(manuel?.emplacement, byFilter('emplacement'), onBrowse),
      'Prix payé': manuel?.prixPaye != null && `${manuel.prixPaye.toLocaleString('fr')} €`,
      'Acheté le': manuel?.dateAchat && formatDay(manuel.dateAchat),
      Arrivé: !manuel?.dateAchat && !commande?.recu && manuel?.arrivee && arrivalText(manuel.arrivee), // S141
      Étiquettes: names(etiquettes, byFilter('etiquette'), onBrowse),
    },
  };
  return el('div', { className: 'record-notice' }, ...Object.entries(parts).map(([title, rows]) => {
    const known = Object.entries(sortRows(item, rows)).filter(([, value]) => value);
    return known.length ? el('div', {}, el('h4', {}, title),
      el('dl', {}, ...known.map(([label, value]) => noticeRow(label, value, item, specs?.get(label), rerender)))) : '';
  }));
}

// Noms des champs dans la provenance ; les identifiants techniques sont réunis sous « identifiant ».
const PROVENANCE_LABELS = {
  ...FIELD_LABELS, titre: 'titre', sousTitre: 'sous-titre', edition: 'édition', prixInitial: 'prix', systeme: 'système', typeOuvrage: 'type d\'ouvrage',
  contributions: 'rôles', hauteur: 'hauteur', forme: 'forme', titreOriginal: 'titre original', notes: 'notes', resume: 'résumé', mecanismes: 'mécanismes', univers: 'univers', joueursMin: 'joueureuses', joueursMax: 'joueureuses', dureeMin: 'durée', dureeMax: 'durée', ageMin: 'âge',
};
const fieldNames = (champs = []) => [...new Set(champs.map((field) => PROVENANCE_LABELS[field] ?? 'identifiant'))].join(', ');

/** Ce que chaque source a donné, et ce qu'elle n'a fait que confirmer (S53). */
function provenance({ sources }) {
  if (!sources?.length) return '';
  return el('ul', { className: 'record-list' }, ...sources.map(({ nom, date, champs, accord }) => el('li', {},
    `${sourceLabel(nom)}${date ? `, ${formatDay(date.slice(0, 10))}` : ''} : `,
    [champs?.length ? fieldNames(champs) : '', accord?.length ? `confirme ${fieldNames(accord)}` : ''].filter(Boolean).join(' ; ') || '—')));
}

// Comparaison demandée depuis la fiche : gardée le temps de la visite, la fiche se redessinant à chaque enregistrement.
let compared = null; // { id, groups, message }
let choosing = null; // { id, draft } : désaccords en train d'être tranchés (S117)
let noticeOpen = null; // volume dont la notice est dépliée : elle le reste après une correction (S198)
let trustOpen = null; // volume dont le bloc « Sources » est ouvert

/** « 1 désaccord entre sources · 2 autres couvertures » : lien discret vers le bloc « Sources », rien s'il n'y a rien à voir. */
function trustLink(item, home) {
  const conflicts = disagreements(item).length;
  const covers = otherCovers(item).length;
  if (!conflicts && !covers) return '';
  return el('button', {
    type: 'button',
    className: 'link trust-link',
    onclick: () => {
      const block = home().querySelector('.record-trust');
      const details = block.querySelector('details');
      if (covers && !conflicts) details.open = true; // S117 : avec un désaccord, les couvertures sont parmi les choix
      block.scrollIntoView({ block: 'start' });
      (conflicts ? block.querySelector('.choice-board input') : details.querySelector('summary')).focus({ preventScroll: true });
    },
  }, capitalize([conflicts && countOf(conflicts, 'désaccord entre sources', 'désaccords entre sources'), covers && (item.meta.couvertureUrl ? countOf(covers, 'autre couverture', 'autres couvertures') : countOf(covers, 'couverture proposée', 'couvertures proposées'))].filter(Boolean).join(' · ')));
}

/** Désaccords à trancher sur la fiche : les choix, puis un seul enregistrement, annulable. */
function choiceForm({ node, read }, onSave) {
  const alert = el('p', { className: 'card-error', role: 'alert' });
  return el('form', { className: 'choice-form', noValidate: true, onsubmit: (event) => {
    event.preventDefault();
    alert.textContent = '';
    try {
      onSave(read());
    } catch (error) {
      alert.textContent = error.message;
    }
  } }, node, alert, el('div', { className: 'actions' }, el('button', { className: 'primary' }, 'Enregistrer ces choix')));
}

/**
 * Bloc « Sources » (S53, S47) : les désaccords, à trancher d'un geste, toujours visibles ; dessous, repliés, ce qui est
 * confirmé, les autres couvertures, l'origine de chaque champ, et la comparaison à la demande — qui permet aussi de
 * changer de notice si ce n'est pas le bon ouvrage.
 */
function trustBlock(item, rerender, editable) {
  const code = item.ids?.isbn ?? item.ids?.ean;
  if (!item.sources?.length && !(editable && code)) return null;
  const save = (next, text) => {
    // La photo personnelle disparaît si une autre couverture la remplace : elle revient avec « Annuler ».
    const photo = item.manuel?.photoCouverture && !next.manuel?.photoCouverture ? getPhoto(item.id) : null;
    saveItem(next);
    photo?.then(() => deletePhoto(item.id));
    offerUndo(text, async () => restoreItem(item, await photo));
    rerender(next);
  };
  // S117 : les choix en cours survivent à un redessin de la fiche.
  if (choosing?.id !== item.id) choosing = { id: item.id, draft: {} };
  const board = editable ? choiceBoard(item, { prefix: 'fiche', draft: choosing.draft }) : null;
  const pickCover = editable ? (url) => save(settleField(item, 'couvertureUrl', url, today()), 'Couverture changée.') : null;
  const status = el('p', { className: 'note', role: 'status' }, compared?.id === item.id ? compared.message : '');
  const notices = compared?.id === item.id ? noticesOf(compared.groups) : [];

  const compare = el('button', { type: 'button' }, 'Comparer aux sources');
  compare.addEventListener('click', async () => {
    compare.disabled = true;
    status.textContent = 'Les sources sont interrogées…';
    try {
      const { groups, pannes } = await lookupReport(code);
      const outcome = compareToSources(item, groups, today(), { pannes });
      const message = {
        none: 'Aucune source ne connaît ce code.',
        mismatch: `Les sources donnent un autre ouvrage pour ce code : « ${outcome.titre} ». Rien n'a été changé.`,
        found: 'Comparaison faite : aucune valeur n\'a été changée.',
      }[outcome.status];
      compared = { id: item.id, groups, message, other: outcome.status === 'mismatch' };
      trustOpen = item.id;
      saveItem(outcome.item);
      rerender(outcome.item);
    } catch (error) {
      status.textContent = `Comparaison impossible : ${error.message}.`;
      compare.disabled = false;
    }
  });

  // Champs vides que les sources remplissent : proposés, jamais ajoutés d'office.
  const completion = notices.length ? completionFor(item, compared.groups, today(), { enrich: true }) : { status: 'none' };
  if (completion.fields?.couvertureUrl) delete completion.fields.couvertureUrl; // choisie plus haut, en image
  const missing = completion.status === 'found' && Object.keys(completion.fields).length ? describeFields(completion.fields, item) : '';

  const block = el('details', { open: trustOpen === item.id },
    el('summary', {}, 'Détail des sources'),
    trustSentence(item) && el('p', {}, trustSentence(item)),
    correctionList(item),
    board && !item.manuel?.photoCouverture ? '' : coverChoices(item, pickCover), // déjà parmi les choix
    provenance(item),
    editable && code ? el('div', { className: 'actions' }, compare) : '',
    status,
    editable && missing ? el('div', { className: 'trust-missing' }, el('p', {}, `À ajouter : ${missing}.`),
      el('button', { type: 'button', onclick: () => save(applyCompletion(item, completion), 'Champs ajoutés.') }, 'Remplir')) : '',
    editable && notices.length ? el('details', { open: Boolean(compared.other) }, el('summary', {}, 'Ce n\'est pas le bon ouvrage ?'),
      el('p', { className: 'note' }, 'Prenez la bonne notice : vos saisies, votre exemplaire, vos lectures et vos prêts sont gardés.'),
      noticeList(notices, (notice) => {
        trustOpen = item.id;
        compared = { ...compared, message: '', other: false };
        save(replaceNotice(item, notice, compared.groups, today()), `Notice remplacée : « ${notice.candidate.fields.meta.titre} ».`);
      })) : '');
  block.addEventListener('toggle', () => { trustOpen = block.open ? item.id : (trustOpen === item.id ? null : trustOpen); });
  const conflicts = disagreements(item).length;
  const { confirme } = trustSummary(item);
  const state = conflicts ? countOf(conflicts, 'désaccord') : confirme ? [icon('check'), ` ${countOf(confirme, 'champ confirmé', 'champs confirmés')}`] : '';
  // S63 : le soupçon reste visible sur la fiche, avec ses deux issues.
  const suspicion = editable && item.soupcon && !item.verifie?.autre ? el('div', { className: 'trust-missing' },
    el('p', {}, `Pour ce code, les sources donnent « ${item.soupcon.titre} ». Est-ce le bon ouvrage ?`),
    el('button', { type: 'button', onclick: () => { trustOpen = item.id; block.open = true; compare.click(); } }, 'Voir les notices'),
    el('button', { type: 'button', onclick: () => save(markNormal(item, 'autre', today()), 'Noté : c\'est le bon ouvrage.') }, 'C\'est le bon')) : '';
  return strate('record-trust', 'Sources', state, suspicion, board ? choiceForm(board, (choix) => { choosing = null; save(settleAll(item, choix, today()), 'Vos choix sont gardés.'); }) : disagreementList(item), block);
}

/** Prêts et emprunts terminés ; les emprunts passés sont gardés depuis S60. */
function loanHistory(item) {
  const blocks = [pastLoans(item), pastBorrows(item)].filter(Boolean);
  return blocks.length ? el('div', {}, ...blocks) : null;
}

function pastBorrows({ emprunts }) {
  if (!emprunts?.length) return null;
  return el('details', {}, el('summary', {}, 'Emprunts passés'),
    el('ul', { className: 'record-list' }, ...emprunts.toReversed().map(({ lieu, depuis, rendu }) => el('li', {},
      `${lieu} : ${[depuis && `du ${formatDay(depuis)}`, rendu && `${depuis ? 'au' : 'rendu le'} ${formatDay(rendu)}`].filter(Boolean).join(' ') || 'date inconnue'}`))));
}

function pastLoans({ prets }) {
  const past = (prets ?? []).filter(({ rendu }) => rendu);
  if (!past.length) return null;
  return el('details', {}, el('summary', {}, 'Prêts passés'),
    el('ul', { className: 'record-list' }, ...past.toReversed().map(({ a, depuis, rendu }) => el('li', {},
      `${a} : du ${formatDay(depuis)} au ${formatDay(rendu)}`))));
}

/** « Prêté à Camille depuis le 3 mars (4 mois) » ; le nom est celui d'un membre si le prêt lui est relié. */
function loanText(loan) {
  const member = loan.uid ? familyMembers(getLibraries(), getUser()?.uid).find(({ uid }) => uid === loan.uid) : null;
  const who = loan.uid === getUser()?.uid ? 'vous' : member?.nom || loan.a;
  return `Prêté à ${who} depuis le ${formatDay(loan.depuis)} (${loanDuration(loan.depuis, today())})`;
}

/**
 * Demander un emprunt (S78), dans la bibliothèque d'un autre membre : la demande, puis où elle en est. null si rien ne s'y demande
 * (volume non possédé, fichier seul, règles Firebase pas encore publiées).
 */
function requestBlock(item, loan) {
  const request = getMyRequest(item.id);
  if (!requestsOpen() || (!request && !canBeAsked(item))) return null;
  const library = getLibrary();
  const owner = memberProfile(library.id, library.proprietaire, 'La personne propriétaire');
  const lent = loan ? el('p', { className: 'loan-current' }, loanText(loan)) : '';
  if (loan?.uid === getUser()?.uid && !request) return lent; // prêté sans être passé par une demande
  const block = el('div', { className: 'record-loan record-request' });
  const status = el('p', { className: 'note', role: 'status' });
  const attempt = (action) => async () => {
    status.textContent = '';
    try {
      await action();
    } catch (error) {
      status.textContent = error.message;
    }
  };
  const ask = () => {
    const word = el('input', { id: 'request-word', autocomplete: 'off', maxLength: WORD_MAX, value: request?.mot ?? '' });
    const day = el('input', { id: 'request-day', type: 'date', min: today(), value: request?.pour ?? '' });
    const form = el('form', { className: 'loan-form' },
      el('div', { className: 'field' }, el('label', { htmlFor: word.id }, 'Un mot (facultatif)'), word),
      el('div', { className: 'field' }, el('label', { htmlFor: day.id }, 'Pour le (facultatif)'), day),
      el('div', { className: 'actions' }, el('button', { className: 'primary' }, 'Demander'), el('button', { type: 'button', onclick: show }, 'Annuler')), status);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      attempt(() => askToBorrow(item, { mot: word.value, pour: day.value }))();
    });
    block.replaceChildren(form);
    word.focus();
  };
  // Sans serveur, rien ne prévient l'autre : son téléphone ne le saura qu'en ouvrant l'application.
  const tell = () => (navigator.share ? el('button', { type: 'button', onclick: () => navigator.share({
    text: `J'aimerais t'emprunter « ${request.titre} ». La demande t'attend dans Tlön : ${location.origin}${location.pathname}`,
  }).catch(() => {}) }, 'Prévenir par message') : '');
  function show() {
    if (!request) {
      block.replaceChildren(lent, loan ? el('p', { className: 'note' }, 'Vous pouvez le demander pour son retour.') : '',
        el('button', { type: 'button', onclick: ask }, 'Demander à l\'emprunter'), status);
      return;
    }
    const { etat } = request;
    block.replaceChildren(el('p', { className: 'request-state' }, exlibris(owner, 'is-small'), el('span', {}, requestText(request, owner.nom, formatDay(localDay(request.cree))))),
      el('div', { className: 'actions' }, ...{
        demande: [tell(), el('button', { type: 'button', onclick: attempt(() => cancelRequest(request)) }, 'Retirer la demande')],
        plus_tard: [el('button', { type: 'button', onclick: attempt(() => cancelRequest(request)) }, 'Retirer la demande')],
        non: [el('button', { type: 'button', onclick: ask }, 'Redemander')],
        prete: [el('button', { type: 'button', onclick: attempt(() => setRequestState(request, 'rend')) }, 'Je l\'ai rendu')],
        rend: [el('button', { type: 'button', onclick: attempt(() => setRequestState(request, 'prete')) }, 'Je l\'ai encore')],
      }[etat]), status);
  }
  show();
  return block;
}

/** Montré au cercle d'amis, ou retiré (S82) ; seulement si son rayon est montré. */
function circleToggle(item, rerender) {
  if (!ownsLibrary() || !(item.horsCercle || friendVolume(item, getSharing()))) return '';
  const id = `circle-${item.id}`;
  return el('p', { className: 'check' }, el('input', { type: 'checkbox', id, checked: !item.horsCercle, onchange: () => {
    const { horsCercle, ...rest } = item;
    const next = horsCercle ? rest : { ...item, horsCercle: true };
    saveItem(next);
    rerender(next);
    offerUndo(horsCercle ? 'Montré à votre cercle.' : 'Retiré de votre cercle.', () => saveItem(item));
  } }), el('label', { htmlFor: id }, 'Montré à mon cercle'));
}

/** Ligne de prêt : état courant et action (prêter, marquer comme rendu). */
function loanBlock(item, rerender) {
  const loan = currentLoan(item);
  const block = el('div', { className: 'record-loan' });
  const save = (next, text) => { // S131 : un prêt et un retour s'annulent ; sans texte, rien à annuler
    saveItem(next);
    rerender(next);
    if (text) offerUndo(text, () => saveItem(item));
  };

  if (!canEditLibrary()) return requestBlock(item, loan) ?? (loan ? el('p', { className: 'loan-current' }, loanText(loan)) : null);
  if (loan) {
    block.append(
      el('p', { className: 'loan-current' }, loanText(loan)),
      el('button', { type: 'button', onclick: () => save(giveBack(item, today()), clearGranted(item.id) ? '' : `Rendu par ${loan.a}.`) }, 'Marquer comme rendu'));
    return block;
  }
  if (!canLend(item)) return null;

  const openForm = () => {
    // Membres de la famille proposés : un prêt à l'un d'eux est relié à son compte (il le voit dans son Bilan).
    const members = familyMembers(getLibraries(), getUser()?.uid);
    const who = el('input', { id: 'loan-to', autocomplete: 'off', required: true, list: 'loan-members' });
    const memberList = el('datalist', { id: 'loan-members' },
      ...members.map(({ nom, email }) => el('option', { value: nom || email })));
    const since = el('input', { id: 'loan-since', type: 'date', value: today(), max: today(), required: true });
    const error = el('p', { className: 'note', role: 'status' });
    const form = el('form', { className: 'loan-form' },
      el('div', { className: 'field' }, el('label', { htmlFor: 'loan-to' }, 'Prêté à'), who, memberList,
        members.length ? el('p', { className: 'note' }, 'Un·e membre de vos bibliothèques choisi·e dans la liste verra ce prêt dans son Colophon.') : ''),
      el('div', { className: 'field' }, el('label', { htmlFor: 'loan-since' }, 'Depuis le'), since),
      el('div', { className: 'actions' },
        el('button', { className: 'primary' }, 'Enregistrer le prêt'),
        el('button', { type: 'button', onclick: () => rerender(item) }, 'Annuler')),
      error);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        save(lend(item, who.value, since.value || today(), memberNamed(members, who.value)), `Prêté à ${who.value.trim()}.`);
      } catch (problem) {
        error.textContent = problem.message;
      }
    });
    block.replaceChildren(form);
    who.focus();
  };
  block.append(el('button', { type: 'button', onclick: openForm }, 'Prêter'));
  return block;
}

/**
 * Lecture en un geste : un bouton par statut (appuyer de nouveau sur le statut actif l'efface),
 * dates tenues à jour ; états JdR cumulables. Rien pour la musique.
 */
const FINISHED = ['lu', 'abandonne'];
const AGAIN_WORDS = { lecture: 'Relu', film: 'Revu', jeu: 'Rejoué' };

/** Historique personnel replié (S60) : une ligne par événement, chacune se retire (annulable). */
const historyList = (title, entries) => el('details', { className: 'record-history' }, el('summary', {}, title),
  el('ul', {}, ...entries.map(({ text, label, remove }) => el('li', {}, el('span', {}, text),
    el('button', { type: 'button', className: 'link', 'aria-label': `Retirer : ${label}`, onclick: remove }, 'Retirer')))));

/** Lectures passées du volume, la plus récente d'abord ; rien s'il n'a été lu qu'une fois. */
function pastReadings(item, save) {
  const past = item.lecture?.passees ?? [];
  if (!past.length) return '';
  const labels = statusLabelsFor(item);
  const count = timesRead(item);
  return historyList(count > 1 ? `${labels.lu} ${count} fois` : 'Avant', past.map(({ statut, debut, fin }, index) => {
    const text = `${labels[statut]}${fin ? ` le ${formatDay(fin)}` : ', sans date'}${debut && debut !== fin ? `, commencé le ${formatDay(debut)}` : ''}`;
    return { text, label: text, remove: () => save(removePastReading(item, index), 'Retiré de l\'historique.') };
  }).reverse());
}

/**
 * Où j'en suis (S75) : un lien pour qui veut noter sa page ; rien n'est demandé, compté ni rappelé à qui ne le touche pas.
 * Une fois une page notée, elle se lit avec son trait d'avancement. Les passages notés restent après la lecture, repliés.
 * started : « Commencé le … », sur la même ligne : le lien n'ajoute rien à la hauteur de la fiche.
 */
function progressBlock(item, save, started) {
  const thoughts = thoughtsOf(item);
  const track = canTrack(item);
  if (!track && !thoughts.length) return '';
  const block = el('div', { className: 'record-progress' });
  const openForm = () => {
    const percent = inPercent(item);
    const id = (name) => `progress-${name}-${item.id}`;
    const place = el('input', { id: id('place'), type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 6, value: item.suivi?.page ?? item.suivi?.pourcent ?? '' });
    const thought = el('textarea', { id: id('texte'), rows: 2, maxLength: THOUGHT_MAX });
    const error = el('p', { className: 'note', role: 'alert' });
    const total = !percent && item.meta.pages ? ` (sur ${item.meta.pages.toLocaleString('fr')})` : '';
    const form = el('form', { className: 'progress-form' },
      el('div', { className: 'field' }, el('label', { htmlFor: place.id }, percent ? 'Signet, en %' : `Signet, à la page${total}`), place),
      el('div', { className: 'field' }, el('label', { htmlFor: thought.id }, 'Un passage, une pensée (facultatif)'), thought),
      el('div', { className: 'actions' }, el('button', { className: 'primary' }, 'Enregistrer'),
        el('button', { type: 'button', onclick: () => { show(); block.querySelector('.progress-add').focus(); } }, 'Annuler'),
        item.suivi?.le ? el('button', { type: 'button', className: 'link', onclick: () => save(forgetPlace(item), 'Signet retiré.') }, 'Retirer le signet') : ''), error);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        save(noteProgress(item, { place: place.value, texte: thought.value }, today()), thought.value.trim() ? 'Passage noté.' : 'Signet placé.');
      } catch (problem) {
        error.textContent = problem.message;
        place.focus();
      }
    });
    block.replaceChildren(started ? el('p', { className: 'note reading-dates' }, started) : '', form);
    place.focus();
    place.select();
  };
  function show() {
    const at = progressOf(item);
    const ribbon = ribbonOf(item);
    const bar = ribbon ? ribbonField(item, ribbon, save) : at?.part != null ? el('div', { className: 'progress-bar', 'aria-hidden': 'true' }, el('span')) : '';
    if (bar && !ribbon) bar.firstChild.style.width = `${Math.min(100, at.part * 100)}%`;
    const link = track ? el('button', { type: 'button', className: 'link progress-add', onclick: openForm }, at ? 'Déplacer le signet' : 'Placer un signet') : '';
    block.replaceChildren(
      track ? el('p', { className: 'note reading-dates' }, started ? `${started} ` : '', at ? `${capitalize(at.texte)}, le ${formatDay(item.suivi.le)}. ` : '', link) : '', bar,
      thoughts.length ? historyList(countOf(thoughts.length, 'passage noté', 'passages notés'), thoughts.map((note, index) => {
        const where = [spotText(note), formatDay(note.date)].filter(Boolean).join(', ');
        return { text: el('span', { className: 'thought' }, note.texte, el('small', {}, capitalize(where))), label: where, remove: () => save(removeThought(item, index), 'Passage retiré.') };
      }).reverse()) : '');
  }
  show();
  return block;
}

const RIBBON_KEYS = 800; // ms après la dernière flèche : une seule écriture pour une série de pas au clavier

/**
 * Le ruban (S109) : un curseur natif le long de la tranche ; la page s'enregistre au relâchement (ou après les flèches), par le
 * même noteProgress que le champ « Signet », qui reste pour un numéro exact. Les passages notés sont des repères, sans plus.
 */
function ribbonField(item, { max, value, marks }, save) {
  const id = `ribbon-${item.id}`;
  const input = el('input', { id, type: 'range', min: '1', max: String(max), step: '1', value: String(value ?? 1) });
  const output = el('output', { className: 'note ribbon-text', htmlFor: id }, capitalize(ribbonText(value, max)));
  const say = (page) => {
    const text = capitalize(ribbonText(page, max));
    output.textContent = text;
    input.setAttribute('aria-valuetext', text);
  };
  say(value);
  let timer = 0;
  let byKeys = false;
  const commit = () => {
    clearTimeout(timer);
    const page = Number(input.value);
    if (page === value) return;
    const focused = document.activeElement === input;
    save(noteProgress(item, { place: String(page) }, today()), 'Signet placé.');
    if (focused) requestAnimationFrame(() => document.getElementById(id)?.focus()); // la fiche se redessine
  };
  input.addEventListener('input', () => say(Number(input.value)));
  input.addEventListener('keydown', () => { byKeys = true; });
  input.addEventListener('pointerdown', () => { byKeys = false; });
  input.addEventListener('change', () => {
    clearTimeout(timer);
    if (byKeys) timer = setTimeout(commit, RIBBON_KEYS);
    else commit();
  });
  input.addEventListener('blur', () => { if (timer) commit(); });
  const edge = el('div', { className: 'ribbon-edge' }, input,
    ...marks.map((page) => {
      const mark = el('span', { className: 'ribbon-mark', 'aria-hidden': 'true' });
      mark.style.setProperty('--at', String((page - 1) / (max - 1)));
      return mark;
    }));
  return el('div', { className: 'ribbon' }, el('label', { htmlFor: id }, 'Signet'), edge, output);
}

/**
 * Carnet de parties (S73) : les parties notées, repliées, et de quoi en noter une. Tout est facultatif, sauf la date et le rôle ;
 * cocher « Mené » ou « Joué » n'ouvre rien : ce peut être une partie d'il y a dix ans.
 */
function playsBlock(item, save) {
  const plays = playsOf(item);
  const block = el('div', { className: 'record-plays' });
  const openForm = () => {
    const id = (name) => `play-${name}-${item.id}`;
    const day = el('input', { id: id('date'), type: 'date', value: today(), max: today(), required: true });
    const first = item.jdr?.etats?.includes('joue') && !item.jdr.etats.includes('mene') ? 'joue' : 'mene';
    const roles = Object.entries(PLAY_LABELS).map(([value, label]) => el('label', { className: 'check' }, el('input', { type: 'radio', name: id('role'), value, checked: value === first }), label));
    const company = el('input', { id: id('avec'), autocomplete: 'off', maxLength: WITH_MAX, list: id('connus') });
    const memory = el('textarea', { id: id('souvenir'), rows: 2, maxLength: MEMORY_MAX });
    const error = el('p', { className: 'note', role: 'alert' });
    const form = el('form', { className: 'play-form' },
      el('div', { className: 'field' }, el('label', { htmlFor: day.id }, 'Date de la partie'), day),
      el('fieldset', { className: 'play-role' }, el('legend', { className: 'visually-hidden' }, 'Votre rôle'), ...roles),
      el('div', { className: 'field' }, el('label', { htmlFor: company.id }, 'Avec (facultatif)'), company,
        el('datalist', { id: id('connus') }, ...knownCompany(getReadings()).map((value) => el('option', { value })))),
      el('div', { className: 'field' }, el('label', { htmlFor: memory.id }, 'Un souvenir (facultatif)'), memory),
      el('p', { className: 'note' }, 'Personnel : ni les membres de vos bibliothèques ni vos vitrines ne le montrent.'),
      el('div', { className: 'actions' }, el('button', { className: 'primary' }, 'Noter la partie'),
        el('button', { type: 'button', onclick: () => { show(); block.querySelector('.play-add').focus(); } }, 'Annuler')), error);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        const role = form.querySelector('input[type="radio"]:checked')?.value;
        save(addPlay(item, { date: day.value, role, avec: company.value, souvenir: memory.value }), 'Partie notée.');
      } catch (problem) {
        error.textContent = problem.message;
      }
    });
    block.replaceChildren(form);
    day.focus();
  };
  const show = () => block.replaceChildren(
    plays.length ? historyList(countOf(plays.length, 'partie notée', 'parties notées'), plays.map(({ date, role, avec, souvenir }, index) => {
      const text = `${PLAY_LABELS[role]} le ${formatDay(date)}${avec ? `, avec ${avec}` : ''}`;
      return { text: souvenir ? el('span', {}, text, el('br'), souvenir) : text, label: text, remove: () => save(removePlay(item, index), 'Partie retirée.') };
    }).reverse()) : '',
    el('button', { type: 'button', className: 'link play-add', onclick: openForm }, 'Noter une partie'));
  show();
  return block;
}

/**
 * « À la table » (S83), avant la lecture depuis S169 : un jeu de rôle est d'abord fait pour être joué. Une partie se note en un geste, à la date
 * du jour ; « Noter une partie » dit le reste (autre date, avec qui, un souvenir). Les états cumulables restent repliés.
 */
function tableBlock(item, rerender) {
  if (item.type !== 'jdr') return null;
  const save = (next, text) => {
    saveReading(next);
    rerender(next);
    offerUndo(text, () => saveReading(item));
  };
  const day = today();
  const etats = item.jdr?.etats ?? [];
  const labelId = `table-${item.id}`;
  const quick = Object.entries(PLAY_LABELS).map(([role, label]) => {
    const noted = playsOf(item).some((play) => play.date === day && play.role === role);
    return el('button', { type: 'button', 'aria-pressed': String(noted), disabled: noted, onclick: () => save(addPlay(item, { date: day, role }), `Partie ${label.toLowerCase()} aujourd'hui.`) }, `${label} aujourd'hui`);
  });
  const states = folding(`table-${item.id}`, [el('span', { className: 'fold-summary' }, tableSummary({ jdr: { etats } }))], // les parties se comptent dessous
    // États cumulables : présentés en cases à cocher, pour ne pas les confondre avec le statut (S20).
    el('div', { className: 'choices chips states', role: 'group', 'aria-labelledby': labelId },
      ...Object.entries(RPG_STATE_LABELS).map(([value, label]) => el('button', {
        type: 'button',
        'aria-pressed': String(etats.includes(value)),
        onclick: () => save(toggleRpgState(item, value), `${label} : ${etats.includes(value) ? 'retiré' : 'coché'}.`),
      }, label))));
  const block = el('div', { className: 'record-table' },
    el('p', { className: 'record-label', id: labelId }, 'À la table', getLibraryReader().id ? ` ${ofName(getLibraryReader().nom)}` : scopeTag('personnel')),
    el('div', { className: 'choices chips', role: 'group', 'aria-label': 'Noter une partie' }, ...quick), states, playsBlock(item, save));
  // En wishlist, joué chez un ami : possible, mais replié (S83).
  return item.possession === 'wishlist' ? folding(`wish-table-${item.id}`, [el('span', { className: 'fold-summary' }, etats.length || playsOf(item).length ? tableSummary(item, formatDay) : 'Joué, déjà ?')], block) : block;
}

/** Jeu de société (S169) : une partie du jour, en un geste ; la date d'avant rejoint les parties passées (S60). */
function playedToday(item, save) {
  if (item.type !== 'jeu') return '';
  const { statut, fin } = item.lecture ?? {};
  const done = statut === 'lu' && fin === today();
  const next = () => (statut === 'lu' ? repeatReading(item, today()) : setReadingStatus(item, 'lu', today(), { dated: true }));
  return el('div', { className: 'choices chips' }, el('button', { type: 'button', 'aria-pressed': String(done), disabled: done, onclick: () => save(next(), 'Partie du jour notée.') }, done ? 'Joué aujourd\'hui' : 'On y joue aujourd\'hui'));
}

/**
 * Autres éditions (S169) : celles qui sont reliées, avec ce qui les distingue et ce que vous en avez ; puis celles qui pourraient l'être, à
 * confirmer. Le titre et l'auteur proposent, ils ne relient jamais seuls (js/work.js).
 */
function editionsBlock(item, { onOpen, colorOf }, editable, rerender) {
  const all = getItems();
  const linked = otherEditions(all, item);
  const maybe = editable ? proposedEditions(all, item, getUpkeep()).slice(0, 4) : [];
  if (!onOpen || (!linked.length && !maybe.length)) return null;
  const write = (changed, text) => {
    const before = changed.map(({ id }) => all.find((other) => other.id === id));
    putItems(changed);
    offerUndo(text, () => putItems(before));
    rerender(changed.find(({ id }) => id === item.id) ?? item);
  };
  const nameOf = (other) => editionText(other, { withTitle: !sameName(other.meta.titre, item.meta.titre) }) || other.meta.titre;
  const row = (other, note, ...buttons) => {
    const face = coverImage(other, { className: 'strip-cover', loading: 'lazy' }) ?? plate('strip-cover', colorOf(other), spineTitle(other));
    return el('li', {}, el('button', { type: 'button', 'aria-label': `${describeItem(other)}, ${nameOf(other)}. ${note}`, onclick: () => onOpen(other.id) }, face,
      el('span', { 'aria-hidden': 'true' }, el('span', { className: 'drift-title' }, nameOf(other)), el('span', { className: 'drift-reason' }, note))),
    buttons.length ? el('div', { className: 'edition-answers' }, ...buttons) : '');
  };
  const small = (label, other, onclick) => el('button', { type: 'button', className: 'link', 'aria-label': `${label} : ${nameOf(other)}`, onclick }, label);
  const situation = (other) => [POSSESSION_LABELS[other.possession], other.lecture?.statut && statusLabelsFor(other)?.[other.lecture.statut]].filter(Boolean).join(', ');
  const why = { titre: isMusic(item) ? 'Même titre, même artiste' : 'Même titre, même auteurice', original: 'Même titre original' };
  return strate('record-editions', editionsTitle(item), linked.length ? countOf(linked.length, 'autre') : 'à confirmer',
    linked.length ? el('ul', { className: 'drift-list' }, ...linked.map((other) => row(other, situation(other),
      editable && linkedByYou(other) && other.oeuvre === item.oeuvre ? small('Séparer', other, () => write(unlinkEdition(all, other), 'Éditions séparées.')) : ''))) : '',
    maybe.length ? el('ul', { className: 'drift-list is-maybe' }, ...maybe.map(({ item: other, raison }) => row(other, `${item.type === 'jdr' && raison === 'titre' ? 'Même titre, même gamme ou auteurice' : why[raison]}. Est-ce la même œuvre\u00a0?`,
      small('Oui, la relier', other, () => write(linkEditions(all, item, other), 'Éditions reliées.')),
      small('Non', other, () => { leave(refusalKey(item, other), { id: item.id, texte: `autre édition : ${other.meta.titre}` }, item.meta.titre); rerender(item); })))) : '');
}

function readingBlock(item, rerender, { brief = false } = {}) {
  const statuses = statusChoicesFor(item); // S27 : à lire, à voir, à jouer ; rien pour la musique
  if (!statuses) return null;
  const activity = ACTIVITY_LABELS[activityOfType(item.type)];
  // Statut et états JdR sont personnels : modifiables même dans une bibliothèque en consultation.
  // Annulable quelques secondes (S20) : les dates de début et de fin reviennent avec le statut.
  const save = (next, text) => {
    saveReading(next);
    rerender(next, { justFinished: FINISHED.includes(next.lecture?.statut) && !FINISHED.includes(item.lecture?.statut) });
    offerUndo(text, () => saveReading(item));
  };
  const labelId = (name) => `${name}-${item.id}`;
  const current = item.lecture?.statut ?? null;
  const { debut, fin } = item.lecture ?? {};
  const dates = [debut && `commencé le ${formatDay(debut)}`, fin && `${endWord(item.type, current)} le ${formatDay(fin)}`]
    .filter(Boolean).join(', ');
  // S56 : une lecture terminée avant d'être cataloguée n'a pas de date ; elle ne compte dans le Bilan d'aucune année.
  const done = FINISHED.includes(current);
  const dated = !done || (fin && brief) ? '' : fin
    ? el('button', { type: 'button', className: 'link', onclick: () => save(dateReading(item, null), 'Date retirée.') }, 'Retirer la date')
    : el('button', { type: 'button', className: 'link', onclick: () => save(dateReading(item, today()), `${activity} : daté${activity === 'Visionnage' ? '' : 'e'} d'aujourd'hui.`) }, 'Dater d\'aujourd\'hui');
  // S60 : relire (revoir, rejouer) sans passer par « En cours » ; la date d'avant est gardée.
  const again = done && item.type !== 'jeu' && fin !== today()
    ? [dated ? ' · ' : '', el('button', { type: 'button', className: 'link', onclick: () => save(repeatReading(item, today()), `${AGAIN_WORDS[activityOfType(item.type)]} aujourd'hui.`) }, `${AGAIN_WORDS[activityOfType(item.type)]} aujourd'hui`)] : [];
  const undated = activityOfType(item.type) === 'lecture' ? 'Sans date, hors des Chiffres d\'une année.' : 'Sans date.';
  const reader = getLibraryReader();
  const block = el('div', { className: 'record-reading' },
    // « Lu », « En cours » se comprennent seuls ; nommé quand d'autres choix les entourent.
    el('p', { className: item.type === 'jdr' || sharedLibrary() || reader.id ? 'record-label' : 'visually-hidden', id: labelId('reading') }, activity, reader.id ? ` ${ofName(reader.nom)}` : scopeTag('personnel')),
    el('div', { className: 'choices segmented', role: 'group', 'aria-labelledby': labelId('reading') },
      ...Object.entries(statuses).map(([value, label]) => el('button', {
        type: 'button',
        'data-status': value,
        'aria-pressed': String(current === value),
        onclick: () => save(setReadingStatus(item, current === value ? null : value, today()),
          current === value ? `Statut « ${label} » retiré.` : `${activity} : ${label.toLowerCase()}.`),
      }, label))),
    playedToday(item, save),
    (dates || done) && !canTrack(item) ? el('p', { className: 'note reading-dates' }, dates ? `${dates.charAt(0).toUpperCase()}${dates.slice(1)}. ` : `${undated} `, dated, ...again) : '',
    progressBlock(item, save, dates && `${capitalize(dates)}.`),
    pastReadings(item, save));
  // S83 (F5) : en wishlist, lire ou jouer reste possible (lu à la médiathèque, joué chez un ami), mais replié.
  if (item.possession === 'wishlist') {
    const known = current ? `${activity} : ${statuses[current].toLowerCase()}` : `${activity}, déjà ?`;
    return folding(`wish-reading-${item.id}`, [el('span', { className: 'fold-summary' }, known)], block);
  }
  return block;
}

/**
 * S83 : bloc replié par un résumé (« À la table », lecture d'un souhait). Son état ouvert est gardé pour la visite,
 * car chaque geste redessine la fiche.
 */
const unfolded = new Set();
function folding(key, summary, ...content) {
  const details = el('details', { className: 'record-fold', open: unfolded.has(key) }, el('summary', {}, ...summary), ...content);
  details.addEventListener('toggle', () => (details.open ? unfolded.add(key) : unfolded.delete(key)));
  return details;
}

/**
 * La série ou la gamme du volume (S23, en bande depuis S47) : chaque volume ouvre sa fiche ; dans une série numérotée,
 * les tomes manquants ont leur place, à ajouter en wishlist d'un geste (annulable). Rien pour un volume seul.
 */
/**
 * Dériver (S93) : trois voisins au plus parmi ce que l'on a, chacun avec sa raison vraie, puis un volume « au hasard », dit tel
 * (le même toute la journée). told (S134) : ceux que « Ce qui le relie » montre déjà ; Dériver dit autre chose. Toucher un voisin ouvre sa fiche : on passe de proche en proche. Sans voisin vrai, rien.
 */
function driftBlock(item, { colorOf, onOpen, onMap }, told = []) {
  if (!onOpen) return null;
  const { voisins, hasard } = driftFrom(item, told.length ? getItems().filter(({ id }) => !told.includes(id)) : getItems(), dailyPick(item.id, localDay()));
  if (!voisins.length) return null;
  const entry = (other, reason) => {
    const face = coverImage(other, { className: 'strip-cover', loading: 'lazy' }) ?? plate('strip-cover', colorOf(other), spineTitle(other));
    return el('li', {}, el('button', { type: 'button', 'aria-label': `${describeItem(other)}. ${reason}`, onclick: () => onOpen(other.id) },
      face, el('span', { 'aria-hidden': 'true' }, el('span', { className: 'drift-title' }, other.meta.titre), el('span', { className: 'drift-reason' }, reason))));
  };
  // S99 (revue n° 5, P12) : de la fiche à la carte, où les mêmes voisins s'éclairent.
  const map = onMap && ['possede', 'emprunte'].includes(item.possession) ? el('button', { type: 'button', className: 'link', onclick: () => onMap(item.id) }, 'Voir dans l\'archipel') : '';
  const phone = phoneScreen.matches;
  return strate('record-drift', 'Dériver', phone && map ? map : 'parmi vos volumes',
    el('ul', { className: 'drift-list' },
      ...voisins.map(({ item: other, raison }) => entry(other, raison)),
      hasard ? entry(hasard, 'Au hasard, sans autre raison') : ''),
    !phone && map ? el('p', { className: 'strip-note' }, map) : '');
}

/** shown (S200) : les volumes que le rayon, en haut de la fiche, montre déjà ; la bande ne les répète pas. */
function companionsBlock(item, { colorOf, onOpen }, shown = new Set()) {
  const found = companions(getItems(), item);
  const gamme = item.type === 'jdr' && item.meta.gamme?.trim();
  const phone = phoneScreen.matches;
  // S55 : l'étendue de la gamme n'est dite que d'après une liste lue ; l'écran de la gamme la montre et la cherche.
  const extent = gamme ? rangeSentence(gamme) : '';
  const rangeNote = !gamme ? '' : phone && found ? (/^Étendue inconnue/.test(extent) ? '' : el('p', { className: 'note' }, extent))
    : el('div', { className: 'strip-note' }, el('p', {}, extent), el('a', { href: rangeHref(gamme) }, 'Voir la gamme'));
  if (!found) return gamme ? strate('record-companions', 'Dans la gamme', '', rangeNote) : null;
  const { kind, nom, entries, holdings } = found;
  const editable = canEditLibrary();
  const wish = (numbers) => {
    const ids = addItems(numbers.map((number) => wishlistTome(item, number, today())));
    offerUndoAdd(`${nom} : ${numbers.length > 1 ? `${numbers.length} tomes ajoutés` : `tome ${numbers[0]} ajouté`} en wishlist.`, ids);
  };
  const caption = (tome) => (kind === 'serie' && tome ? el('small', { 'aria-hidden': 'true' }, isMagazine(item) ? issueText(tome) : tomeNumber(tome) == null ? tome : `t. ${tomeNumber(tome)}`) : '');
  const place = ({ item: other, manquant }) => {
    if (manquant) {
      const face = el('span', { className: 'strip-cover strip-missing', 'aria-hidden': 'true' }, '?');
      return el('li', {}, editable
        ? el('button', { type: 'button', 'aria-label': `Ajouter le tome ${manquant} en wishlist`, title: 'Manquant : ajouter en wishlist', onclick: () => wish([manquant]) }, face, caption(manquant))
        : el('span', { role: 'img', 'aria-label': `Tome ${manquant} manquant` }, face, caption(manquant)));
    }
    const face = coverImage(other, { className: 'strip-cover', loading: 'lazy' })
      ?? plate('strip-cover', colorOf(other), sameName(other.meta.titre, nom) ? other.meta.sousTitre || other.meta.tome || other.meta.titre : spineTitle(other));
    face.style.setProperty('--ratio', coverRatio(other));
    if (/^\d+$/.test(face.textContent)) face.classList.add('is-number');
    const props = { 'data-possession': other.possession, title: describeItem(other) };
    return el('li', {}, other.id === item.id
      ? el('span', { ...props, role: 'img', 'aria-label': `Ce volume : ${describeItem(other)}`, className: 'is-current' }, face, caption(other.meta.tome))
      : el('button', { ...props, type: 'button', 'aria-label': describeItem(other), onclick: () => onOpen(other.id) }, face, caption(other.meta.tome)));
  };

  const owned = entries.filter(({ item: other }) => other?.possession === 'possede').length;
  const wished = entries.filter(({ item: other }) => other?.possession === 'wishlist').length;
  const awaited = entries.filter(({ item: other }) => isAwaited(other ?? {})).length;
  const side = [owned && countOf(owned, isMagazine(item) ? 'numéro' : kind === 'serie' ? 'tome' : 'volume'), wished && `${wished} en wishlist`, awaited && countOf(awaited, 'attendu')].filter(Boolean).join(', ');
  const missing = holdings?.manquants ?? [];
  const near = nearest(entries, item.id);
  const allAt = gamme && kind === 'gamme' ? rangeHref(gamme) : kind === 'serie' && seriesDocId(item) ? seriesHref(seriesDocId(item)) : null; // là où la suite entière se voit
  const told = Boolean(allAt) && near.every(({ item: other }) => !other || !['possede', 'emprunte'].includes(other.possession) || other.id === item.id || shown.has(other.id));
  // S200 : sur téléphone, une série numérotée tient sur une ligne : ses numéros, le tome ouvert en plein, ceux qui manquent en pointillé.
  const numbered = phone && kind === 'serie' && entries.length > 1 && entries.every(({ item: other, manquant }) => manquant || other.meta.tome);
  const number = ({ item: other, manquant }) => {
    const tome = manquant ?? other.meta.tome;
    const text = isMagazine(item) ? issueText(tome) : String(tomeNumber(tome) ?? tome);
    if (manquant) return el('li', {}, editable ? el('button', { type: 'button', className: 'is-missing', 'aria-label': `Tome ${text} manquant : ajouter en wishlist`, onclick: () => wish([manquant]) }, text)
      : el('span', { className: 'is-missing', role: 'img', 'aria-label': `Tome ${text} manquant` }, text));
    return el('li', {}, other.id === item.id ? el('span', { className: 'is-current', role: 'img', 'aria-label': `Ce volume : ${describeItem(other)}` }, text)
      : el('button', { type: 'button', 'data-possession': other.possession, 'aria-label': describeItem(other), onclick: () => onOpen(other.id) }, text));
  };
  if (numbered) {
    const lacks = missing.length ? `${side ? ', ' : ''}il manque ${missing.length > 3 ? `${missing.length} tomes` : `${missing.length > 1 ? 'les' : 'le'} ${formatNumbers(missing)}`}` : '';
    return strate('record-companions', isMagazine(item) ? 'Numéros' : 'Série', allAt ? el('a', { href: allAt }, `${side}${lacks}`) : `${side}${lacks}`,
      el('ul', { className: 'record-strip is-numbers' }, ...entries.map(number)),
      editable && missing.length > 1 ? el('button', { type: 'button', className: 'link', onclick: () => wish(missing) }, `Ajouter les ${missing.length} manquants en wishlist`) : '');
  }
  const strip = entries.length > 1 && !told ? el('ul', { className: 'record-strip' }, ...near.map(place)) : '';
  const allButton = !told && near.length < entries.length && !allAt ? el('button', { type: 'button', className: 'link', onclick: () => {
    strip.replaceChildren(...entries.map(place));
    allButton.remove();
    strip.querySelector('button')?.focus();
  } }, `Montrer les ${entries.length}`) : '';
  return strate('record-companions', isMagazine(item) ? 'Les autres numéros' : `Dans la ${kind === 'serie' ? 'série' : 'gamme'}`, phone && allAt ? el('a', { href: allAt }, side || 'Voir tout') : side,
    strip,
    allButton,
    missing.length ? el('div', { className: 'strip-note' },
      el('p', {}, `Il vous manque ${missing.length > 1 ? 'les tomes' : 'le tome'} ${formatNumbers(missing)}.`),
      editable ? el('button', { type: 'button', className: 'link', onclick: () => wish(missing) }, missing.length > 1 ? `Ajouter les ${missing.length} en wishlist` : 'Ajouter en wishlist') : '') : '',
    !phone && kind === 'serie' && seriesDocId(item) ? el('p', { className: 'strip-note' }, el('a', { href: seriesHref(seriesDocId(item)) }, isMagazine(item) ? 'Voir tous les numéros' : 'Voir l\'album')) : '', // S106
    rangeNote);
}

/**
 * Écoute d'un disque (S26) : gestes personnels, à la place du statut de lecture. Annulables.
 * « Préféré » se coche ou se décoche ; « Écouté aujourd'hui » date la dernière écoute.
 */
function listenBlock(item, rerender) {
  // S87 : un disque emprunté s'écoute aussi ; rendu, son histoire reste, sans le geste du jour.
  if (!isMusic(item) || !['possede', 'emprunte'].includes(item.possession)) return null;
  const here = item.possession === 'possede' || isAtHome(item);
  const save = (next, text) => {
    saveReading(next);
    rerender(next);
    offerUndo(text, () => saveReading(item));
  };
  const day = today();
  const labelId = `listen-${item.id}`;
  const favorite = item.ecoute?.prefere === true;
  const last = item.ecoute?.derniere;
  const days = listeningDays(item);
  return el('div', { className: 'record-listen' },
    el('p', { className: 'record-label', id: labelId }, getLibraryReader().id ? `Écoute ${ofName(getLibraryReader().nom)}` : 'Écoute', scopeTag('personnel')),
    el('div', { className: 'choices chips', role: 'group', 'aria-labelledby': labelId },
      el('button', {
        type: 'button',
        'aria-pressed': String(favorite),
        onclick: () => save(toggleFavorite(item), favorite ? 'Retiré des préférés.' : 'Ajouté aux préférés.'),
      }, icon(favorite ? 'hearted' : 'heart'), ' Préféré'),
      !here ? '' : el('button', {
        type: 'button',
        'aria-pressed': String(last === day),
        disabled: last === day,
        onclick: () => save(markListened(item, day), 'Écoute du jour notée.'),
      }, last === day ? 'Écouté aujourd\'hui' : 'Je l\'écoute aujourd\'hui')),
    last && last !== day ? el('p', { className: 'note' },
      `Dernière écoute le ${formatDay(last)}${listenedRecently(item, day) || item.possession !== 'possede' ? '' : ' : à ressortir ?'}`) : '',
    days.length > 1 ? historyList(`${countOf(days.length, 'jour')} d'écoute`, days.map((listened) => ({ // S60
      text: formatDay(listened), label: `écoute du ${formatDay(listened)}`, remove: () => save(removeListening(item, listened), 'Écoute retirée.'),
    }))) : '');
}

/**
 * Wishlist d'un autre membre : réserver discrètement le volume pour l'offrir. Le propriétaire de la bibliothèque
 * ne voit jamais les réservations (règles Firestore) ; les autres membres voient qu'il est déjà pris.
 */
function giftBlock(item, rerender) {
  if (item.possession !== 'wishlist') return null;
  const state = reservationState(getLibrary(), getUser()?.uid, getReservation(item.id));
  if (state === 'owner') return null;
  const act = (action) => () => {
    action(item.id);
    rerender(item);
  };
  const reservation = getReservation(item.id);
  const texts = {
    free: [`Envie de l'offrir ? Réservez-le : les autres membres le verront, pas ${getLibrary()?.profils?.[getLibrary()?.proprietaire]?.nom || 'la personne propriétaire'}.`, 'Je l\'offre', reserveGift],
    mine: [`Vous l'offrez (réservé le ${formatDay(reservation?.date)}).`, 'Annuler la réservation', cancelGift],
    taken: [`Déjà réservé par ${reservation?.nom} pour être offert.`, null, null],
  };
  const [text, label, action] = texts[state];
  return el('div', { className: 'record-gift' },
    el('p', { className: 'note' }, text),
    label ? el('button', { type: 'button', onclick: act(action) }, label) : '');
}

/**
 * Note (1 à 5 étoiles) et avis personnels : comme le statut de lecture, modifiables même en consultation.
 * S20 : proposés en clair une fois le volume lu ou abandonné (et pour la musique), repliés avant ;
 * juste après « Lu », une invitation et l'avis ouvert. La note s'efface par « Retirer la note », plus par l'étoile active.
 */
function reviewBlock(item, rerender, { justFinished = false } = {}) {
  const save = (next) => {
    saveReading(next);
    rerender(next);
  };
  const note = item.avis?.note ?? 0;
  const brief = phoneScreen.matches; // étoiles, « Retirer » et l'avis sur une seule ligne (S200)
  const stars = el('div', { className: 'choices stars', role: 'group', 'aria-label': 'Ma note' }, // nommé aussi replié
    ...[1, 2, 3, 4, 5].map((value) => el('button', {
      type: 'button',
      className: value <= note ? 'star on' : 'star',
      'aria-pressed': String(value === note),
      'aria-label': `${value} étoile${value > 1 ? 's' : ''}`,
      onclick: () => { if (value !== note) save(withReview(item, { note: value })); },
    }, icon(value <= note ? 'starred' : 'star'))),
    note ? el('button', { type: 'button', className: 'link', 'aria-label': 'Retirer la note', onclick: () => save(withReview(item, { note: null })) }, brief ? 'Retirer' : 'Retirer la note') : '');
  const id = `review-${item.id}`;
  const text = el('textarea', { id, rows: 3, maxLength: REVIEW_MAX, value: item.avis?.texte ?? '' });
  const form = el('form', { className: 'review-form' },
    el('label', { htmlFor: id }, getLibraryReader().id ? `Avis ${ofName(getLibraryReader().nom)}` : 'Mon avis (personnel)'), text,
    el('div', { className: 'actions' }, el('button', {}, 'Enregistrer l\'avis')));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    save(withReview(item, { texte: text.value }));
  });
  const review = el('details', { open: Boolean(item.avis?.texte) || justFinished },
    el('summary', {}, item.avis?.texte ? 'Mon avis' : brief ? 'Avis' : 'Écrire un avis'), form);
  const shown = justFinished || note || item.avis?.texte || isMusic(item) || FINISHED.includes(item.lecture?.statut);
  if (!shown) {
    return el('details', { className: 'record-review' }, el('summary', {}, 'Noter', scopeTag('personnel')), stars, review);
  }
  // Étoiles et avis sur une ligne (S47) ; le groupe reste nommé « Ma note » pour les lecteurs d'écran.
  return el('div', { className: 'record-review' },
    sharedLibrary() && !getLibraryReader().id ? el('p', { className: 'record-label' }, 'Ma note', scopeTag('personnel')) : '',
    justFinished ? el('p', { className: 'note' }, 'Terminé : une note, un mot pour s\'en souvenir ?') : '',
    stars,
    review);
}

/**
 * Emprunt à une médiathèque (S29) : chez moi → rendu, prolongé, acheté ; rendu → emprunté de nouveau.
 * En consultation, la ligne d'état seule.
 */
function borrowBlock(item, rerender) {
  if (item.possession !== 'emprunte' || !item.emprunt) return null;
  const { lieu, depuis, retour, rendu } = item.emprunt;
  const atHome = isAtHome(item);
  const late = atHome && retour && daysBetween(today(), retour) < 0;
  const text = atHome
    ? `Emprunté à « ${lieu} » le ${formatDay(depuis)}${retour ? `, ${dueText(daysBetween(today(), retour))} (${formatDay(retour)})` : ''}.`
    : `Emprunté à « ${lieu} »${depuis && depuis !== rendu ? ` du ${formatDay(depuis)}` : ''}, rendu le ${formatDay(rendu)}.`;
  const line = el('p', { className: `record-borrow-text${late ? ' late' : ''}` }, text);
  if (!canEditLibrary()) return el('div', { className: 'record-borrow' }, line);
  const act = (next, message) => () => {
    saveItem(next);
    rerender(next);
    offerUndo(message, () => saveItem(item));
  };
  const buttons = atHome ? [
    // S34 (revue n° 2, R15) : « Rendu » accentué une fois le livre lu (ou un disque), ou à trois jours du retour ;
    // avant, la suite probable est de le lire : bouton simple.
    el('button', {
      type: 'button',
      className: item.lecture?.statut === 'lu' || !item.lecture || (retour && daysBetween(today(), retour) <= DUE_SOON_DAYS) ? 'primary' : '',
      onclick: act(giveBackBorrowed(item, today()), `Rendu à « ${lieu} ».`),
    }, 'Rendu'),
    el('button', { type: 'button', onclick: () => act(extendBorrow(item, today()), 'Emprunt prolongé de trois semaines.')() }, 'Prolonger'),
    el('button', { type: 'button', onclick: act(markBought(item, today()), 'Passé dans la bibliothèque.') }, 'Je l\'ai acheté'),
  ] : [
    el('button', { type: 'button', onclick: () => act(borrow(item, { lieu }, today()), `Emprunté de nouveau à « ${lieu} ».`)() }, 'Emprunté de nouveau'),
    el('button', { type: 'button', onclick: act(markBought(item, today()), 'Passé dans la bibliothèque.') }, 'Je l\'ai acheté'),
  ];
  return el('div', { className: 'record-borrow' }, line, el('div', { className: 'actions' }, ...buttons));
}

/**
 * Commande en attente (S57) : ce qu'on attend, d'où et pour quand ; « C'est arrivé », pour ce volume et les autres objets
 * cochés de la même campagne. En consultation, les lignes d'état seules.
 */
function orderBlock(item, rerender) {
  if (!isAwaited(item)) return item.commande && canEditLibrary() ? arrivedLot(item, rerender) : null;
  const { campagne, lien, montant, commandeLe } = item.commande ?? {};
  const members = campaignMembers(getItems(), item);
  const others = members.filter((other) => other.id !== item.id);
  const waiting = others.filter(isAwaited);
  const site = lien && (siteOf(lien) ?? 'la page');
  const facts = [
    commandeLe && `Commandé le ${formatDay(commandeLe)}`,
    montant != null && `${money(montant, 'EUR')}${members.length > 1 ? ` pour ${members.length} objets` : ''}`,
  ].filter(Boolean).join(' · ');
  const lines = [
    el('p', { className: `record-order-when${isLate(item, today()) ? ' late' : ''}` }, capitalize(deliveryText(item, today())) || 'Pas encore arrivé'),
    campagne || lien ? el('p', {}, campagne ?? '', campagne && lien ? ' · ' : '',
      lien ? el('a', { href: lien, target: '_blank', rel: 'noopener noreferrer' }, site) : '') : '',
    facts ? el('p', { className: 'note' }, `${facts}.`) : '',
  ];
  if (!canEditLibrary()) return el('div', { className: 'record-order' }, ...lines);

  const arrived = new Set();
  const button = el('button', {
    type: 'button',
    className: 'primary',
    onclick: () => {
      const before = [item, ...waiting.filter(({ id }) => arrived.has(id))];
      const after = before.map((entry) => receiveOrder(entry, today(), { alone: members.length < 2 }));
      putItems(after);
      rerender(after[0]);
      offerUndo(before.length > 1 ? `${before.length} objets arrivés, dans la bibliothèque.` : 'Arrivé, dans la bibliothèque.', () => putItems(before));
    },
  });
  const label = () => { button.textContent = arrived.size ? `C'est arrivé (${arrived.size + 1} objets)` : 'C\'est arrivé'; };
  label();
  const checklist = waiting.length ? el('fieldset', { className: 'order-members' },
    el('legend', {}, `Dans la même ${isSubscription(item.commande) ? 'souscription' : 'commande'}, arrivé aussi ?`),
    ...waiting.map((other) => {
      const box = el('input', { type: 'checkbox', id: `arrived-${other.id}` });
      box.addEventListener('change', () => { arrived[box.checked ? 'add' : 'delete'](other.id); label(); });
      return el('div', { className: 'check' }, box, el('label', { htmlFor: box.id }, [other.meta.titre, tomeText(other.meta, other.type), other.meta.sousTitre].filter(Boolean).join(', ')));
    })) : '';

  const fields = orderFields(`order-${item.id}`, item.commande ?? {}, { campaigns: knownCampaigns(getItems()), today: today() });
  const error = el('p', { className: 'note', role: 'status' });
  const form = el('form', {}, fields.node,
    waiting.length ? el('p', { className: 'note' }, `Lien, montant et dates valent pour tous les objets de la même ${isSubscription(item.commande) ? 'souscription' : 'commande'}.`) : '',
    el('div', { className: 'actions' }, el('button', {}, 'Enregistrer')), error);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      const next = placeOrder(item, fields.read(), today());
      // Campagne renommée : les autres suivent ; volume déplacé dans une autre campagne : il en prend les informations.
      const changed = alignCampaign([...new Map([...others, ...campaignMembers(getItems().filter(({ id }) => id !== item.id), next)].map((other) => [other.id, other])).values()], next.commande);
      const before = getItems().filter(({ id }) => id === item.id || changed.some((other) => other.id === id));
      putItems([next, ...changed]);
      rerender(next);
      offerUndo(isSubscription(next.commande) ? 'Souscription modifiée.' : 'Commande modifiée.', () => putItems(before));
    } catch (problem) {
      error.textContent = problem.message;
    }
  });
  // S83 (F4) : le bouton avant la liste des autres objets de la campagne, qui peut être longue.
  return el('div', { className: 'record-order' }, ...lines, el('div', { className: 'actions' }, button), checklist, others.length ? '' : lotBlock(item, rerender),
    el('details', {}, el('summary', {}, `Modifier la ${isSubscription(item.commande) ? 'souscription' : 'commande'}`), form));
}

/** S179 : un lot noté comme un seul objet, éclaté en volumes. Les contreparties se lisent sur la page de la campagne, sur demande. */
function lotBlock(item, rerender) {
  const { lien, campagne } = item.commande;
  const problem = el('p', { className: 'add-problem', role: 'alert', hidden: true });
  const say = (text = '') => { problem.textContent = text; problem.hidden = !text; };
  const make = el('button', { type: 'button', className: 'primary', hidden: true, onclick: () => {
    try {
      const { premier, autres } = splitLot(montant != null && item.commande.montant == null ? { ...item, commande: { ...item.commande, montant } } : item, lot.read(), { commun: lot.commun(), date: today() });
      putItems([premier]);
      const ids = addItems(autres);
      rerender(premier);
      offerUndoAdd(`${autres.length + 1} volumes notés dans « ${premier.commande.campagne} ».`, ids, () => { putItems([item]); rerender(item); });
    } catch (error) { say(error.message); }
  } });
  let montant = null; // celui de la contrepartie choisie, si la souscription n'en avait pas
  const lot = lotEditor(`lot-${item.id}`, {
    onLot: (chosen) => { montant = chosen.montant; },
    campagne: () => campagne ?? item.meta.titre, commun: item.meta.gamme ?? item.meta.serie ?? '',
    onChange: (count) => { make.hidden = count < 2; make.textContent = `Créer les ${count} fiches`; },
  });
  const readable = lien && getRelay() && isCampaignPage(lien) && campaignTarget(lien);
  const read = readable ? el('button', { type: 'button', onclick: async () => {
    read.disabled = true;
    say();
    try {
      const { lots = [] } = await readCampaign(lien, getRelay());
      lot.setLots(lots);
      if (lots.length) read.remove();
      else say('Cette page ne détaille pas ses contreparties : collez le contenu du lot.');
    } catch (error) { say(`${error.message}. Collez le contenu du lot.`); }
    read.disabled = false;
  } }, 'Lire les contreparties de la campagne') : '';
  return el('details', { className: 'lot-details' }, el('summary', {}, 'C\'est un lot de plusieurs volumes'), read, lot.node,
    el('p', { className: 'note' }, 'Cette fiche devient le premier volume et garde ses notes ; les autres ont la même souscription. Le montant n\'est compté qu\'une fois.'), problem, make);
}
/** Le lot est arrivé : l'éclater encore, ou partager son montant entre ses volumes. */
function arrivedLot(item, rerender) {
  const members = campaignMembers(getItems(), item);
  if (members.length < 2) return isSubscription(item.commande) ? el('div', { className: 'record-order' }, lotBlock(item, rerender)) : null;
  const shared = sharePrice(members);
  if (!shared.length) return null;
  const montant = members.find(({ commande }) => commande.montant != null).commande.montant;
  const printed = shared.every(({ meta }) => meta.prixInitial?.montant > 0);
  return el('div', { className: 'record-order' },
    el('p', {}, `${money(montant, 'EUR')} pour ${members.length} objets.`),
    el('div', { className: 'actions' }, el('button', { type: 'button', onclick: () => {
      const before = members.filter(({ id }) => shared.some((other) => other.id === id));
      putItems(shared);
      rerender(shared.find(({ id }) => id === item.id) ?? item);
      offerUndo('Prix réparti entre les volumes du lot.', () => { putItems(before); rerender(getItem(item.id) ?? item); });
    } }, 'Répartir ce prix entre eux')),
    el('p', { className: 'note' }, printed ? 'En proportion de leur prix imprimé.' : 'En parts égales : corrigez ensuite si vous le voulez.'));
}

/** Wishlist : « Je l'ai acheté » passe le volume dans la bibliothèque, avec la date et le prix payé facultatif. */
function wishlistBlock(item, rerender) {
  if (item.possession !== 'wishlist') return null;
  const souhait = item.souhait ?? {};
  const save = (changes, text) => {
    const next = withWish(item, changes);
    saveItem(next);
    rerender(next);
    offerUndo(text, () => saveItem(item));
  };
  const labelId = `wish-${item.id}`;
  // Envie (S25) : un geste, annulable ; toucher l'envie active la retire.
  const envie = el('div', { className: 'choices segmented', role: 'group', 'aria-labelledby': labelId },
    ...Object.entries(WISH_LABELS).map(([value, label]) => el('button', {
      type: 'button',
      'aria-pressed': String(souhait.envie === Number(value)),
      onclick: () => save({ envie: souhait.envie === Number(value) ? null : value },
        souhait.envie === Number(value) ? 'Envie retirée.' : `Envie : ${label.toLowerCase()}.`),
    }, label)));

  const targetId = `target-${item.id}`;
  const linkId = `seen-${item.id}`;
  const target = el('input', { id: targetId, inputMode: 'decimal', autocomplete: 'off', value: souhait.prixVise ?? '', placeholder: 'facultatif' });
  const link = el('input', { id: linkId, type: 'url', inputMode: 'url', autocomplete: 'off', value: souhait.lien ?? '', placeholder: 'https://…' });
  const wishError = el('p', { className: 'note', role: 'status' });
  const wishForm = el('form', { className: 'wish-form' },
    el('div', { className: 'field-row' }, el('label', { htmlFor: targetId }, 'Prix visé (€)'), target),
    el('div', { className: 'field-row' }, el('label', { htmlFor: linkId }, 'Vu chez'), link),
    el('div', { className: 'actions' }, el('button', {}, 'Enregistrer')),
    wishError);
  wishForm.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      save({ prixVise: target.value, lien: link.value }, 'Prix visé et lien enregistrés.');
    } catch (problem) {
      wishError.textContent = problem.message;
    }
  });
  const known = [souhait.prixVise != null && `prix visé ${souhait.prixVise.toLocaleString('fr')} €`].filter(Boolean);
  const more = el('details', {},
    el('summary', {}, known.length || souhait.lien ? 'Prix visé, vu chez…' : 'Ajouter un prix visé, un lien'),
    wishForm);

  const id = `bought-${item.id}`;
  const price = el('input', { id, inputMode: 'decimal', autocomplete: 'off', placeholder: 'facultatif' });
  const error = el('p', { className: 'note', role: 'status' });
  const form = el('form', { className: 'record-bought' },
    el('div', { className: 'field-row' },
      el('label', { htmlFor: id }, 'Prix payé (€)'), price,
      el('button', { className: 'primary' }, 'Je l\'ai acheté'),
      el('button', { type: 'button', onclick: () => ordered() }, 'Commandé, pas arrivé')),
    error);
  // S57 : payé, pas encore reçu ; le lien « vu chez » et le prix saisi deviennent ceux de la commande.
  const ordered = () => {
    try {
      const next = placeOrder(item, { lien: souhait.lien, montant: price.value }, today());
      saveItem(next);
      rerender(next);
      offerUndo('Passé de la wishlist aux attendus.', () => saveItem(item));
    } catch (problem) {
      error.textContent = problem.message;
    }
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = price.value.trim().replace(',', '.').replace(/\s*€$/, '');
    try {
      const next = markBought(item, today(), text ? Number(text) : null);
      saveItem(next);
      rerender(next);
      offerUndo('Passé de la wishlist à la bibliothèque.', () => saveItem(item));
    } catch (problem) {
      error.textContent = problem.message;
    }
  });
  return el('div', { className: 'record-wish' },
    el('p', { className: 'visually-hidden', id: labelId }, 'Envie'),
    envie,
    known.length || souhait.lien ? el('p', { className: 'note' },
      known.join(''), known.length && souhait.lien ? ' · ' : '',
      souhait.lien ? el('a', { href: souhait.lien, target: '_blank', rel: 'noopener noreferrer' }, `vu chez ${siteOf(souhait.lien) ?? 'ce site'}`) : '') : '',
    more,
    form);
}

const money = (amount, currency) => amount.toLocaleString('fr', { style: 'currency', currency });

/**
 * Cote indicative des disques (Discogs) : relevée à la demande, affichée seulement avec son comparable
 * sourcé (lien, date, prix). Un prix demandé n'est pas un prix de vente.
 */
function estimationBlock(item, rerender) {
  if (!isMusic(item)) return null;
  const keys = currentKeys();
  const status = el('p', { className: 'note', role: 'status' });
  const block = strate('record-estimation', 'Cote', '');
  const estimation = item.estimation?.methode === 'discogs' ? item.estimation : null;
  const comparable = estimation?.comparables?.find(({ url, prix, date }) => url && prix != null && date);

  if (comparable) {
    block.append(el('p', {},
      el('strong', {}, `Cote indicative : à partir de ${money(estimation.min, estimation.devise)}`),
      ` (${estimation.enVente} en vente sur `,
      el('a', { href: comparable.url, target: '_blank', rel: 'noopener noreferrer' }, 'Discogs'),
      `, relevé le ${formatDay(comparable.date)}).`),
    el('p', { className: 'note' }, 'Prix le plus bas demandé à la vente, pas un prix de vente constaté.'));
    // Suivi des cotes (S19) : évolution depuis le premier relevé, historique dépliable.
    const history = item.coteHistorique ?? [];
    const trend = quoteTrend(history);
    if (trend) {
      const sign = trend.ecart > 0 ? '+' : '';
      block.append(el('p', {}, `Depuis le ${formatDay(trend.first.date)} : ${sign}${money(trend.ecart, trend.last.devise)}${trend.pourcent != null ? ` (${sign}${trend.pourcent.toLocaleString('fr')} %)` : ''}.`));
    }
    if (history.length > 1) {
      block.append(el('details', {}, el('summary', {}, `Historique de la cote (${history.length} relevés)`),
        el('ol', { className: 'record-list' }, ...history.toReversed().map(({ date, prix, devise, enVente }) => el('li', {},
          `${formatDay(date)} : ${money(prix, devise)}${enVente != null ? `, ${enVente} en vente` : ''}`)))));
    }
  }
  if (!keys.discogs) {
    block.append(el('p', { className: 'note' }, 'Saisissez un jeton Discogs dans ', el('a', { href: '#/reglages?ouvrir=avance' }, 'Menu → Avancé'), ' pour relever la cote.'));
    return block;
  }
  const button = el('button', { type: 'button' }, comparable ? 'Actualiser la cote' : 'Relever la cote Discogs');
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Interrogation de Discogs…';
    try {
      const { item: next, quoted } = await refreshQuote(item, keys, today());
      if (!quoted) {
        status.textContent = 'Aucun exemplaire de ce pressage n\'est en vente sur Discogs : pas de cote.';
        if (next !== item) saveItem(next);
        button.disabled = false;
        return;
      }
      saveItem(next);
      rerender(next);
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });
  block.append(el('div', { className: 'actions' }, button), status);
  return block;
}

const plainMoney = (amount) => amount.toLocaleString('fr', { maximumFractionDigits: 2 });

/**
 * Valeur des livres, BD, comics et JdR : annonces relevées à la main (adresse, prix, date), aucune lecture
 * automatique des sites. Sans annonce sourcée, rien n'est affiché (CLAUDE.md).
 */
function manualEstimationBlock(item, rerender) {
  if (isMusic(item)) return null;
  const estimation = item.estimation?.methode === 'discogs' ? null : item.estimation;
  // S26 (revue UX U7) : proposée seulement pour un volume de valeur (prix, rareté, ancienneté) ou déjà estimé.
  if (!estimation?.comparables?.length && !valueReason(item)) return null;
  const comparables = estimation?.comparables ?? [];
  const status = el('p', { className: 'note', role: 'status' });
  const save = (next) => {
    saveItem(next);
    rerender(next);
  };

  const summary = [];
  if (comparables.length) {
    const sold = comparables.filter(({ vendu }) => vendu).length;
    const asked = comparables.length - sold;
    const range = estimation.min === estimation.max
      ? `${money(estimation.min, estimation.devise)}`
      : `${money(estimation.min, estimation.devise)} à ${money(estimation.max, estimation.devise)}`;
    const kinds = [sold && `${sold} vente${sold > 1 ? 's' : ''} constatée${sold > 1 ? 's' : ''}`,
      asked && `${asked} prix demandé${asked > 1 ? 's' : ''}`].filter(Boolean).join(', ');
    summary.push(el('p', {}, el('strong', {}, `Estimation : ${range}`), ` (${kinds}).`));
    if (!sold) summary.push(el('p', { className: 'note' }, 'Prix demandés à la vente, pas des ventes constatées.'));
    summary.push(el('ul', { className: 'comparables' }, ...comparables.map((entry) => el('li', {},
      el('a', { href: entry.url, target: '_blank', rel: 'noopener noreferrer' }, entry.source ?? 'annonce'),
      ` — ${money(entry.prix, 'EUR')}${entry.vendu ? ' (vendu)' : ''}${entry.etat ? `, ${entry.etat}` : ''}, relevé le ${formatDay(entry.date)} `,
      el('button', {
        type: 'button',
        className: 'link',
        'aria-label': `Retirer l'annonce ${entry.source ?? ''} à ${plainMoney(entry.prix)} €`,
        onclick: () => save(removeComparable(item, entry.url, today())),
      }, 'Retirer')))));
  }

  const id = `estimate-${item.id}`;
  const url = el('input', { id: `${id}-url`, type: 'url', inputMode: 'url', placeholder: 'https://…', autocomplete: 'off', required: true });
  const price = el('input', { id: `${id}-price`, inputMode: 'decimal', placeholder: 'ex. 18', autocomplete: 'off', required: true });
  const condition = el('input', { id: `${id}-state`, placeholder: 'Très bon, bon, usé…', autocomplete: 'off' });
  const sold = el('input', { type: 'checkbox', id: `${id}-sold` });
  const form = el('form', { className: 'estimate-form' },
    el('div', { className: 'field' }, el('label', { htmlFor: url.id }, 'Adresse de l\'annonce'), url),
    el('div', { className: 'edit-grid' },
      el('div', { className: 'field' }, el('label', { htmlFor: price.id }, 'Prix (€)'), price),
      el('div', { className: 'field' }, el('label', { htmlFor: condition.id }, 'État (facultatif)'), condition)),
    el('div', { className: 'check' }, sold, el('label', { htmlFor: sold.id }, 'Objet vendu (prix de vente constaté)')),
    el('div', { className: 'actions' }, el('button', { className: 'primary' }, 'Noter cette annonce')));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      save(addComparable(item, { url: url.value, prix: price.value, etat: condition.value, vendu: sold.checked }, today()));
    } catch (problem) {
      status.textContent = problem.message;
    }
  });

  return strate('record-estimation', 'Valeur', '',
    ...summary,
    el('details', {},
      el('summary', {}, comparables.length ? 'Relever une autre annonce' : 'Estimer la valeur'),
      el('p', { className: 'note' }, 'Cherchez des annonces comparables (nouvel onglet), puis notez celles qui correspondent à votre exemplaire :'),
      el('ul', { className: 'search-links' }, ...searchLinks(item).map(({ label, url: href, note }) => el('li', {},
        el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label), note ? el('span', { className: 'note' }, ` (${note})`) : ''))),
      form,
      status));
}

/**
 * Compléter depuis la page d'un site (S153). GRoG : la page s'ouvre, le favori l'envoie ici ; sans adresse, sa recherche s'ouvre d'abord.
 * Philibert et Black Book : la page gardée est relue par le relais.
 */
function pageBlock(item, rerender) {
  const shop = getRelay() ? shopPageOf(item) : null;
  const grog = !shop && (isGrogPage(item.ids?.pageUrl) ? item.ids.pageUrl : item.type === 'jdr' && `https://www.legrog.org/recherche?q=${encodeURIComponent(item.meta.titre)}`);
  if (!canEditLibrary() || (!shop && !grog)) return '';
  const status = el('p', { className: 'note', role: 'status' }, pageRead?.id === item.id ? pageRead.texte : '');
  const site = shop ? siteLabelOf(shop) : 'le GRoG';
  const button = el('button', { type: 'button' }, shop ? `Relire la page ${site}` : `Compléter depuis ${site}`);
  const show = (next, texte) => {
    pageRead = { id: item.id, texte };
    if (status.isConnected) rerender(next);
  };
  button.addEventListener('click', async () => {
    if (!shop) {
      const blocked = openPageFor(item, grog, (next) => show(next, `Page du GRoG lue : ${gainText(item, next)}.`));
      status.textContent = blocked ?? (isGrogPage(item.ids?.pageUrl) ? 'Dans l\'onglet ouvert, cliquez sur le favori « Copier la fiche » : cette fiche se complète.' : 'Dans l\'onglet ouvert, allez sur la page de l\'ouvrage, puis cliquez sur le favori « Copier la fiche ».');
      return;
    }
    button.disabled = true;
    status.textContent = 'Lecture de la page…';
    try {
      const [page] = await fromUrl(shop, getRelay());
      if (!speaksOf(item, page, page.fields.ids?.pageUrl, { loose: true })) throw new Error(`La page parle maintenant de « ${page.fields.meta.titre} » : rien n'a été changé`);
      const next = readInto(item, page, today(), { refused: refusedFor(getUpkeep(), item.id) });
      saveItem(next);
      show(next, `Page relue : ${gainText(item, next)}.`);
    } catch (error) {
      status.textContent = `${error.message}.`;
      button.disabled = false;
    }
  });
  return el('div', { className: 'record-page' }, button, status);
}
let pageRead = null; // { id, texte } : la phrase survit au redessin de la fiche

/**
 * Liens vers le GRoG, RPGGeek ou la Bédéthèque et univers proposé, d'après Wikidata, chargés après l'affichage.
 * En attendant (ou sans réponse), un JdR garde le lien de recherche du GRoG. Retourne { links, proposal }.
 */
function worksBlocks(item, rerender) {
  const links = el('span', { className: 'record-links' });
  const proposal = el('div', { className: 'record-proposal' });
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
  // S35 : un jeu reconnu par Wikidata garde son identifiant BoardGameGeek (P2339) : lien direct vers sa fiche.
  if (item.ids?.bggId) links.append(link(`https://boardgamegeek.com/boardgame/${encodeURIComponent(item.ids.bggId)}`, 'Voir sur BoardGameGeek'));
  if (!wikidataHandles.includes(item.type)) return { links, proposal };
  if (item.type === 'jdr') links.append(link(`https://www.legrog.org/recherche?q=${encodeURIComponent(item.meta.gamme || item.meta.titre)}`, 'Chercher sur le GRoG'));

  findForItem(item).then((work) => {
    if (!work || !links.isConnected) return;
    links.replaceChildren(...work.links.map(({ label, url }) => link(url, `Voir sur ${label === 'GRoG' ? 'le GRoG' : label === 'Bédéthèque' ? 'la Bédéthèque' : label}`)));
    if (item.univers || !canEditLibrary() || !work.univers.length) return;
    proposal.replaceChildren(
      el('p', { className: 'note' }, `Univers proposé par Wikidata (« ${work.label ?? work.query} ») :`),
      ...work.univers.slice(0, 3).map((valeur) => el('button', {
        type: 'button',
        onclick: () => {
          const next = withDeducedUniverse(item, valeur, { source: 'wikidata', id: work.wikidata }, today());
          saveItem(next);
          rerender(next);
        },
      }, valeur)));
  }).catch(() => {}); // Wikidata injoignable : le lien de recherche reste, rien d'autre à signaler
  return { links, proposal };
}

/**
 * S44 (revue UX n° 6, C7) : la fiche se redessine à chaque geste, et le bouton pressé disparaissait avec le focus ; au
 * clavier, il fallait repartir du haut de la page. Le bouton de même nom, dans le même groupe, le reprend ; à défaut
 * (« Enregistrer », « Rendu »…), le titre de la fiche.
 */
// Le texte sans ses parties décoratives (aria-hidden) : cœur vide ou plein, « Préféré » sont le même bouton.
const spokenText = (node) => [...node.childNodes].filter((child) => !child.getAttribute?.('aria-hidden')).map((child) => child.textContent).join('').trim();
const controlKey = (node) => `${node.closest('[role="group"]')?.getAttribute('aria-labelledby') ?? ''}|${node.getAttribute('aria-label') ?? spokenText(node)}`;
function keepFocus(root) {
  const focused = document.activeElement;
  if (focused === root || !root.contains(focused)) return () => {};
  const key = controlKey(focused);
  return () => {
    const same = [...root.querySelectorAll('button, a, summary')].find((node) => controlKey(node) === key);
    (same ?? root.querySelector('h2')).focus({ preventScroll: true });
  };
}

/**
 * S45 : volume précédent et suivant, dans l'ordre de l'écran (glisser la fiche à gauche ou à droite fait de même, ainsi
 * que les flèches du clavier). steps : { previous, next, go(direction) } ; previous et next : titre, ou null.
 */
function stepButtons(steps) {
  if (!steps || (!steps.previous && !steps.next)) return '';
  const button = (direction, label, title, mark) => el('button', {
    type: 'button',
    className: 'record-step',
    'aria-label': label,
    title: title ? `${label} : ${title}` : label,
    disabled: !title,
    onclick: () => steps.go(direction),
  }, mark);
  return el('div', { className: 'record-steps' },
    button(-1, 'Volume précédent', steps.previous, icon('previous')),
    button(1, 'Volume suivant', steps.next, icon('next')));
}

/** Remplit le panneau root avec la fiche de l'item. */
/**
 * S83 (F4) : le PDF sous le titre, toujours visible. Avec un lien : « Ouvrir le PDF ». Support PDF sans lien : « Relier le
 * PDF » ouvre le seul champ du lien (avant : Modifier, puis chercher le champ dans le formulaire).
 */
function pdfLead(item, rerender, editable) {
  const { pdf, supports } = item;
  if (pdf?.lien) {
    return el('p', { className: 'record-lead' }, el('a', {
      className: item.possession === 'possede' ? 'button primary' : 'button',
      href: pdf.lien, target: '_blank', rel: 'noopener noreferrer', title: pdf.service ?? '',
    }, 'Ouvrir le PDF'));
  }
  if (!editable || !supports?.includes('pdf')) return '';
  const lead = el('div', { className: 'record-lead' });
  const show = () => lead.replaceChildren(el('button', { type: 'button', className: 'link', onclick: openForm }, 'Relier le PDF'));
  function openForm() {
    const id = `pdf-link-${item.id}`;
    const input = el('input', { id, type: 'url', inputMode: 'url', autocomplete: 'off', required: true, placeholder: 'https://…' });
    const form = el('form', { className: 'pdf-form' },
      el('label', { htmlFor: id }, 'Lien de partage du PDF (Drive, Nextcloud, Dropbox…)'),
      el('div', { className: 'field-row' }, input, el('button', { className: 'primary' }, 'Relier'),
        el('button', { type: 'button', onclick: () => { show(); lead.querySelector('button').focus(); } }, 'Annuler')));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const link = input.value.trim();
      const next = attachPdf(item, { link, service: cloudService(link) });
      saveItem(next);
      rerender(next);
      offerUndo('PDF relié.', () => saveItem(item));
    });
    lead.replaceChildren(form);
    input.focus();
  }
  show();
  return lead;
}

/**
 * S200 : sur téléphone, ce que l'on consulte rarement tient en lignes repliées, au bas de la page : la notice, l'histoire de l'exemplaire (ex-libris,
 * mains, dates, prêts), les sources, la valeur, ce qui complète ou partage la fiche.
 */
function moreBlock(item, rerender, { editable, noticeFold, trust, values, tools }) {
  const pages = pagesOf(item, rerender);
  const undate = item.lecture?.fin && !canTrack(item) && statusChoicesFor(item) ? el('p', {}, el('button', { type: 'button', className: 'link', onclick: () => {
    const next = dateReading(item, null);
    saveReading(next);
    rerender(next);
    offerUndo('Date retirée.', () => saveReading(item));
  } }, 'Retirer la date de fin')) : '';
  const past = loanHistory(item) ?? '';
  const line = (key, title, note, ...content) => (content.some(Boolean)
    ? folding(`${key}-${item.id}`, [el('span', {}, title), note ? el('span', { className: 'fold-summary' }, note) : ''], ...content) : '');
  const { vignette, manuel } = item;
  const came = manuel?.dateAchat ? `acheté le ${formatDay(manuel.dateAchat)}` : manuel?.arrivee ? `arrivé ${arrivalText(manuel.arrivee)}` : vignette ? 'ex-libris apposé' : '';
  return el('section', { className: 'record-part record-more' },
    noticeFold,
    line('histoire', 'Son histoire', came, pages, undate, past),
    trust,
    line('valeur', 'Valeur', '', ...values),
    line('outils', editable ? 'Compléter, partager' : 'Partager', '', ...tools));
}

/** S91 : « Ex-libris » et la fiche de dates, côte à côte sur grand écran ; rien s'il n'y a ni l'un ni l'autre. */
function pagesOf(item, rerender) {
  const pages = [handsCard(item, rerender), stampCard(item)].filter(Boolean);
  return pages.length ? el('div', { className: 'record-pages' }, ...pages) : '';
}

/** S191 : l'adresse de la fiche, à garder ou à donner. Elle ne s'ouvre que pour qui a déjà accès à la bibliothèque. */
function addressButton(item) {
  const status = el('span', { className: 'note', role: 'status' });
  const url = new URL(volumeHref(item.id), location.href).href;
  return el('p', { className: 'record-address' }, el('button', {
    type: 'button', className: 'link',
    onclick: async () => {
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = ' Adresse copiée : elle s\'ouvre pour les membres de cette bibliothèque.';
      } catch {
        status.textContent = ` ${url}`; // copie refusée par le navigateur : à recopier
      }
    },
  }, 'Copier l\'adresse de la fiche'), status);
}

/** Vos notes (S116), puis le résumé d'une source (S187) : quelques lignes, la suite repliée, et d'où il vient. */
/** apart (S200) : sur téléphone, les résumés des autres sources vont avec ce qui complète la fiche. */
function notesBlock(item, rerender, apart = null) {
  const notes = ownNotes(item);
  const resume = resumeOf(item);
  const { source, retouched } = resumeSource(item);
  // S190 : voir les résumés des autres sources, et choisir.
  const choice = canEditLibrary() && printed(item.type) && item.type !== 'magazine' ? summaryChoice(item, {
    has: Boolean(resume), textOf: longText,
    onChoose: (found) => {
      const next = chooseSummary(item, found, today());
      saveItem(next);
      rerender(next);
      offerUndo('Résumé gardé.', () => saveItem(item));
    },
  }) : '';
  const away = Boolean(apart && choice);
  if (away) apart.append(choice);
  const parts = [
    notes && strate('record-notes', ['Notes', scopeTag('commun')], '', longText(notes, `notes-${item.id}`)),
    (resume || (choice && !away)) && strate('record-notes', ['Résumé', scopeTag('commun')],
      source && resume ? ['d\'après ', source.lien ? el('a', { href: source.lien, target: '_blank', rel: 'noopener noreferrer' }, sourceLabel(source.nom)) : sourceLabel(source.nom), retouched ? ', retouché par vous' : ''] : '',
      resume ? longText(resume, `resume-${item.id}`) : '', away ? '' : choice),
  ].filter(Boolean);
  return parts.length > 1 ? el('div', {}, ...parts) : parts[0] ?? '';
}

/** « Traduit par Jean Bonnefoy » : un seul rôle, le plus proche du texte ; les autres sont dans la notice. */
function othersLine(item, prefix = 'Traduit par ') {
  const translated = othersOf(item).find(({ role }) => role === 'traducteur');
  return translated ? el('span', {}, prefix, indexed('personne', translated.noms, item)) : null;
}

/** S157 : au mur du Cabinet, les boutons de statut passent sous le titre ; ceux d'un souhait restent repliés dans la page. */
function statusesOf(reading) {
  if (!reading.matches('.record-reading')) return '';
  const buttons = reading.querySelector(':scope > .choices.segmented');
  buttons.remove();
  if (!getLibraryReader().id) reading.firstChild.className = 'visually-hidden'; // il nomme encore les boutons
  return buttons;
}

/** Ce qui se règle une fois la fiche en page : la largeur des rangées, l'endroit où chaque bande s'ouvre. */
export function settleRecord(root) {
  root.querySelectorAll('page' in root.dataset ? '.scene.is-near' : '.scene').forEach(trimScene); // au téléphone, les rangées du bas défilent
  // La bande s'ouvre sur ce volume, pas sur le tome 1.
  const strip = root.querySelector('.record-strip');
  const current = strip?.querySelector('.is-current');
  if (current) strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
  const place = root.querySelector('.strip-place');
  if (place) place.parentElement.scrollLeft = place.offsetLeft - place.parentElement.clientWidth * .28;
}

/** La fiche dessinée d'avance (beside) devient la fiche ouverte (root), sans la redessiner (S158). */
export function adoptRecord(root, beside) {
  const restoreFocus = keepFocus(root);
  beside.adoptedBy = root;
  for (const name of Object.keys(root.dataset)) if (name !== 'sheet') delete root.dataset[name];
  Object.assign(root.dataset, beside.dataset);
  for (const name of ['--before', '--after']) root.style.setProperty(name, beside.style.getPropertyValue(name));
  root.replaceChildren(...beside.childNodes);
  settleRecord(root);
  restoreFocus();
}

export function renderRecord(root, item, options) {
  const { color, onClose } = options;
  const { meta } = item;
  // Invitation à noter gardée quand la collection redessine la fiche (synchronisation), effacée au geste suivant.
  const justFinished = options.justFinished ?? (root.dataset.finished === item.id && FINISHED.includes(item.lecture?.statut));
  root.dataset.finished = justFinished ? item.id : '';
  // S158 : dessinée d'avance à côté de la fiche ouverte, puis passée dans celle-ci (adoptRecord) : ses boutons redessinent la bonne
  const home = () => root.adoptedBy ?? root;
  const rerender = (next, extra = {}) => renderRecord(home(), next, { ...options, ahead: false, justFinished: false, ...extra });
  const { surtitre, titre, sousTitre } = headingOf(item, categoryOf(item).label);
  const edition = meta.editeur ? el('span', {}, indexed('editeur', meta.editeur), meta.annee ? `, ${meta.annee}` : '') : meta.annee && String(meta.annee);
  const works = worksBlocks(item, rerender);
  const heading = el('h2', { tabIndex: -1, 'aria-describedby': 'record-place' }, titre);
  heading.style.setProperty('--long', longestWord(titre)); // S137 : taille du titre au Rayonnage et au Classique

  const editable = canEditLibrary();
  const ties = tiesOf(getItems(), item);
  const loan = loanBlock(item, rerender) ?? '';
  const { style } = getSettings();
  // S140 : sur téléphone, la fiche est une page ; statut et « Modifier » restent en bas, sous le pouce.
  const phone = phoneScreen.matches;
  if (phone) root.dataset.page = '';
  else delete root.dataset.page;
  const onLoan = phone && editable && Boolean(currentLoan(item)); // le prêt a sa place dans la page : en marge, sur l'affiche ou sur la fiche de prêt
  // S157 : au Cabinet, la fiche reste au mur, ses voisins autour ; sauf sur l'archipel, que l'on garde sous les yeux.
  const hung = wideScreen.matches && style === 'cabinet' && viewOf(getSettings()) !== 'archipel';
  if (hung) root.dataset.hung = '';
  else delete root.dataset.hung;
  root.dataset.volume = item.id;
  root.dataset.nature = natureOf(item); // S169
  const neighbours = style === 'cabinet' && options.onOpen && (phone || hung) ? around(getItems(), item, { ties }) : [];
  const [closest, ...others] = neighbours.map((group, index) => sceneGroup(group, options, index ? 'is-other' : 'is-near'));
  const gathered = new Set(neighbours.flatMap(({ volumes }) => volumes.map(({ id }) => id)));
  const staged = hung || wideScreen.matches && (style === 'rayonnage' || style === 'classique'); // S137 : la fiche prend tout l'écran, en colonnes
  const keyed = staged && style === 'rayonnage'; // « Auteur | William Gibson », sur le papier posé
  const lendingNow = Boolean(currentLoan(item)) || ['prete', 'rend'].includes(getMyRequest(item.id)?.etat);
  root.dataset.salle = salleOf(item.type); // S68 : couleur de la fiche au style Cabinet
  const restoreFocus = keepFocus(root);
  delete root.dataset.mode;
  const steps = options.steps?.();
  // S156 : au Classique, les tranches du livre, avant et après ce volume (css/classique.css), et son numéro au catalogue
  root.style.setProperty('--before', steps?.before ?? 0);
  root.style.setProperty('--after', steps?.after ?? 0);
  const running = [categoryOf(item).plural, style === 'classique' && steps?.number && `n\u00b0\u00a0${steps.number}`].filter(Boolean).join(', ');
  const tools = el('div', { className: 'record-tools' },
    stepButtons(steps),
    el('button', { type: 'button', className: 'close', 'aria-label': 'Fermer la fiche', onclick: onClose }, icon('close')));
  const room = root.dataset.salle && SALLES[root.dataset.salle];
  const phoneShelf = phone && style === 'rayonnage' ? options.shelf?.() ?? '' : '';
  const shown = new Set(phoneShelf ? [...phoneShelf.querySelectorAll('[data-id]')].map((node) => node.dataset.id) : []);
  const top = [
    // S40 (D15) : poignée de la feuille (téléphone) : glisser vers le bas ferme la fiche (collection.js).
    phone ? el('div', { className: 'record-top' }, el('p', { className: 'record-running', 'aria-hidden': 'true' }, running), tools)
      : el('div', { className: 'sheet-handle', 'aria-hidden': 'true' }),
    staged && style === 'classique' ? el('p', { className: 'record-running', 'aria-hidden': 'true' }, running) : '',
    onLoan && style === 'classique' ? loan : '',
    phoneShelf,
    // S157 : au Cabinet, toucher le mur nu y revient
    el('div', { className: 'record-summary', onclick: hung ? ({ target }) => { if (target.matches('.record-summary, .scene, .scene ul, .scene-others')) onClose(); } : null },
      hung ? el('button', { type: 'button', className: 'record-room', title: 'Revenir au mur', 'aria-label': `${room}, revenir au mur`, onclick: onClose }, room) : '',
      closest ?? '',
      cover(item, color),
      onLoan && style === 'cabinet' ? loan : '',
      el('div', { className: 'record-text' },
        el('p', { className: 'record-label', id: 'record-place' }, capitalize(surtitre)),
        heading,
        sousTitre && el('p', { className: 'record-subtitle' }, sousTitre),
        ...[['who', indexed('personne', meta.auteurs, item)], ['others', othersLine(item, keyed ? '' : undefined)], ...(phone && style !== 'classique' && edition ? [['edition', el('span', {}, edition, factsText(item) && ` · ${factsText(item)}`)]] : [['edition', edition], ['facts', factsText(item)]])].filter(([, line]) => line).map(([name, line]) => el('p', { className: `record-${name}` }, keyed ? el('span', { className: 'record-key' }, { who: peopleLabel(item).replace('(s)', ''), others: 'Traduction', edition: publisherLabel(item), facts: 'Format' }[name]) : '', line)), // S137 : la page de titre du Classique les met en scène
        pdfLead(item, rerender, editable),
        editable ? trustLink(item, home) : ''),
      others.length ? el('div', { className: 'scene-others' }, ...others) : '',
      phone ? '' : tools),
    phone && style === 'rayonnage' && onLoan ? el('div', { className: 'loan-paper' }, loan) : '',
  ];
  const edit = editable ? el('button', {
    type: 'button',
    className: 'record-edit',
    onclick: () => {
      home().dataset.mode = 'edit';
      renderEditForm(home(), item, { onDone: rerender, onDeleted: onClose });
    },
  }, 'Modifier') : '';
  const reading = readingBlock(item, rerender, { brief: phone }) ?? '';
  const statuses = hung && reading ? statusesOf(reading) : '';
  if (statuses) top.find((part) => part.className === 'record-summary').querySelector('.record-text').append(statuses); // S157 : au mur, sous le titre
  const texts = textsOfRecord(item, { editable, rerender, fold: folding }); // S172
  const kept = texts.list ? strate('record-texts', ['Textes gardés', scopeTag('commun')], '', texts.list, texts.add) : '';
  const urgent = [
    editable ? conflictBlock(item, rerender) : '',
    editable ? '' : el('p', { className: 'note' }, `En consultation (« ${getLibrary()?.nom ?? ''} ») : seuls vos statuts de lecture sont modifiables.`),
  ];
  const collate = editable ? el('a', { className: 'button', href: `#/entretien?volume=${encodeURIComponent(item.id)}` }, 'Collationner') : '';
  // S200 : sur téléphone, la lecture se règle dans la page ; la barre du bas porte ce que l'on fait du volume. Le formulaire de prêt s'ouvre dans la page.
  const take = options.onTake ? el('button', { type: 'button', onclick: () => options.onTake(item.id) }, 'Prendre en main') : '';
  const lendButton = phone && editable && !lendingNow && loan ? loan.querySelector(':scope > button') ?? '' : '';
  const gestures = phone ? [lendButton, take, edit].filter(Boolean) : [];
  const first = [
    strate('record-own', [ownTitle(item), item.possession === 'wishlist' ? scopeTag('commun') : ''].filter(Boolean), '',
      // S83 (F4) : un prêt en cours (ou un livre qu'un ami vous prête) passe avant la lecture ; sa fin est l'action attendue.
      lendingNow && !staged && !onLoan ? loan : '',
      editable && wishlistBlock(item, rerender) || '',
      giftBlock(item, rerender) ?? '',
      borrowBlock(item, rerender) ?? '',
      orderBlock(item, rerender) ?? '',
      tableBlock(item, rerender) ?? '', // S169 : ce que l'on fait d'un jeu de rôle, avant de le lire
      reading,
      listenBlock(item, rerender) ?? '',
      staged || phone ? '' : pagesOf(item, rerender), // S91 : l'ex-libris, en face de la fiche de dates (S90) ; replié sur téléphone (S200)
      reviewBlock(item, rerender, { justFinished }),
      phone ? (lendingNow ? '' : loan) : el('div', { className: 'record-actions' }, edit, collate, lendingNow ? '' : loan, take)), // collate : S173
  ];
  const related = tiesBlock(ties.filter(({ volumes }) => !volumes.some(({ id }) => gathered.has(id))), options, { prose: phone && style === 'classique' }) ?? '';
  // S169 : l'ordre suit la nature du volume (js/nature.js)
  const { verso: order, avant } = orderFor(item);
  const editions = otherEditions(getItems(), item).map(({ id }) => id);
  const blocks = {
    suite: companionsBlock(item, options, shown) ?? '',
    editions: editionsBlock(item, options, editable, rerender) ?? '',
    liens: related,
    derive: driftBlock(item, options, [...editions, ...ties.flatMap(({ volumes }) => volumes.map(({ id }) => id))]) ?? '',
    ailleurs: item.possession === 'possede' || item.possession === 'emprunte' ? beyondCard(item) ?? '' : '', // S95
  };
  if (phone && blocks.derive && blocks.ailleurs) { // S200 : ce que l'on a d'à côté, puis ce que l'on n'a pas, ensemble
    blocks.derive.append(blocks.ailleurs);
    blocks.ailleurs = '';
  }
  const early = staged ? [] : phone ? ['suite', 'derive', ...avant.filter((name) => name !== 'suite' && name !== 'derive')] : avant; // S200 : Dériver ne se cherche pas
  const verso = order.filter((name) => !early.includes(name)).map((name) => blocks[name]);
  // Grand écran : la fiche a la place de montrer la notice d'emblée.
  const noticeFold = el('details', { open: wideScreen.matches || noticeOpen === item.id, ontoggle: ({ target }) => { if (target.isConnected && target.classList.contains('notice-fold')) noticeOpen = target.open ? item.id : null; }, className: 'notice-fold' },
    el('summary', {}, el('span', {}, el('span', { className: 'record-label' }, 'Notice complète'), scopeTag('commun'))), notice(item, options.onBrowse, editable ? rerender : null));
  const values = [editable && estimationBlock(item, rerender) || '', editable && manualEstimationBlock(item, rerender) || ''];
  const trust = trustBlock(item, rerender, editable) ?? '';
  const summaryAway = el('div', { className: 'summary-away' });
  const story = notesBlock(item, rerender, phone ? summaryAway : null);
  const unsure = Boolean(disagreements(item).length || item.soupcon); // à trancher : cela ne se replie pas
  const end = phone ? [
    works.proposal,
    unsure ? trust : '',
    moreBlock(item, rerender, { editable, noticeFold, trust: unsure ? '' : trust, values, tools: [
      collate, summaryAway.childElementCount ? summaryAway : '', editable ? pageBlock(item, rerender) : '', kept ? '' : texts.add, works.links, circleToggle(item, rerender), addressButton(item)] }),
  ] : [
    ...values,
    trust,
    el('section', { className: 'record-part record-full' },
      works.proposal,
      noticeFold,
      loanHistory(item) ?? '',
      circleToggle(item, rerender),
      works.links, addressButton(item), editable ? pageBlock(item, rerender) : '', kept ? '' : texts.add),
  ];
  // S137 : sur grand écran, au Rayonnage et au Classique, chaque groupe a sa colonne ; ailleurs, les blocs se suivent.
  root.replaceChildren(...(staged ? [
    keyed ? options.shelf?.() ?? '' : '',
    ...top,
    el('div', { className: 'record-side' }, el('div', { className: 'loan-paper' }, pagesOf(item, rerender), lendingNow ? loan : ''), story),
    el('div', { className: 'record-first' }, ...urgent, ...first),
    el('div', { className: 'record-verso' }, ...verso),
    el('div', { className: 'record-end' }, kept, ...end),
  ] : [...top, ...urgent, phone ? story : '', ...first, ...early.map((name) => blocks[name]), phone ? '' : story, kept, // S200 : sur téléphone, le résumé suit le titre
    ...verso, ...end,
    gestures.length ? el('div', { className: 'record-bar' }, ...gestures) : '']));
  if (options.ahead) return; // S158 : d'avance, elle n'est pas encore dans la page ; qui la pose la règle (settleRecord)
  root.hidden = false;
  settleRecord(root);
  restoreFocus();
}
