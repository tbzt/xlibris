// Écran Entretien (S25 ; par volume depuis S114) : trois piles — à valider, à chercher, à remplir à la main — et une carte par
// volume, avec tout ce qui le concerne. La répartition et ce qu'une carte change sont dans js/piles.js.

import { localDay } from '../day.js';
import { CATEGORY_LABELS, isMusicType, peopleLabel, publisherLabel } from '../catalog.js';
import { FIELD_LABELS, codeOf, completionFor, findingOf, markSearched, withFinding } from '../completion.js';
import { ANOMALIES, unmarkNormal, withSuspicion } from '../diagnosis.js';
import { markWanted, unmarkWanted } from '../duplicates.js';
import { COMPARED, disagreements } from '../evidence.js';
import { genreSuggestions } from '../genre.js';
import { PILES, buildPiles, isSingleGenre, leaveCard, putOffRest, settleCard } from '../piles.js';
import { compareToSources } from '../recheck.js';
import { POSSESSION_LABELS } from '../schema.js';
import { seriesDocId } from '../series.js';
import { SOURCE_LABELS, currentKeys, lookupGroups, lookupReport, sourcePhrase } from '../sources/index.js';
import { canEditLibrary, getItems, getUpkeep, putItems, saveItem, saveUpkeep, subscribe } from '../store.js';
import { salleOf } from '../style.js';
import { LATER_DAYS, findingKey, isLeft, postpone, resume, setAside } from '../upkeep.js';
import { agree, capitalize, countOf } from '../words.js';
import { explain, lineButton } from './answers.js';
import { queueRecordOpen } from './collection.js';
import { coverImage } from './cover.js';
import { el } from './dom.js';
import { attachSwipe } from './swipe-card.js';
import { groupedValues, valueText } from './trust-view.js';
import { deleteWithUndo, offerUndo } from './undo.js';
import { formatDay, plural } from './view-helpers.js';

const today = () => localDay();
const titleOf = ({ meta }) => `${meta.titre}${meta.tome ? `, tome ${meta.tome}` : ''}`;
/** Un guillemet ne reste pas seul en bout de ligne. */
const unbreakable = (text) => text.replaceAll('« ', '«\u00a0').replaceAll(' »', '\u00a0»');

const PILE_TEXTS = {
  valider: { nom: 'À valider', vide: 'Aucune réponse n\'attend votre accord.' },
  chercher: { nom: 'À chercher', vide: '' },
  remplir: { nom: 'À remplir à la main', vide: 'Aucune fiche à remplir à la main.' },
};
const BATCH = 10;
const PAUSE_MS = 1100; // MusicBrainz demande au plus une requête par seconde
const LIST_SHOWN = 30;
const failed = new Set(); // aucune source n'a répondu pendant cette visite : on passe aux suivants
// Gardés d'un écran à l'autre : on revient de la fiche ouverte là où l'on en était.
const visit = { pile: null, current: {}, listOpen: false, asideOpen: false, picks: new Map() };

let memo = null;
/** Les piles du moment, calculées une fois tant que rien ne change. */
function pilesNow() {
  const key = [getItems(), getUpkeep(), today(), failed.size];
  if (!memo || key.some((value, index) => value !== memo.key[index])) memo = { key, piles: buildPiles(getItems(), getUpkeep() ?? null, today(), failed) };
  return memo.piles;
}
const waitingSearch = () => pilesNow().chercher;

/**
 * Compléter les fiches (S113) : une seule recherche par volume, pour tout ce qui lui manque. Les réponses sont gardées sur la fiche
 * (trouve) jusqu'à ce qu'on les valide dans « À valider », d'une visite à l'autre ; un volume cherché, même complété en partie, attend six mois.
 */
function searchSection({ compare, onAnswers }) {
  const progress = el('p', { id: 'search-progress', className: 'note', role: 'status', tabIndex: -1 });
  const body = el('div');
  const start = el('button', { type: 'button', className: 'primary' });
  let running = false;

  start.addEventListener('click', async () => {
    if (running) return;
    running = true;
    const batch = waitingSearch().slice(0, BATCH);
    const seen = { found: 0, none: 0, down: 0, others: 0, errors: [] };
    refresh();
    progress.focus({ preventScroll: true }); // le bouton s'éteint
    for (const [index, { id }] of batch.entries()) {
      const item = getItems().find((other) => other.id === id);
      if (!item) continue;
      progress.textContent = `Recherche ${index + 1} sur ${batch.length} : ${titleOf(item)}…`;
      try {
        const { groups, pannes } = await lookupReport(codeOf(item));
        // La fiche a pu changer pendant la recherche : on note sur sa version actuelle, si c'est toujours le même code.
        const current = getItems().find((other) => other.id === id);
        if (!current || codeOf(current) !== codeOf(item)) continue;
        const completion = completionFor(current, groups, today());
        // Une source en panne avait peut-être la réponse : sept jours seulement.
        const searched = markSearched(current, pannes.length ? 'panne' : 'tout', today());
        if (completion.status === 'mismatch') {
          seen.others += 1;
          saveItem(withSuspicion(searched, completion.titre, today())); // S63
          continue;
        }
        const next = completion.status === 'found' ? withFinding(searched, completion, today()) : searched;
        if (completion.status === 'found' && findingOf(next, (field, value) => isLeft(getUpkeep(), findingKey(id, field, value)))) {
          seen.found += 1;
          saveItem(next);
        } else {
          seen[pannes.length ? 'down' : 'none'] += 1;
          saveItem(searched);
        }
      } catch (error) {
        failed.add(id);
        seen.errors.push(`${titleOf(item)} : ${error.message}`);
      } finally {
        if (index < batch.length - 1) await new Promise((resolve) => { setTimeout(resolve, PAUSE_MS); });
      }
    }
    running = false;
    progress.replaceChildren([
      `${countOf(seen.found, 'réponse à valider', 'réponses à valider', { none: 'Aucune réponse' })} sur ${batch.length}.`,
      seen.none ? ` ${countOf(seen.none, 'volume', 'volumes')} sans rien de nouveau : pas ${agree(seen.none, 'redemandé', 'redemandés')} avant six mois.` : '',
      seen.down ? ` ${countOf(seen.down, 'volume', 'volumes')} à redemander dans sept jours : une source était en panne.` : '',
      seen.others ? ` ${countOf(seen.others, 'autre ouvrage', 'autres ouvrages')} selon les sources : voir « À remplir à la main ».` : '',
    ].join(''), seen.found ? el('div', { className: 'actions' }, el('button', { type: 'button', className: 'primary', onclick: onAnswers }, 'Voir les réponses')) : '', seen.errors.length ? el('details', {}, el('summary', {}, `${countOf(seen.errors.length, 'recherche')} sans réponse`),
      el('ul', { className: 'record-list' }, ...seen.errors.map((text) => el('li', {}, text)))) : '');
    refresh();
  });

  function refresh() {
    const waiting = waitingSearch().length;
    const count = Math.min(BATCH, waiting);
    start.disabled = running;
    start.textContent = waiting > count ? `Chercher pour ${count} volumes sur ${waiting.toLocaleString('fr')}` : `Chercher pour ${countOf(waiting, 'volume')}`;
    body.replaceChildren(
      waiting ? el('p', {}, 'Il y manque un champ que les sources connaissent peut-être. Les volumes trouvés passent dans « À valider ».') : el('p', {}, 'Rien à chercher pour le moment.'),
      waiting && navigator.onLine ? el('div', { className: 'actions' }, start) : '',
      waiting && !navigator.onLine ? el('p', { className: 'note' }, 'La recherche demande une connexion.') : '');
  }

  const node = el('section', { className: 'upkeep-card', 'aria-labelledby': 'upkeep-task' },
    el('h2', { id: 'upkeep-task', tabIndex: -1 }, 'Chercher dans les catalogues'), body, progress,
    explain(`Une seule recherche par volume, d'après son ISBN ou son EAN, pour tout ce qui lui manque (${Object.values(FIELD_LABELS).join(', ')}). Rien n'est enregistré dans la fiche sans votre validation, et un champ déjà rempli n'est jamais remplacé. Un volume cherché n'est pas redemandé avant six mois, ou sept jours si une source était en panne.${currentKeys().discogs ? '' : ' Le genre des disques demande un jeton Discogs (Chez vous → Avancé).'}`, false),
    compare.node);
  refresh();
  return { node, refresh: () => { refresh(); compare.refresh(); } };
}

/** Bouton « Comparer 10 fiches aux sources » : note accords et désaccords des fiches jamais contrôlées, sans rien changer. */
function compareBatch() {
  const status = el('p', { className: 'note', role: 'status' });
  const button = el('button', { type: 'button' });
  const waiting = () => getItems().filter((item) => !item.controle && codeOf(item) && !tried.has(item.id) && !isMusicType(item.type));
  const tried = new Set(); // ISBN inconnus des sources pendant cette visite
  const label = () => {
    const count = waiting().length;
    button.hidden = !count;
    button.textContent = `Comparer ${count > BATCH ? `${BATCH} fiches sur ${count.toLocaleString('fr')}` : plural(count, 'fiche')} aux sources`;
  };
  button.addEventListener('click', async () => {
    button.disabled = true;
    const batch = waiting().slice(0, BATCH);
    const seen = { conflits: 0, autres: [] };
    let done = 0;
    for (const [index, { id }] of batch.entries()) {
      const item = getItems().find((other) => other.id === id);
      if (!item) continue;
      status.textContent = `Comparaison ${index + 1} sur ${batch.length} : ${titleOf(item)}…`;
      tried.add(id);
      try {
        const outcome = compareToSources(item, await lookupGroups(codeOf(item)), today());
        if (outcome.status === 'mismatch') seen.autres.push(titleOf(item));
        // La fiche a pu changer pendant la recherche : on note sur sa version actuelle.
        const current = getItems().find((other) => other.id === id);
        // Inconnue des sources : notée comme contrôlée, pour ne pas les redemander à chaque visite.
        if (outcome.status === 'none' && current === item) saveItem({ ...item, controle: today() });
        if (outcome.item && current === item) {
          saveItem(outcome.item);
          if (outcome.status === 'found') done += 1;
          if (disagreements(outcome.item).length) seen.conflits += 1;
        }
      } catch {
        tried.delete(id); // panne : à refaire
      }
      if (index < batch.length - 1) await new Promise((resolve) => { setTimeout(resolve, PAUSE_MS); });
    }
    button.disabled = false;
    label();
    status.textContent = `${plural(done, 'fiche')} comparée${done > 1 ? 's' : ''}, ${countOf(seen.conflits, 'avec un désaccord', 'avec un désaccord', { none: 'aucune avec un désaccord' })}.${seen.autres.length
      ? ` ${countOf(seen.autres.length, 'autre ouvrage', 'autres ouvrages')} selon les sources : voir « À remplir à la main ».` : ''}`;
  });
  label();
  return {
    refresh: label,
    node: el('details', { className: 'why' }, el('summary', {}, 'Comparer aussi les fiches déjà remplies'),
      el('p', { className: 'note' }, 'Quand deux catalogues se contredisent (année, éditeur, titre…), la fiche garde la valeur du plus fiable et le désaccord vient dans « À valider ». Rien ne presse.'),
      el('div', { className: 'actions' }, button), status),
  };
}

/** Un groupe de doublons : ses fiches, et les deux réponses possibles. */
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
  return el('div', { className: 'card-duplicate' },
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
      }, 'Ce sont des exemplaires voulus')));
}

// --- La carte ---

/** Propositions, désaccords, confirmation : une ligne chacune. */
function lineNode({ cle, sorte, texte, sur, value, sources, field, conflict }, prefix) {
  if (sorte === 'desaccord') {
    return el('fieldset', { className: 'card-choice' }, el('legend', {}, `${COMPARED[conflict.field]}\u00a0: les sources se contredisent`),
      ...groupedValues(conflict.field, conflict.values).map(({ valeur, sources: from }, index) => {
        const id = `${prefix}-${conflict.field}-${index}`;
        const radio = el('input', { type: 'radio', id, name: `${prefix}-${conflict.field}`, checked: index === 0, 'data-choice': conflict.field });
        radio.choice = valeur;
        const names = from.map((name) => (name === 'manuel' ? 'votre fiche' : sourcePhrase(name))).join(', ');
        return el('div', { className: 'check' }, radio, el('label', { htmlFor: id }, valueText(conflict.field, valeur), el('span', { className: 'note' }, ` (${names})`)));
      }));
  }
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
  const label = field === 'auteurs' ? peopleLabel(item) : field === 'editeur' ? publisherLabel(item) : FIELD_NAMES[field];
  const known = { genre: () => genreSuggestions(getItems(), item.type), serie: () => names('serie', item), gamme: () => names('gamme', item), editeur: () => names('editeur', item) }[field]?.();
  const value = fieldText(item, field);
  return el('div', { className: 'field' }, el('label', { htmlFor: id }, label),
    el('input', { id, name: field, value, defaultValue: value, autocomplete: 'off', type: field === 'couvertureUrl' ? 'url' : 'text',
      ...(['isbn', 'ean', 'annee'].includes(field) ? { inputMode: 'numeric' } : {}), ...(known?.length ? { list: `${id}-list` } : {}) }),
    known?.length ? el('datalist', { id: `${id}-list` }, ...known.map((option) => el('option', { value: option }))) : '',
    field === 'auteurs' ? el('p', { className: 'note' }, 'Séparés par des virgules.') : '');
}
/** Valeurs déjà utilisées dans la même catégorie, pour ne pas les retaper. */
const names = (field, { type }) => [...new Set(getItems().filter((item) => item.type === type).map(({ meta }) => meta[field]?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));

const volumeHead = (item, ...text) => el('div', { className: 'upkeep-volume' },
  coverImage(item) ?? '', el('div', {}, el('p', {}, el('strong', {}, titleOf(item))),
    el('p', { className: 'note' }, [CATEGORY_LABELS[item.type], item.meta.auteurs?.join(', '), codeOf(item)].filter(Boolean).join(' · ')), ...text));

let cardCount = 0; // identifiants uniques d'une carte à l'autre
/** Une carte ; act : { save, later, leave, rerender }. */
function cardNode(card, act) {
  const { item, lignes, problemes, champs, doublon } = card;
  const prefix = `card${(cardCount += 1)}`;
  const title = (text) => el('div', { className: 'upkeep-head' }, el('h2', { id: 'upkeep-task', tabIndex: -1 }, text));
  const later = el('button', { type: 'button', className: 'link', onclick: () => act.later(card) }, 'Plus tard');
  const open = el('a', { href: '#/', onclick: () => queueRecordOpen(item.id) }, 'Ouvrir la fiche');

  if (isSingleGenre(card)) { // S110 : un genre seul se tranche d'un glissement, ou par deux boutons équivalents
    const { cle, proposal } = lignes[0];
    const sheet = el('div', { className: 'swipe-card', 'data-salle': salleOf(item.type) },
      el('span', { className: 'swipe-stamp is-keep', 'aria-hidden': 'true' }, 'Gardé'),
      el('span', { className: 'swipe-stamp is-drop', 'aria-hidden': 'true' }, 'Écarté'),
      volumeHead(item, el('p', { className: 'swipe-genre' }, proposal.genre), el('p', {}, unbreakable(capitalize(proposal.raison)))));
    const decide = attachSwipe(sheet, (outcome) => act.save(card, { coches: new Set(outcome === 'garder' ? [cle] : []) }));
    return el('section', { className: 'upkeep-card', 'aria-labelledby': 'upkeep-task' }, title('Un genre à trancher'), sheet,
      el('p', { className: 'note' }, 'Glissez à droite pour le garder, à gauche pour l\'écarter : il ne sera plus proposé pour ce volume.'),
      el('div', { className: 'actions swipe-actions' },
        el('button', { type: 'button', onclick: () => decide('ecarter') }, 'Écarter'),
        el('button', { type: 'button', onclick: () => decide('garder') }, `Garder : ${proposal.genre}`), later));
  }

  const alert = el('p', { className: 'card-error', role: 'alert' });
  const proposals = lignes.filter(({ sorte }) => sorte !== 'autre');
  const confirm = lignes.filter(({ sorte }) => sorte === 'autre');
  const form = el('form', { className: 'upkeep-card', 'aria-labelledby': 'upkeep-task', noValidate: true },
    title(doublon && !proposals.length && !champs.length ? 'Un doublon\u00a0?' : proposals.length ? 'Est-ce juste\u00a0?' : 'À remplir'), volumeHead(item),
    doublon ? duplicateEntry(doublon, act.rerender) : '',
    proposals.length ? el('div', { className: 'card-lines' }, ...proposals.map((line) => lineNode(line, prefix))) : '',
    ...problemes.map(({ anomalie, texte }) => el('p', { className: 'card-problem' }, anomalie === 'incomplet' ? '' : el('strong', {}, `${ANOMALIES[anomalie].titre}. `), unbreakable(texte))),
    confirm.length ? el('div', { className: 'card-lines' }, ...confirm.map((line) => lineNode(line, prefix))) : '',
    champs.length ? el('div', { className: 'card-fields' }, ...champs.map((field) => fieldNode(item, field, prefix))) : '',
    alert,
    el('div', { className: 'actions' },
      proposals.length || confirm.length || champs.length ? el('button', { className: 'primary' }, 'Enregistrer et suivant') : '',
      doublon && !proposals.length && !champs.length ? '' : el('button', { type: 'button', onclick: () => act.leave(card) }, 'Laisser tel quel'), later, open));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    alert.textContent = '';
    const coches = new Set([...form.querySelectorAll('[data-line]:checked')].map((box) => box.dataset.line));
    const choix = Object.fromEntries([...form.querySelectorAll('[data-choice]:checked')].map((radio) => [radio.dataset.choice, radio.choice]));
    const saisies = Object.fromEntries([...form.querySelectorAll('.card-fields input')].filter((input) => input.value.trim() !== input.defaultValue.trim()).map((input) => [input.name, input.value]));
    try {
      act.save(card, { coches, choix, saisies });
    } catch (error) {
      alert.textContent = error.message;
    }
  });
  return form;
}

// --- La pile en liste ---

const safeLines = ({ lignes }) => lignes.filter(({ sur }) => sur);
const summaryOf = ({ lignes, problemes, doublon }) => [
  ...lignes.filter(({ sorte }) => sorte !== 'autre').map(({ sorte, texte, conflict }) => (sorte === 'desaccord' ? `désaccord sur ${{ titre: 'le titre', auteurs: 'l\'auteur', editeur: 'l\'éditeur', annee: 'l\'année', pages: 'les pages', tome: 'le tome', langue: 'la langue' }[conflict.field]}` : texte)),
  ...problemes.map(({ texte }) => texte.replace(/\.$/, '')), doublon ? 'doublon possible' : '',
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

export function renderMaintenance(root) {
  const editable = canEditLibrary();
  let quiet = false; // plusieurs écritures pour un seul geste : un seul dessin
  let shownCard = null; // carte affichée : gardée telle quelle tant qu'elle ne change pas, une saisie peut être en cours
  const tabs = el('div', { className: 'piles', role: 'group', 'aria-label': 'Piles' });
  const place = el('div');
  const list = el('details', { className: 'upkeep-all', open: visit.listOpen, ontoggle: () => { if (visit.listOpen !== list.open) { visit.listOpen = list.open; render(); } } });
  const aside = el('div');
  const search = editable ? searchSection({ compare: compareBatch(), onAnswers: () => { visit.pile = 'valider'; visit.current.valider = null; render(); focusCard(); } }) : null;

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
    visit.pile = pile;
    visit.current[pile] = following;
    offerUndo(message, () => {
      write(before, memory);
      visit.pile = pile;
      visit.current[pile] = back;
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
    show(pile, id) { visit.pile = pile; visit.current[pile] = id; render(); focusCard(); },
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
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const piles = pilesNow();
    if (!visit.pile) visit.pile = PILES.find((name) => piles[name].length) ?? 'valider';
    const pile = visit.pile;
    const cards = piles[pile];
    tabs.replaceChildren(...PILES.map((name) => el('button', { type: 'button', id: `pile-tab-${name}`, className: 'pile-tab', 'aria-pressed': String(name === pile), onclick: () => { visit.pile = name; visit.current[name] = null; render(); } },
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
      const card = cards.find(({ item }) => item.id === visit.current[pile]) ?? cards[0];
      visit.current[pile] = card.item.id;
      const key = JSON.stringify([pile, card.item.id, card.lignes.map(({ cle, texte }) => [cle, texte]), card.champs, card.problemes, card.doublon?.items.map(({ id }) => id)]);
      if (shownCard?.key !== key || shownCard.item !== card.item) {
        shownCard = { key, item: card.item };
        place.replaceChildren(cardNode(card, act));
      }
    }
    const rows = pile === 'chercher' ? cards.map((item) => ({ item, lignes: [], problemes: [], doublon: null })) : cards;
    list.hidden = !rows.length;
    list.replaceChildren(el('summary', {}, `Toute la pile (${rows.length.toLocaleString('fr')})`), visit.listOpen ? listNode(pile, rows, editable && pile !== 'chercher', act) : '');
    aside.replaceChildren(editable ? asideSection(getItems()) : '');
    // Un redessin (réponse d'une recherche, autre appareil) ne fait pas perdre sa place au clavier.
    if (focused && !focused.isConnected && focused.id) document.getElementById(focused.id)?.focus({ preventScroll: true });
  }

  root.replaceChildren(el('h1', {}, 'Entretien'), tabs, place, list, aside,
    el('p', { className: 'note' }, 'Ailleurs : ', el('a', { href: '#/serie' }, 'tomes manquants'), ', ', el('a', { href: '#/gamme' }, 'gammes'), ', ', el('a', { href: '#/inventaire' }, 'cotes et volumes à estimer'), '.'));
  render();
  return subscribe(() => {
    // Pas de redessin pendant une confirmation de suppression.
    if (!root.querySelector('[data-confirm]')) render();
  });
}
