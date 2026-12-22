// Fiche d'un item. Ordre (S20) : résumé, statut de lecture, actions (Modifier, Prêter), note et avis,
// estimations ; détails, prêts passés et provenance dépliables.

import { ageText, durationText, playersText } from '../games.js';
import { currentLoan, giveBack, lend, withDeducedUniverse, withReview } from '../item-edit.js';
import { ACTIVITY_LABELS, activityOfType, categoryPath, peopleLabel, statusLabelsFor } from '../catalog.js';
import { POSSESSION_LABELS, REVIEW_MAX, RPG_STATE_LABELS, SUPPORT_LABELS } from '../schema.js';
import { SOURCE_LABELS, currentKeys, lookupGroups } from '../sources/index.js';
import { disagreements, otherCovers, settleField } from '../evidence.js';
import { compareToSources, noticesOf, replaceNotice } from '../recheck.js';
import { FIELD_LABELS, applyCompletion, completionFor, describeFields } from '../completion.js';
import { correctionList, coverChoices, disagreementList, noticeList, trustSentence } from './trust-view.js';
import { quoteTrend, refreshQuote } from '../market.js';
import { findForItem, handles as wikidataHandles } from '../sources/wikidata.js';
import { addComparable, removeComparable, searchLinks, valueReason } from '../estimation.js';
import { isMusic, listenedRecently, markBought, markListened, setReadingStatus, toggleFavorite, toggleRpgState } from '../reading.js';
import { familyMembers, loanDuration, memberNamed, reservationState, sharesLibrary } from '../family.js';
import {
  addItems, cancelGift, canEditLibrary, deletePhoto, getItems, getLibraries, getLibrary, getReservation, getSettings, getPhoto, getUser, reserveGift, restoreItem, saveItem, saveReading,
} from '../store.js';
import { formatNumbers, seriesHoldings, tomeNumber, wishlistTome } from '../series.js';
import { coverImage } from './cover.js';
import { el, icon } from './dom.js';
import { renderEditForm } from './record-edit.js';
import { offerUndo, offerUndoAdd } from './undo.js';
import { WISH_LABELS, siteOf, withWish } from '../wish.js';
import { DUE_SOON_DAYS, borrow, daysBetween, dueText, extendBorrow, giveBackBorrowed, isAtHome } from '../borrow.js';
import { capitalize, countOf } from '../words.js';
import { formatDay } from './view-helpers.js';

const wideScreen = window.matchMedia('(min-width: 64rem)');
const joinLabels = (values, labels) => (values ?? []).map((value) => labels[value]).join(', ');
const today = () => new Date().toISOString().slice(0, 10);
/**
 * Repères (S24, revue UX U5), seulement dans une bibliothèque partagée : « personnel » (statut, note, avis : à vous)
 * ou « commun » (la fiche elle-même, visible et modifiable par les membres).
 */
const sharedLibrary = () => sharesLibrary(getLibrary(), getUser()?.uid);
function scopeTag(kind) {
  if (!sharedLibrary()) return '';
  const help = kind === 'commun'
    ? `Fiche commune : les membres de « ${getLibrary()?.nom ?? ''} » la voient et peuvent la modifier.`
    : (getSettings().partageLectures
      ? 'À vous : vos lectures terminées sont visibles des membres (Réglages → Famille) ; note et avis restent à vous.'
      : 'À vous seul : les autres membres ne le voient pas.');
  return el('span', { className: `scope-tag ${kind}`, title: help }, kind);
}

const sourceLabel = (name) => (name === 'manuel' ? 'Saisie manuelle' : SOURCE_LABELS[name] ?? name);

function cover(item, color) {
  const image = coverImage(item, { className: 'cover record-cover' });
  if (image) return image;
  const plate = el('div', { className: 'cover record-cover', 'aria-hidden': 'true' }, item.meta.titre.trim().charAt(0));
  plate.style.backgroundColor = color;
  return plate;
}

/** Texte long (plus de 400 caractères) : son premier paragraphe, la suite repliée sous « Lire la suite ». */
function longText(text) {
  if (!text || text.length <= 400) return text;
  // Coupure à la fin d'un paragraphe entre 120 et 400 caractères, sinon au dernier espace avant 300 ; la suite
  // reprend là où le début s'arrête (sans le répéter).
  const paragraph = text.indexOf('\n\n', 120);
  const cut = paragraph > 0 && paragraph <= 400 ? paragraph : text.slice(0, 300).search(/\s+\S*$/);
  const head = paragraph > 0 && paragraph <= 400 ? text.slice(0, cut) : `${text.slice(0, cut)}…`;
  const rest = paragraph > 0 && paragraph <= 400 ? text.slice(cut + 2) : `…${text.slice(cut).trimStart()}`;
  return el('div', { className: 'long-text' }, el('p', { className: 'long-head' }, head),
    el('details', { className: 'long-rest' }, el('summary', {}, 'Lire la suite'), el('p', {}, rest)));
}

function details(item) {
  const { meta, univers, possession, lecture, jdr, ids, manuel, etiquettes, souhait, supports } = item;
  const music = isMusic(item);
  const statuses = statusLabelsFor(item);
  const rows = {
    // S27 : rayon et catégorie (« Livres › Roman »), support.
    Catégorie: categoryPath(item),
    Support: supports?.map((support) => SUPPORT_LABELS[support]).filter(Boolean).join(', '),
    Possession: POSSESSION_LABELS[possession],
    Envie: possession === 'wishlist' && WISH_LABELS[souhait?.envie],
    'Prix visé': possession === 'wishlist' && souhait?.prixVise != null && `${souhait.prixVise.toLocaleString('fr')} €`,
    'Vu chez': possession === 'wishlist' && souhait?.lien
      && el('a', { href: souhait.lien, target: '_blank', rel: 'noopener noreferrer' }, siteOf(souhait.lien) ?? souhait.lien),
    // S42 (revue design n° 4, D26) : statut, dates et états JdR sont déjà des commandes de la fiche (readingBlock) ;
    // Détails ne les redit que pour un volume sans ces commandes (musique : aucune).
    [ACTIVITY_LABELS[activityOfType(item.type)]]: !statuses && statuses?.[lecture?.statut],
    'Commencé le': !statuses && lecture?.debut && formatDay(lecture.debut),
    'Terminé le': !statuses && lecture?.fin && formatDay(lecture.fin),
    'États JdR': item.type !== 'jdr' && joinLabels(jdr?.etats, RPG_STATE_LABELS),
    Genre: meta.genre,
    Styles: meta.styles?.join(', '),
    Label: music ? meta.editeur : null,
    [peopleLabel(item)]: meta.auteurs?.join(', '),
    Série: meta.serie,
    Tome: meta.tome,
    Gamme: meta.gamme,
    'Titre original': meta.titreOriginal, // S50
    Joueurs: playersText(meta), // S35 : jeux
    Durée: durationText(meta),
    Âge: ageText(meta),
    Mécanismes: meta.mecanismes?.join(', '),
    'Système de jeu': meta.systeme, // S34
    'Type d\'ouvrage': meta.typeOuvrage,
    Collection: meta.collection,
    Édition: meta.edition,
    Univers: univers?.valeur && `${univers.valeur}${univers.deduit ? ' (déduit)' : ''}`,
    Langue: meta.langue,
    'Prix d\'origine': meta.prixInitial && `${meta.prixInitial.montant.toLocaleString('fr')} ${meta.prixInitial.devise}`,
    ISBN: ids?.isbn,
    EAN: ids?.ean,
    État: manuel?.etat,
    'Prix payé': manuel?.prixPaye != null && `${manuel.prixPaye.toLocaleString('fr')} €`,
    'Acheté le': manuel?.dateAchat && formatDay(manuel.dateAchat),
    Emplacement: manuel?.emplacement,
    Étiquettes: etiquettes?.join(', '),
    Notes: longText(manuel?.notes), // S34 : une description de page peut être longue
  };
  return el('dl', {}, ...Object.entries(rows)
    .filter(([, value]) => value)
    .map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, value))));
}

// Noms des champs dans la provenance ; les identifiants techniques sont réunis sous « identifiant ».
const PROVENANCE_LABELS = {
  ...FIELD_LABELS, titre: 'titre', sousTitre: 'sous-titre', edition: 'édition', prixInitial: 'prix', systeme: 'système', typeOuvrage: 'type d\'ouvrage',
  titreOriginal: 'titre original', notes: 'notes', mecanismes: 'mécanismes', univers: 'univers', joueursMin: 'joueurs', joueursMax: 'joueurs', dureeMin: 'durée', dureeMax: 'durée', ageMin: 'âge',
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
let trustOpen = null; // volume dont le bloc « Sources » est ouvert

/** « 1 désaccord entre sources · 2 autres couvertures » : lien discret vers le bloc « Sources », rien s'il n'y a rien à voir. */
function trustLink(item, root) {
  const conflicts = disagreements(item).length;
  const covers = otherCovers(item).length;
  if (!conflicts && !covers) return '';
  return el('button', {
    type: 'button',
    className: 'link trust-link',
    onclick: () => {
      const block = root.querySelector('.record-trust');
      block.open = true;
      block.scrollIntoView({ block: 'nearest' });
      block.querySelector('summary').focus({ preventScroll: true });
    },
  }, capitalize([conflicts && countOf(conflicts, 'désaccord entre sources', 'désaccords entre sources'), covers && (item.meta.couvertureUrl ? countOf(covers, 'autre couverture', 'autres couvertures') : countOf(covers, 'couverture proposée', 'couvertures proposées'))].filter(Boolean).join(' · ')));
}

/**
 * Bloc « Sources » (S53) : ce qui est confirmé, en désaccord (à trancher d'un geste), les autres couvertures, l'origine de
 * chaque champ, et la comparaison à la demande — qui permet aussi de changer de notice si ce n'est pas le bon ouvrage.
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
  const pick = editable ? (field, valeur) => save(settleField(item, field, valeur, today()), `${capitalize(PROVENANCE_LABELS[field])} : votre choix est gardé.`) : null;
  const pickCover = editable ? (url) => save(settleField(item, 'couvertureUrl', url, today()), 'Couverture changée.') : null;
  const status = el('p', { className: 'note', role: 'status' }, compared?.id === item.id ? compared.message : '');
  const notices = compared?.id === item.id ? noticesOf(compared.groups) : [];

  const compare = el('button', { type: 'button' }, 'Comparer aux sources');
  compare.addEventListener('click', async () => {
    compare.disabled = true;
    status.textContent = 'Les sources sont interrogées…';
    try {
      const groups = await lookupGroups(code);
      const outcome = compareToSources(item, groups, today());
      const message = {
        none: 'Aucune source ne connaît ce code.',
        mismatch: `Les sources donnent un autre ouvrage pour ce code : « ${outcome.titre} ». Rien n'a été changé.`,
        found: 'Comparaison faite : aucune valeur n\'a été changée.',
      }[outcome.status];
      compared = { id: item.id, groups, message, other: outcome.status === 'mismatch' };
      trustOpen = item.id;
      if (outcome.item) saveItem(outcome.item);
      rerender(outcome.item ?? item);
    } catch (error) {
      status.textContent = `Comparaison impossible : ${error.message}.`;
      compare.disabled = false;
    }
  });

  // Champs vides que les sources remplissent : proposés, jamais ajoutés d'office.
  const completion = notices.length ? completionFor(item, compared.groups, today()) : { status: 'none' };
  if (completion.fields?.couvertureUrl) delete completion.fields.couvertureUrl; // choisie plus haut, en image
  const missing = completion.status === 'found' && Object.keys(completion.fields).length ? describeFields(completion.fields) : '';

  const block = el('details', { className: 'record-trust', open: trustOpen === item.id },
    el('summary', {}, 'Sources'),
    trustSentence(item) && el('p', {}, trustSentence(item)),
    disagreementList(item, pick),
    correctionList(item),
    coverChoices(item, pickCover),
    provenance(item),
    editable && code ? el('div', { className: 'actions' }, compare) : '',
    status,
    editable && missing ? el('div', { className: 'trust-missing' }, el('p', {}, `Champs vides à remplir : ${missing}.`),
      el('button', { type: 'button', onclick: () => save(applyCompletion(item, completion), 'Champs ajoutés.') }, 'Remplir')) : '',
    editable && notices.length ? el('details', { open: Boolean(compared.other) }, el('summary', {}, 'Ce n\'est pas le bon ouvrage ?'),
      el('p', { className: 'note' }, 'Prenez la bonne notice : vos saisies, votre exemplaire, vos lectures et vos prêts sont gardés.'),
      noticeList(notices, (notice) => {
        trustOpen = item.id;
        compared = { ...compared, message: '', other: false };
        save(replaceNotice(item, notice, compared.groups, today()), `Notice remplacée : « ${notice.candidate.fields.meta.titre} ».`);
      })) : '');
  block.addEventListener('toggle', () => { trustOpen = block.open ? item.id : (trustOpen === item.id ? null : trustOpen); });
  return block;
}

function loanHistory({ prets }) {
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

/** Ligne de prêt : état courant et action (prêter, marquer comme rendu). */
function loanBlock(item, rerender) {
  const loan = currentLoan(item);
  const block = el('div', { className: 'record-loan' });
  const save = (next) => {
    saveItem(next);
    rerender(next);
  };

  if (loan && !canEditLibrary()) return el('p', { className: 'loan-current' }, loanText(loan));
  if (!canEditLibrary()) return null;
  if (loan) {
    block.append(
      el('p', { className: 'loan-current' }, loanText(loan)),
      el('button', { type: 'button', onclick: () => save(giveBack(item, today())) }, 'Marquer comme rendu'));
    return block;
  }
  if (item.possession !== 'possede') return null;
  // S33 (revue n° 2, R14) : un volume seulement numérique (PDF, fichier) ne se prête pas.
  if (item.supports?.length && item.supports.every((support) => ['pdf', 'numerique'].includes(support))) return null;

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
        members.length ? el('p', { className: 'note' }, 'Un membre de vos bibliothèques choisi dans la liste verra ce prêt dans son Bilan.') : ''),
      el('div', { className: 'field' }, el('label', { htmlFor: 'loan-since' }, 'Depuis le'), since),
      el('div', { className: 'actions' },
        el('button', { className: 'primary' }, 'Enregistrer le prêt'),
        el('button', { type: 'button', onclick: () => rerender(item) }, 'Annuler')),
      error);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        save(lend(item, who.value, since.value || today(), memberNamed(members, who.value)));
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

function readingBlock(item, rerender) {
  const statuses = statusLabelsFor(item); // S27 : à lire, à voir, à jouer ; rien pour la musique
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
  const dates = [debut && `commencé le ${formatDay(debut)}`, fin && `${current === 'abandonne' ? 'abandonné' : 'terminé'} le ${formatDay(fin)}`]
    .filter(Boolean).join(', ');
  const block = el('div', { className: 'record-reading' },
    el('p', { className: 'record-label', id: labelId('reading') }, activity, scopeTag('personnel')),
    el('div', { className: 'choices segmented', role: 'group', 'aria-labelledby': labelId('reading') },
      ...Object.entries(statuses).map(([value, label]) => el('button', {
        type: 'button',
        'aria-pressed': String(current === value),
        onclick: () => save(setReadingStatus(item, current === value ? null : value, today()),
          current === value ? `Statut « ${label} » retiré.` : `${activity} : ${label.toLowerCase()}.`),
      }, label))),
    dates ? el('p', { className: 'note' }, dates.charAt(0).toUpperCase() + dates.slice(1), '.') : '');
  if (item.type === 'jdr') {
    const etats = item.jdr?.etats ?? [];
    // États cumulables : présentés en cases à cocher, pour ne pas les confondre avec le statut (S20).
    block.append(
      el('p', { className: 'record-label', id: labelId('table') }, 'À la table'),
      el('div', { className: 'choices chips states', role: 'group', 'aria-labelledby': labelId('table') },
        ...Object.entries(RPG_STATE_LABELS).map(([value, label]) => el('button', {
          type: 'button',
          'aria-pressed': String(etats.includes(value)),
          onclick: () => save(toggleRpgState(item, value), `${label} : ${etats.includes(value) ? 'retiré' : 'coché'}.`),
        }, label))));
  }
  return block;
}

/**
 * État de la série (S23) : tomes possédés, en wishlist, manquants entre 1 et le plus grand connu ;
 * ajout des manquants en wishlist d'un geste (annulable). Rien pour un volume hors série ou sans numéro.
 */
function seriesBlock(item) {
  if (!item.meta.serie?.trim() || tomeNumber(item.meta.tome) == null) return null;
  const [state] = seriesHoldings(getItems(), [item]);
  if (!state || (state.possedes.length + state.wishlist.length < 2 && !state.manquants.length)) return null;
  const parts = [
    state.possedes.length && `${state.possedes.length > 1 ? 'tomes' : 'tome'} ${formatNumbers(state.possedes)} ${state.possedes.length > 1 ? 'possédés' : 'possédé'}`,
    state.wishlist.length && `${formatNumbers(state.wishlist)} en wishlist`,
  ].filter(Boolean).join(', ');
  const block = el('div', { className: 'record-series' },
    el('p', {}, el('span', { className: 'record-label' }, state.serie), ' : ', parts, state.manquants.length ? '' : '.'),
    state.manquants.length ? el('p', {}, el('strong', {}, `Il vous manque ${state.manquants.length > 1 ? 'les tomes' : 'le tome'} ${formatNumbers(state.manquants)}.`)) : '');
  if (state.manquants.length && canEditLibrary()) {
    const label = state.manquants.length > 1 ? `Ajouter les ${state.manquants.length} en wishlist` : `Ajouter le tome ${state.manquants[0]} en wishlist`;
    const button = el('button', { type: 'button' }, label);
    button.addEventListener('click', () => {
      const ids = addItems(state.manquants.map((number) => wishlistTome(item, number, today())));
      button.disabled = true;
      button.textContent = state.manquants.length > 1 ? `${state.manquants.length} tomes ajoutés en wishlist` : 'Ajouté en wishlist';
      offerUndoAdd(`${state.serie} : ${button.textContent.toLowerCase()}.`, ids);
    });
    block.append(button);
  }
  return block;
}

/**
 * Écoute d'un disque (S26) : gestes personnels, à la place du statut de lecture. Annulables.
 * « Préféré » se coche ou se décoche ; « Écouté aujourd'hui » date la dernière écoute.
 */
function listenBlock(item, rerender) {
  if (!isMusic(item) || item.possession !== 'possede') return null;
  const save = (next, text) => {
    saveReading(next);
    rerender(next);
    offerUndo(text, () => saveReading(item));
  };
  const day = today();
  const labelId = `listen-${item.id}`;
  const favorite = item.ecoute?.prefere === true;
  const last = item.ecoute?.derniere;
  return el('div', { className: 'record-listen' },
    el('p', { className: 'record-label', id: labelId }, 'Écoute', scopeTag('personnel')),
    el('div', { className: 'choices chips', role: 'group', 'aria-labelledby': labelId },
      el('button', {
        type: 'button',
        'aria-pressed': String(favorite),
        onclick: () => save(toggleFavorite(item), favorite ? 'Retiré des préférés.' : 'Ajouté aux préférés.'),
      }, icon(favorite ? 'hearted' : 'heart'), ' Préféré'),
      el('button', {
        type: 'button',
        'aria-pressed': String(last === day),
        disabled: last === day,
        onclick: () => save(markListened(item, day), 'Écoute du jour notée.'),
      }, last === day ? 'Écouté aujourd\'hui' : 'Je l\'écoute aujourd\'hui')),
    last && last !== day ? el('p', { className: 'note' },
      `Dernière écoute le ${formatDay(last)}${listenedRecently(item, day) ? '' : ' : à ressortir ?'}`) : '');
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
    free: [`Envie de l'offrir ? Réservez-le : les autres membres le verront, pas ${getLibrary()?.profils?.[getLibrary()?.proprietaire]?.nom || 'le propriétaire'}.`, 'Je l\'offre', reserveGift],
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
  const stars = el('div', { className: 'choices stars', role: 'group', 'aria-label': 'Ma note' }, // nommé aussi replié
    ...[1, 2, 3, 4, 5].map((value) => el('button', {
      type: 'button',
      className: value <= note ? 'star on' : 'star',
      'aria-pressed': String(value === note),
      'aria-label': `${value} étoile${value > 1 ? 's' : ''}`,
      onclick: () => { if (value !== note) save(withReview(item, { note: value })); },
    }, icon(value <= note ? 'starred' : 'star'))),
    note ? el('button', { type: 'button', className: 'link', onclick: () => save(withReview(item, { note: null })) }, 'Retirer la note') : '');
  const id = `review-${item.id}`;
  const text = el('textarea', { id, rows: 3, maxLength: REVIEW_MAX, value: item.avis?.texte ?? '' });
  const form = el('form', { className: 'review-form' },
    el('label', { htmlFor: id }, 'Mon avis (personnel)'), text,
    el('div', { className: 'actions' }, el('button', {}, 'Enregistrer l\'avis')));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    save(withReview(item, { texte: text.value }));
  });
  const review = el('details', { open: Boolean(item.avis?.texte) || justFinished },
    el('summary', {}, item.avis?.texte ? 'Mon avis' : 'Écrire un avis'), form);
  const shown = justFinished || note || item.avis?.texte || isMusic(item) || FINISHED.includes(item.lecture?.statut);
  if (!shown) {
    return el('details', { className: 'record-review' }, el('summary', {}, 'Noter', scopeTag('personnel')), stars, review);
  }
  // S42 (D27) : « Ma note » toujours nommée, comme « Lecture » au-dessus ; étoiles groupées à gauche (css/shelf.css).
  return el('div', { className: 'record-review' },
    el('p', { className: 'record-label', id: `stars-${item.id}` }, 'Ma note', sharedLibrary() ? scopeTag('personnel') : ''),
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
      el('button', { className: 'primary' }, 'Je l\'ai acheté')),
    error);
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
    el('p', { className: 'record-label', id: labelId }, 'En wishlist', scopeTag('commun')),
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
  const block = el('div', { className: 'record-estimation' });
  const estimation = item.estimation?.methode === 'discogs' ? item.estimation : null;
  const comparable = estimation?.comparables?.find(({ url, prix, date }) => url && prix != null && date);

  if (comparable) {
    block.append(el('p', {},
      el('strong', {}, `Cote indicative : à partir de ${money(estimation.min, estimation.devise)}`),
      ` (${estimation.enVente} en vente sur `,
      el('a', { href: comparable.url, target: '_blank', rel: 'noopener noreferrer' }, 'Discogs'),
      `, relevé le ${formatDay(comparable.date)}).`),
    el('p', { className: 'note' }, 'Prix le plus bas demandé par les vendeurs, pas un prix de vente constaté.'));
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
    block.append(el('p', { className: 'note' }, 'Saisissez un jeton Discogs dans Réglages → Avancé pour relever la cote.'));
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
    if (!sold) summary.push(el('p', { className: 'note' }, 'Prix demandés par des vendeurs, pas des ventes constatées.'));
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

  return el('div', { className: 'record-estimation' },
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
export function renderRecord(root, item, options) {
  const { color, onClose } = options;
  const { meta, supports, pdf } = item;
  // Invitation à noter gardée quand la collection redessine la fiche (synchronisation), effacée au geste suivant.
  const justFinished = options.justFinished ?? (root.dataset.finished === item.id && FINISHED.includes(item.lecture?.statut));
  root.dataset.finished = justFinished ? item.id : '';
  const rerender = (next, extra = {}) => renderRecord(root, next, { ...options, justFinished: false, ...extra });
  const title = [meta.titre, meta.tome && `tome ${meta.tome}`, meta.sousTitre].filter(Boolean).join(' — ');
  const facts = [meta.auteurs?.join(', '), meta.editeur, meta.annee, meta.pages && `${meta.pages}\u00a0p.`].filter(Boolean).join(' · ');
  const works = worksBlocks(item, rerender);

  const editable = canEditLibrary();
  const restoreFocus = keepFocus(root);
  delete root.dataset.mode;
  root.replaceChildren(
    // S40 (D15) : poignée de la feuille (téléphone) : glisser vers le bas ferme la fiche (collection.js).
    el('div', { className: 'sheet-handle', 'aria-hidden': 'true' }),
    el('div', { className: 'record-summary' },
      cover(item, color),
      el('div', { className: 'record-text' },
        el('h2', { tabIndex: -1 }, title),
        el('p', {}, facts),
        el('p', {}, supports.map((support) => SUPPORT_LABELS[support]).join(' + ')),
        editable ? trustLink(item, root) : '',
        pdf?.lien && el('p', {}, el('a', { href: pdf.lien, target: '_blank', rel: 'noopener noreferrer' }, `Ouvrir le PDF${pdf.service ? ` (${pdf.service})` : ''}`))),
      el('div', { className: 'record-tools' },
        el('button', { type: 'button', className: 'close', 'aria-label': 'Fermer la fiche', onclick: onClose }, icon('close')),
        stepButtons(options.steps?.()))),
    editable ? '' : el('p', { className: 'note' }, `En consultation (« ${getLibrary()?.nom ?? ''} ») : seuls vos statuts de lecture sont modifiables.`),
    editable && wishlistBlock(item, rerender) || (item.possession === 'wishlist' ? el('p', {}, el('strong', {}, 'En wishlist.')) : ''),
    giftBlock(item, rerender) ?? '',
    borrowBlock(item, rerender) ?? '',
    readingBlock(item, rerender) ?? '',
    listenBlock(item, rerender) ?? '',
    seriesBlock(item) ?? '',
    el('div', { className: 'record-actions' },
      editable ? el('button', {
        type: 'button',
        onclick: () => {
          root.dataset.mode = 'edit';
          renderEditForm(root, item, { onDone: rerender, onDeleted: onClose });
        },
      }, 'Modifier') : '',
      loanBlock(item, rerender) ?? '',
      works.links),
    reviewBlock(item, rerender, { justFinished }),
    works.proposal,
    editable && estimationBlock(item, rerender) || '',
    editable && manualEstimationBlock(item, rerender) || '',
    // Grand écran : la fiche a la place de montrer les détails d'emblée.
    el('details', { open: wideScreen.matches }, el('summary', {}, 'Détails', scopeTag('commun')), details(item)),
    loanHistory(item) ?? '',
    trustBlock(item, rerender, editable) ?? '',
  );
  root.hidden = false;
  restoreFocus();
}
