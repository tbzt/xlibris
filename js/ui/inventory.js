// Écrans Inventaire (S16) et Entretien (S25). Inventaire : liste imprimable des volumes possédés (assurance).
// Entretien : tomes manquants, doublons, fiches à compléter, genres à trouver, cotes des disques.

import { localDay } from '../day.js';
import { FIELD_LABELS, applyCompletion, codeOf, completionFor, describeFields, findingOf, markSearched, toSearch, withFinding, withoutFinding } from '../completion.js';
import { deduceGenre, genreIndex, withDeducedGenre } from '../deduce.js';
import { findDuplicates, markWanted, unmarkWanted } from '../duplicates.js';
import { markManual } from '../item-edit.js';
import { withVolume } from '../volume.js';
import { toEstimate } from '../estimation.js';
import { STALE_DAYS, quotesOverview, refreshQuote, staleQuotes } from '../market.js';
import { SOURCE_LABELS, currentKeys, lookupGroups, lookupReport } from '../sources/index.js';
import { rangesOf } from '../ranges.js';
import { formatNumbers, missingTomes, seriesDocId, wishlistTome } from '../series.js';
import { seriesHref } from './series-album.js';
import { CATEGORY_LABELS, RAYON_LABELS, categoryOf, isMusicType, rayonOf } from '../catalog.js';
import { POSSESSION_LABELS, SUPPORT_LABELS } from '../schema.js';
import { addItems, canEditLibrary, getItems, getLibrary, getSignature, getUpkeep, putItems, saveItem, saveUpkeep, subscribe } from '../store.js';
import { salleOf } from '../style.js';
import { attachSwipe } from './swipe-card.js';
import { coverImage } from './cover.js';
import { IN_A_ROW, LATER_DAYS, findingKey, isLeft, isPostponed, isRefused, justSearched, leaveAsIs, pickTask, postpone, refuseGenre, resume, setAside } from '../upkeep.js';
import { el } from './dom.js';
import { signature } from './plate.js';
import { disagreements, settleField } from '../evidence.js';
import { ANOMALIES, diagnose, harmonize, markNormal, unmarkNormal, withSuspicion } from '../diagnosis.js';
import { applyBulk } from '../bulk.js';
import { compareToSources } from '../recheck.js';
import { queueRecordOpen } from './collection.js';
import { disagreementList, disagreementText } from './trust-view.js';
import { deleteWithUndo, offerUndo, offerUndoAdd } from './undo.js';
import { formatDay, plural } from './view-helpers.js';
import { agree, capitalize, countOf } from '../words.js';

const today = () => localDay();
const money = (amount) => amount.toLocaleString('fr', { style: 'currency', currency: 'EUR' });
const titleOf = ({ meta }) => `${meta.titre}${meta.tome ? `, tome ${meta.tome}` : ''}`;

/** Fourchette d'estimation en euros, ou null (une estimation n'existe qu'avec une annonce sourcée). */
function estimateOf({ estimation }) {
  if (!estimation || (estimation.devise && estimation.devise !== 'EUR') || !Number.isFinite(estimation.min)) return null;
  return { min: estimation.min, max: Number.isFinite(estimation.max) ? estimation.max : estimation.min };
}

const rangeText = (range) => (range.min === range.max ? money(range.min) : `${money(range.min)} à ${money(range.max)}`);

/**
 * Colonnes de l'inventaire. S42 (revue design n° 4, D23, D24) : une colonne vide dans toute une catégorie n'est pas
 * montrée (écran et impression) ; sur téléphone, chaque ligne devient une carte : titre, puis « auteur · éditeur ·
 * année » (byline), puis les seuls champs remplis, avec leur intitulé (css/base.css).
 */
const INVENTORY_COLUMNS = [
  { label: 'Auteur(s)', byline: true, value: (item) => item.meta.auteurs?.join(', ') },
  { label: 'Éditeur', byline: true, value: (item) => item.meta.editeur },
  { label: 'Année', byline: true, value: (item) => (item.meta.annee ? String(item.meta.annee) : '') },
  { label: 'ISBN / EAN', value: (item) => item.ids?.isbn ?? item.ids?.ean },
  { label: 'Support', value: (item) => item.supports.map((support) => SUPPORT_LABELS[support]).join(', ') },
  { label: 'Emplacement', value: (item) => item.manuel?.emplacement },
  { label: 'État', value: (item) => item.manuel?.etat },
  { label: 'Prix payé', number: true, value: (item) => (Number.isFinite(item.manuel?.prixPaye) ? money(item.manuel.prixPaye) : '') },
  { label: 'Estimation', number: true, value: (item) => { const estimate = estimateOf(item); return estimate ? rangeText(estimate) : ''; } },
];

/** Carte de chiffre ; un total nul (« 0,00 € », « — ») passe en retrait, comme au Bilan (S40, D11). */
const figure = (value, label, note) => el('div', { className: /[1-9]/.test(value) ? 'stat' : 'stat is-zero' },
  el('span', { className: 'stat-value' }, value), el('span', { className: 'stat-label' }, label), note ? el('span', { className: 'note' }, note) : '');

/** Inventaire des volumes possédés, par rayon et catégorie (S27) puis par titre : tableau imprimable, totaux. */
function inventoryTable(items) {
  const owned = items.filter(({ possession }) => possession === 'possede')
    .sort((a, b) => categoryOf(a).rank - categoryOf(b).rank || titleOf(a).localeCompare(titleOf(b), 'fr', { numeric: true }));
  const paid = owned.filter(({ manuel }) => Number.isFinite(manuel?.prixPaye));
  const estimated = owned.map(estimateOf).filter(Boolean);
  const totalPaid = paid.reduce((sum, { manuel }) => sum + manuel.prixPaye, 0);
  const totalMin = estimated.reduce((sum, { min }) => sum + min, 0);
  const totalMax = estimated.reduce((sum, { max }) => sum + max, 0);
  const byCategory = new Map();
  for (const item of owned) {
    const { key, plural: name, rayon } = categoryOf(item);
    if (!byCategory.has(key)) byCategory.set(key, { caption: `${RAYON_LABELS[rayon]} › ${name}`, list: [] });
    byCategory.get(key).list.push(item);
  }
  const none = { none: 'aucun volume' };

  return el('div', { className: 'inventory' },
    el('div', { className: 'print-only inventory-head' }, signature(getSignature()), el('p', {}, `${getLibrary()?.nom ?? 'Bibliothèque'} — inventaire au ${formatDay(today())}`)),
    el('div', { className: 'stats-grid' },
      figure(owned.length.toLocaleString('fr'), agree(owned.length, 'volume possédé', 'volumes possédés')),
      figure(money(totalPaid), 'prix payés', `${countOf(paid.length, 'volume', 'volumes', none)} sur ${owned.length.toLocaleString('fr')} avec un prix saisi`),
      figure(estimated.length ? rangeText({ min: totalMin, max: totalMax }) : '—', 'estimation indicative',
        estimated.length ? `${countOf(estimated.length, 'volume estimé', 'volumes estimés')}, d'après des annonces sourcées` : 'aucun volume estimé (il faut des annonces sourcées)')),
    ...[...byCategory.values()].map(({ caption, list }) => {
      const columns = INVENTORY_COLUMNS.filter(({ value }) => list.some((item) => value(item)));
      // Rôles explicites : sur téléphone le tableau est affiché en cartes (display: block), qui effacerait sa sémantique.
      return el('table', { className: 'inventory-table', role: 'table' },
        el('caption', {}, `${caption} (${list.length.toLocaleString('fr')})`),
        el('thead', {}, el('tr', { role: 'row' }, ...['Titre', ...columns.map(({ label }) => label)].map((label) => el('th', { scope: 'col', role: 'columnheader' }, label)))),
        el('tbody', {}, ...list.map((item) => el('tr', { role: 'row' },
          el('th', { scope: 'row', role: 'rowheader' }, titleOf(item)),
          ...columns.map(({ label, value, byline, number }) => el('td', {
            className: [byline && 'byline', number && 'number'].filter(Boolean).join(' '),
            'data-label': label,
            role: 'cell',
          }, value(item) ?? ''))))));
    }));
}

/**
 * Explication d'une rubrique (S34, revue n° 2, R9) : visible quand la rubrique a du travail à proposer ;
 * repliée sous « Comment ? » quand tout va bien, pour qu'une rubrique vide tienne en une ligne.
 */
// S40 (revue design n° 3, D12) : une rubrique sans travail (paragraphe .clear-note) tient en une ligne cochée,
// mise en forme dans css/base.css (section:has(> .clear-note)).
const explain = (text, busy) => (busy
  ? el('p', { className: 'note' }, text)
  : el('details', { className: 'why' }, el('summary', {}, 'Comment ?'), el('p', { className: 'note' }, text)));

// --- Les deux réponses de l'Entretien (S113) ---

/** « Plus tard » : volumes (ou série) mis de côté trente jours, dans toutes les rubriques. */
function putOff(keys, name) {
  const before = getUpkeep() ?? null;
  saveUpkeep(postpone(before, keys, today()));
  offerUndo(`${name} : de retour dans ${LATER_DAYS} jours.`, () => saveUpkeep(before ?? {}));
}
/** « Laisser tel quel » : cette proposition ne revient plus. */
function leave(key, { id = '', texte }, name) {
  const before = getUpkeep() ?? null;
  saveUpkeep(leaveAsIs(before, key, { id, texte }, today()));
  offerUndo(`${name} : laissé tel quel.`, () => saveUpkeep(before ?? {}));
}
const lineButton = (label, name, onclick) => el('button', { type: 'button', className: 'link', 'aria-label': `${label} : ${name}`, onclick }, label);

/** Séries incomplètes, avec ajout en wishlist des tomes manquants. */
function missingSection(series, editable) {
  const add = (entry, numbers, button) => {
    const ids = addItems(numbers.map((number) => wishlistTome(entry.modele, number, today())));
    button.disabled = true;
    button.textContent = numbers.length > 1 ? `${numbers.length} tomes ajoutés en wishlist` : 'Ajouté en wishlist';
    offerUndoAdd(`${entry.serie} : ${button.textContent.toLowerCase()}.`, ids);
  };
  return el('section', { 'aria-labelledby': 'inventory-missing', className: 'no-print' },
    el('h2', { id: 'inventory-missing' }, 'Tomes manquants'),
    series.length ? el('ul', { className: 'missing-list' }, ...series.map((entry) => {
      const button = el('button', { type: 'button' }, entry.manquants.length > 1 ? `Ajouter les ${entry.manquants.length} en wishlist` : `Ajouter le tome ${entry.manquants[0]} en wishlist`);
      button.addEventListener('click', () => add(entry, entry.manquants, button));
      return el('li', {},
        el('a', { href: seriesHref(seriesDocId(entry.modele)) }, el('strong', {}, entry.serie)), ` (${CATEGORY_LABELS[entry.type] ?? ''}) — possédés : ${formatNumbers(entry.possedes)}`, // S106 : vers l'album
        entry.wishlist.length ? ` ; en wishlist : ${formatNumbers(entry.wishlist)}` : '',
        entry.attendus.length ? ` ; ${entry.attendus.length > 1 ? 'attendus' : 'attendu'} : ${formatNumbers(entry.attendus)}` : '',
        el('br'), `Manquent : ${formatNumbers(entry.manquants)}`,
        editable ? el('div', { className: 'actions' }, button,
          lineButton('Plus tard', entry.serie, () => putOff([seriesKeyOf(entry)], entry.serie)),
          lineButton('Laisser tel quel', entry.serie, () => leave(seriesKeyOf(entry), { texte: `« ${entry.serie} » : tomes manquants` }, entry.serie))) : '');
    })) : el('p', { className: 'clear-note' }, 'Aucun tome manquant.'),
    explain('D\'après les champs « Série » et « Tome » des fiches (tomes numérotés seulement) : chaque série possédée doit être complète jusqu\'à son dernier tome numéroté. Les tomes parus après le dernier possédé ne sont pas connus de l\'application.', series.length));
}

const seriesKeyOf = (entry) => `serie:${seriesDocId(entry.modele)}`;

/** Gammes de jeu de rôle (S55) : elles ont leur écran, où se lisent les listes. */
function rangesSection(items) {
  const count = rangesOf(items).length;
  return count ? el('p', { className: 'no-print' }, el('a', { href: '#/gamme' }, countOf(count, 'gamme de jeu de rôle', 'gammes de jeu de rôle')), ' : volumes possédés et manquants.') : '';
}

const BATCH = 10;
const PAUSE_MS = 1100; // MusicBrainz demande au plus une requête par seconde
const FINDINGS_SHOWN = 20;
const failed = new Set(); // aucune source n'a répondu pendant cette visite : on passe aux suivants
const unticked = new Set(); // champs décochés, gardés d'un dessin à l'autre : « idVolume:champ »

/** Réponses des sources à valider : [{ item, finding }]. */
const findingsOf = (items, upkeep) => items.filter(({ id, trouve }) => trouve && !isPostponed(upkeep, id, today()))
  .map((item) => ({ item, finding: findingOf(item, (field, value) => isLeft(upkeep, findingKey(item.id, field, value))) }))
  .filter(({ finding }) => finding);
const waitingSearch = (items, upkeep) => toSearch(items, today()).filter(({ id }) => !failed.has(id) && !isPostponed(upkeep, id, today()));

/**
 * Compléter les fiches (S113) : une seule recherche par volume, pour tout ce qui lui manque. Les réponses sont gardées sur la fiche
 * (trouve) jusqu'à ce qu'on les valide, d'une visite à l'autre ; un volume cherché, même complété en partie, attend six mois.
 */
function searchSection(editable) {
  const progress = el('p', { id: 'search-progress', className: 'note', role: 'status', tabIndex: -1 });
  const body = el('div');
  const start = el('button', { type: 'button' });
  let running = false;

  start.addEventListener('click', async () => {
    if (running) return;
    running = true;
    const batch = waitingSearch(getItems(), getUpkeep()).slice(0, BATCH);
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
        if (completion.status === 'found' && findingsOf([next], getUpkeep()).length) {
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
      seen.others ? ` ${countOf(seen.others, 'autre ouvrage', 'autres ouvrages')} selon les sources : voir « Peut-être un autre ouvrage ».` : '',
    ].join(''), seen.errors.length ? el('details', {}, el('summary', {}, `${countOf(seen.errors.length, 'recherche')} sans réponse`),
      el('ul', { className: 'record-list' }, ...seen.errors.map((text) => el('li', {}, text)))) : '');
    refresh();
  });

  /** Enregistre les champs cochés ; ce qui est décoché est refusé pour ce volume (une autre valeur sera proposée). */
  function settle(entries, keep = (item, field) => !unticked.has(`${item.id}:${field}`)) {
    const memory = getUpkeep() ?? null;
    let upkeep = memory;
    let filled = 0;
    const after = entries.map(({ item, finding }) => {
      const chosen = Object.keys(finding.fields).filter((field) => keep(item, field));
      for (const [field, value] of Object.entries(finding.fields)) {
        if (!chosen.includes(field)) upkeep = leaveAsIs(upkeep, findingKey(item.id, field, value), { id: item.id, texte: describeFields({ [field]: value }) }, today());
        unticked.delete(`${item.id}:${field}`);
      }
      if (chosen.length) filled += 1;
      return withoutFinding(applyCompletion(item, finding, chosen));
    });
    if (upkeep !== memory) saveUpkeep(upkeep);
    putItems(after);
    offerUndo(filled ? `${countOf(filled, 'fiche complétée', 'fiches complétées')}.` : `${entries.length > 1 ? `${entries.length} volumes` : titleOf(entries[0].item)} : laissé${entries.length > 1 ? 's' : ''} tel${entries.length > 1 ? 's' : ''} quel${entries.length > 1 ? 's' : ''}.`, () => {
      putItems(entries.map(({ item }) => item));
      if (upkeep !== memory) saveUpkeep(memory ?? {});
    });
  }

  function findingLine({ item, finding }) {
    const boxes = Object.entries(finding.fields).map(([field, value]) => {
      const id = `finding-${item.id}-${field}`;
      const mark = `${item.id}:${field}`;
      const box = el('input', { type: 'checkbox', id, checked: !unticked.has(mark), disabled: !editable, onchange: () => unticked[box.checked ? 'delete' : 'add'](mark) });
      return el('span', { className: 'check' }, box, el('label', { htmlFor: id }, describeFields({ [field]: value })));
    });
    const from = finding.sources.map(({ nom }) => SOURCE_LABELS[nom] ?? nom).join(', ');
    return el('li', {},
      el('p', {}, el('strong', {}, titleOf(item)), el('span', { className: 'note' }, ` — ${codeOf(item)}, d'après ${from}`)),
      finding.fields.couvertureUrl ? el('img', { src: finding.fields.couvertureUrl, alt: '', className: 'completion-cover', loading: 'lazy', referrerPolicy: 'no-referrer' }) : '',
      el('div', { className: 'completion-fields' }, ...boxes),
      editable ? el('div', { className: 'actions' },
        lineButton('Plus tard', titleOf(item), () => putOff([item.id], titleOf(item))),
        lineButton('Laisser tel quel', titleOf(item), () => settle([{ item, finding }], () => false))) : '');
  }

  function refresh() {
    const items = getItems();
    const found = findingsOf(items, getUpkeep());
    const shown = found.slice(0, FINDINGS_SHOWN);
    const waiting = waitingSearch(items, getUpkeep()).length;
    const count = Math.min(BATCH, waiting);
    start.disabled = running;
    start.className = found.length ? '' : 'primary';
    start.textContent = waiting > count ? `Chercher pour ${count} volumes sur ${waiting.toLocaleString('fr')}` : `Chercher pour ${countOf(waiting, 'volume')}`;
    body.replaceChildren(
      found.length ? el('p', {}, `${countOf(found.length, 'réponse à valider', 'réponses à valider')}.${editable ? ' Décochez ce qui est faux : ce ne sera plus proposé.' : ''}`) : '',
      found.length ? el('ul', { className: 'completion-list' }, ...shown.map(findingLine)) : '',
      found.length > shown.length ? el('p', { className: 'note' }, `… et ${plural(found.length - shown.length, 'autre réponse')}, après celles-ci.`) : '',
      found.length && editable ? el('div', { className: 'actions' }, el('button', { type: 'button', className: 'primary', onclick: () => settle(shown) }, 'Enregistrer les champs cochés')) : '',
      waiting ? el('p', {}, `${countOf(waiting, 'volume', 'volumes')} à chercher : il y manque un champ que les sources connaissent peut-être (auteur, éditeur, année, couverture, genre, série, tome ou gamme).`) : '',
      !found.length && !waiting ? el('p', { className: 'clear-note' }, 'Rien à chercher.') : '',
      waiting && editable && navigator.onLine ? el('div', { className: 'actions' }, start) : '',
      waiting && editable && !navigator.onLine ? el('p', { className: 'note' }, 'La recherche demande une connexion.') : '');
  }

  const node = el('section', { 'aria-labelledby': 'inventory-search', className: 'no-print' },
    el('h2', { id: 'inventory-search' }, 'Compléter les fiches'), body, progress,
    explain(`Une seule recherche par volume, d'après son ISBN ou son EAN, pour tout ce qui lui manque (${Object.values(FIELD_LABELS).join(', ')}). Les réponses restent ici jusqu'à ce que vous les validiez ; un champ déjà rempli n'est jamais remplacé. Un volume cherché n'est pas redemandé avant six mois, ou sept jours si une source était en panne.${currentKeys().discogs ? '' : ' Le genre des disques demande un jeton Discogs (Réglages → Avancé).'}`, 0));
  refresh();
  return { node, refresh };
}

const PROPOSALS_SHOWN = 30;

/** Ce que la bibliothèque dit d'elle-même (S54), sans interroger personne : genre des autres tomes, tome resté dans le titre. */
function localProposals(items, refusals = null) {
  const index = genreIndex(items);
  const genres = items.map((item) => ({ item, found: deduceGenre(item, items, index) }))
    .filter(({ item, found }) => found && !isRefused(refusals, item.id, found.genre)) // S110 : un genre écarté ne revient pas
    .map(({ item, found }) => ({
    item,
    kind: 'genre', genre: found.genre, // S110 : se tranche d'un glissement
    raison: `comme ${found.nombre > 1 ? `vos ${found.nombre} autres volumes` : 'votre autre volume'} ${found.raison}`,
    text: `${found.genre}, comme ${found.nombre > 1 ? `vos ${found.nombre} autres volumes` : 'votre autre volume'} ${found.raison}`,
    apply: (current) => withDeducedGenre(current, found, today()),
  }));
  const volumes = items.filter(({ type, meta }) => !isMusicType(type) && rayonOf({ type }) !== 'films' && withVolume(meta) !== meta).map((item) => {
    const meta = withVolume(item.meta);
    return {
      item, cle: `tome:${item.id}`,
      text: `titre « ${meta.titre} », série « ${meta.serie} », tome ${meta.tome}`,
      apply: (current) => {
        const next = withVolume(current.meta);
        const changed = ['titre', 'serie', 'tome'].filter((field) => next[field] !== current.meta[field]);
        return { ...current, meta: next, sources: markManual(current.sources ?? [], changed, today()) };
      },
    };
  });
  // S63 : une série écrite de deux façons, ou un manga rangé en bande dessinée ; la catégorie, moins sûre, n'est pas cochée.
  const uniform = harmonize(items).map(({ item, champ, valeur, nombre }) => (champ === 'type' ? {
    item, unsure: true, cle: `accord:${item.id}:type:${valeur}`,
    text: `à ranger en ${CATEGORY_LABELS[valeur]}, comme ${nombre > 1 ? `${nombre} autres tomes` : 'un autre tome'} de « ${item.meta.serie.trim()} »`,
    apply: (current) => applyBulk([current], 'type', valeur, today()).changed[0]?.after ?? current,
  } : {
    item, cle: `accord:${item.id}:${champ}:${valeur}`,
    text: `${champ === 'serie' ? 'série' : 'gamme'} « ${item.meta[champ].trim()} », écrite « ${valeur} » ailleurs`,
    apply: (current) => {
      const alsoTitle = current.meta.titre === current.meta[champ]; // titre repris du nom de la série : ils restent les mêmes
      return { ...current, meta: { ...current.meta, [champ]: valeur, ...(alsoTitle ? { titre: valeur } : {}) }, sources: markManual(current.sources ?? [], alsoTitle ? [champ, 'titre'] : [champ], today()) };
    },
  }));
  return [...[...volumes, ...uniform].filter(({ cle }) => !isLeft(refusals, cle)), ...genres];
}

/** Une proposition écartée pour de bon : un genre (S110) ou une correction (S113). */
function leaveProposal({ item, kind, genre, cle, text }) {
  if (kind !== 'genre') { leave(cle, { id: item.id, texte: text }, titleOf(item)); return; }
  const before = getUpkeep() ?? null;
  saveUpkeep(refuseGenre(before, item.id, genre));
  offerUndo(`${titleOf(item)} : ${genre} écarté.`, () => saveUpkeep(before ?? {}));
}

/** Un guillemet ne reste pas seul en bout de ligne. */
const unbreakable = (text) => text.replaceAll('« ', '«\u00a0').replaceAll(' »', '\u00a0»');

/** Propositions cochées, appliquées ensemble et annulables ensemble. */
function localSection(proposals, editable, rerender) {
  const boxes = proposals.slice(0, PROPOSALS_SHOWN).map((proposal, index) => {
    const id = `local-${index}`;
    const box = el('input', { type: 'checkbox', id, checked: !proposal.unsure });
    return { ...proposal, box, node: el('li', { className: 'check' }, editable ? box : '', el('label', { htmlFor: id }, el('strong', {}, titleOf(proposal.item)), ` — ${unbreakable(proposal.text)}`),
      editable ? lineButton('Laisser tel quel', titleOf(proposal.item), () => leaveProposal(proposal)) : '') };
  });
  const apply = el('button', { type: 'button', className: 'primary' }, 'Appliquer les propositions cochées');
  apply.addEventListener('click', () => {
    const before = boxes.filter(({ box }) => box.checked);
    // Relu volume par volume : deux propositions peuvent viser la même fiche.
    const next = new Map(before.map(({ item }) => [item.id, item]));
    for (const { item, apply: change } of before) next.set(item.id, change(next.get(item.id)));
    const previous = [...new Map(before.map(({ item }) => [item.id, item])).values()];
    putItems([...next.values()]);
    if (before.length) offerUndo(`${plural(before.length, 'proposition')} appliquée${before.length > 1 ? 's' : ''}.`, () => putItems(previous));
    rerender();
  });
  return el('section', { 'aria-labelledby': 'inventory-local', className: 'no-print' },
    el('h2', { id: 'inventory-local' }, 'D\'après vos autres volumes'),
    boxes.length ? el('ul', { className: 'local-list' }, ...boxes.map(({ node }) => node)) : el('p', { className: 'clear-note' }, 'Rien à proposer.'),
    proposals.length > PROPOSALS_SHOWN ? el('p', { className: 'note' }, `… et ${plural(proposals.length - PROPOSALS_SHOWN, 'autre proposition')}, après celles-ci.`) : '',
    boxes.length && editable ? el('div', { className: 'actions' }, apply) : '',
    explain('Aucune source n\'est interrogée. Le genre vient des autres tomes de la série ou de la gamme, sinon d\'au moins deux livres du même auteur, et seulement s\'ils sont tous d\'accord ; il est noté « déduit » et reste modifiable. Un tome resté dans le titre (« Blacksad - Tome 2 ») rejoint les champs Série et Tome.', boxes.length));
}

const CONFLICTS_SHOWN = 20;

/** Désaccords entre sources (S53), à trancher d'un geste ; comparaison par lots des fiches jamais contrôlées. */
function conflictsSection(items, editable, compare) {
  const list = items.map((item) => ({ item, conflicts: item.verifie?.desaccord || isPostponed(getUpkeep(), item.id, today()) ? [] : disagreements(item) })).filter(({ conflicts }) => conflicts.length)
    .sort((a, b) => titleOf(a.item).localeCompare(titleOf(b.item), 'fr', { numeric: true }));
  const pick = (item) => (field, valeur) => {
    saveItem(settleField(item, field, valeur, today()));
    offerUndo(`${titleOf(item)} : votre choix est gardé.`, () => saveItem(item));
  };
  return el('section', { 'aria-labelledby': 'inventory-conflicts', className: 'no-print' },
    el('h2', { id: 'inventory-conflicts' }, 'Désaccords entre sources'),
    list.length ? el('ul', { className: 'missing-list' }, ...list.slice(0, CONFLICTS_SHOWN).map(({ item, conflicts }) => el('li', {},
      el('strong', {}, titleOf(item)),
      editable ? el('div', {}, disagreementList(item, pick(item)), lineButton('Laisser tel quel', titleOf(item), () => setNormal([item], 'desaccord'))) : el('span', { className: 'note' }, ` — ${conflicts.map(disagreementText).join(' ; ')}`))))
      : el('p', { className: 'clear-note' }, 'Aucun désaccord connu.'),
    list.length > CONFLICTS_SHOWN ? el('p', { className: 'note' }, `… et ${plural(list.length - CONFLICTS_SHOWN, 'autre fiche')}.`) : '',
    editable ? compare : '',
    explain('Quand deux catalogues se contredisent (année, éditeur, titre…), la fiche garde la valeur du plus fiable et note l\'autre. Rien ne presse : trancher ici fait de votre choix une saisie, qu\'aucune recherche ne remettra en cause.', list.length));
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
      ? ` ${countOf(seen.autres.length, 'autre ouvrage', 'autres ouvrages')} selon les sources : voir en haut de l'écran.` : ''}`;
  });
  label();
  return el('div', {}, el('div', { className: 'actions' }, button), status);
}

const QUOTE_BATCH = 20;

/** Cotes Discogs des disques : total, plus fortes variations, actualisation des cotes anciennes par lots. */
function quotesSection(items, editable) {
  const discs = items.filter(({ type }) => isMusicType(type));
  if (!discs.length) return '';
  const { total, cotes, moves } = quotesOverview(items);
  const stale = staleQuotes(items, today());
  const keys = currentKeys();
  const progress = el('p', { className: 'note', role: 'status' });
  const start = el('button', { type: 'button' }, `Actualiser ${Math.min(QUOTE_BATCH, stale.length)} cote${stale.length > 1 ? 's' : ''} (relevés de plus de ${STALE_DAYS} jours ou absents)`);
  start.addEventListener('click', async () => {
    start.disabled = true;
    const batch = stale.slice(0, QUOTE_BATCH);
    let quoted = 0;
    const problems = [];
    for (const [index, item] of batch.entries()) {
      progress.textContent = `Discogs ${index + 1} sur ${batch.length} : ${titleOf(item)}…`;
      try {
        const result = await refreshQuote(item, keys, today());
        if (result.item !== item) saveItem(result.item);
        if (result.quoted) quoted += 1;
        else problems.push(`${titleOf(item)} : aucun exemplaire en vente`);
      } catch (error) {
        problems.push(`${titleOf(item)} : ${error.message}`);
      }
      if (index < batch.length - 1) await new Promise((resolve) => { setTimeout(resolve, PAUSE_MS); });
    }
    progress.replaceChildren(`${plural(quoted, 'cote')} relevée${quoted > 1 ? 's' : ''} sur ${batch.length}.`,
      problems.length ? el('details', {}, el('summary', {}, `${plural(problems.length, 'disque')} sans cote`),
        el('ul', { className: 'record-list' }, ...problems.map((text) => el('li', {}, text)))) : '');
  });
  return el('section', { 'aria-labelledby': 'inventory-quotes', className: 'no-print' },
    el('h2', { id: 'inventory-quotes' }, 'Cotes des disques'),
    el('p', {}, cotes
      ? `${plural(cotes, 'disque')} coté${cotes > 1 ? 's' : ''} sur Discogs, ${money(total)} au total (prix les plus bas demandés).`
      : 'Aucun disque coté pour le moment.'),
    moves.length ? el('div', {}, el('h3', {}, 'Plus fortes variations'),
      el('ul', { className: 'record-list' }, ...moves.map(({ item, trend }) => el('li', {},
        `${titleOf(item)} : ${money(trend.first.prix)} → ${money(trend.last.prix)} (${trend.ecart > 0 ? '+' : ''}${money(trend.ecart)}, depuis le ${formatDay(trend.first.date)})`)))) : '',
    !keys.discogs ? el('p', { className: 'note' }, 'Saisissez un jeton Discogs dans Réglages → Avancé pour relever les cotes.')
      : stale.length && editable ? el('div', { className: 'actions' }, start) : el('p', { className: 'note' }, `Toutes les cotes ont moins de ${STALE_DAYS} jours.`),
    progress,
    el('p', { className: 'note' }, 'Chaque relevé s\'ajoute à l\'historique du disque (fiche → Historique de la cote).'));
}

/** Un groupe de doublons : ses fiches, et les deux réponses possibles. */
function duplicateEntry({ raison, items: members }, editable, rerender) {
  const deleteButton = (item) => {
    const button = el('button', { type: 'button', className: 'danger' }, 'Supprimer celui-ci');
    button.addEventListener('click', async () => { // annulable quelques secondes (S20)
      button.disabled = true;
      await deleteWithUndo(item);
      rerender();
    });
    return button;
  };
  return [
      el('p', {}, el('strong', {}, titleOf(members[0])), ` — ${members.length} fiches, ${raison === 'code' ? 'même ISBN ou EAN' : 'même titre, tome et édition'}`),
      el('ul', {}, ...members.map((item) => el('li', {},
        [
          POSSESSION_LABELS[item.possession].toLowerCase(),
          item.meta.editeur, item.meta.annee, item.ids?.isbn ?? item.ids?.ean,
          item.manuel?.emplacement && `rangé : ${item.manuel.emplacement}`,
          item.dates?.ajout && `ajouté le ${formatDay(localDay(item.dates.ajout))}`,
        ].filter(Boolean).join(' · '),
        editable ? ' ' : '', editable ? deleteButton(item) : ''))),
      editable ? el('div', { className: 'actions' }, el('button', { // la réponse « Laisser tel quel » des doublons
        type: 'button',
        onclick: () => {
          for (const item of members) if (!item.manuel?.doublonVu) saveItem(markWanted(item));
          rerender();
        },
      }, 'Ce sont des exemplaires voulus')) : ''];
}

/** Volumes en double : garder chacun exprès, ou en supprimer un. */
function duplicatesSection(groups, editable, rerender) {
  return el('section', { 'aria-labelledby': 'inventory-duplicates', className: 'no-print' },
    el('h2', { id: 'inventory-duplicates' }, 'Doublons'),
    groups.length ? el('ul', { className: 'duplicate-list' }, ...groups.map((group) => el('li', {}, ...duplicateEntry(group, editable, rerender)))) : el('p', { className: 'clear-note' }, 'Aucun doublon repéré.'),
    explain('Repérés par ISBN ou EAN, ou par titre, tome et mention d\'édition identiques.', groups.length));
}

export function renderInventory(root) {
  function render() {
    root.replaceChildren(
      el('h1', {}, 'Inventaire'),
      el('div', { className: 'actions no-print' },
        el('button', { type: 'button', className: 'primary', onclick: () => window.print() }, 'Imprimer ou enregistrer en PDF')),
      el('p', { className: 'note no-print' }, `${getLibrary()?.nom ?? ''} : volumes possédés, avec prix payés et estimations sourcées. Utile pour une assurance ; le PDF se choisit dans la fenêtre d'impression.`),
      inventoryTable(getItems()),
      el('p', { className: 'note no-print' }, 'Tomes manquants, doublons, fiches à compléter : ', el('a', { href: '#/entretien' }, 'Entretien'), '.'));
  }
  render();
  return subscribe(render);
}

/** Volumes de valeur sans estimation (S26) : le formulaire d'estimation n'est proposé que pour eux, dans la fiche. */
function valueSection(list, editable) {
  return el('section', { 'aria-labelledby': 'inventory-value', className: 'no-print' },
    el('h2', { id: 'inventory-value' }, 'Volumes de valeur à estimer'),
    list.length
      ? el('ul', {}, ...list.map(({ item, raison }) => el('li', {}, el('strong', {}, titleOf(item)), el('span', { className: 'note' }, ` — ${raison} `),
        editable ? lineButton('Laisser tel quel', titleOf(item), () => leave(`valeur:${item.id}`, { id: item.id, texte: 'sans estimation' }, titleOf(item))) : '')))
      : el('p', { className: 'clear-note' }, 'Aucun volume de valeur sans estimation.'),
    explain('Retenus : prix payé ou d\'origine d\'au moins 30 €, mention de rareté (collector, tirage limité, épuisé, dédicacé… ; l\'étiquette « valeur » suffit), BD, comics ou JdR d\'avant 1990. Dans la fiche : « Estimer la valeur », avec des annonces relevées.', list.length));
}

const ANOMALIES_SHOWN = 5;
const unfolded = new Set(); // anomalies montrées en entier, gardées d'un dessin à l'autre

/** « Laisser tel quel » pour une anomalie : noté sur la fiche, donc pour tous les membres de la bibliothèque (S63). */
function setNormal(before, anomalie) {
  putItems(before.map((item) => markNormal(item, anomalie, today())));
  offerUndo(before.length > 1 ? `${before.length} volumes laissés tels quels.` : `${titleOf(before[0])} : laissé tel quel.`, () => putItems(before));
}

/** Diagnostic (S63) : ce qui demande un regard, du plus grave au moins grave ; chaque ligne mène à la fiche ou se laisse telle quelle. */
function diagnosisSection(groups, editable) {
  const total = groups.reduce((sum, { volumes }) => sum + volumes.length, 0);
  return el('section', { 'aria-labelledby': 'inventory-diagnosis', className: 'no-print' },
    el('h2', { id: 'inventory-diagnosis', tabIndex: -1 }, 'À regarder'),
    total ? '' : el('p', { className: 'clear-note' }, 'Aucune fiche ne paraît fausse.'),
    ...groups.map(({ anomalie, volumes }) => {
      const { titre, aide } = ANOMALIES[anomalie];
      const all = unfolded.has(anomalie);
      const shown = all ? volumes : volumes.slice(0, ANOMALIES_SHOWN);
      return el('div', { className: 'diagnosis' },
        el('h3', {}, titre, ' ', el('span', { className: 'fold-count' }, String(volumes.length))),
        el('p', { className: 'note' }, aide),
        el('ul', {}, ...shown.map((entry) => el('li', {},
          el('div', {}, el('a', { href: '#/', onclick: () => queueRecordOpen(entry.item.id) }, titleOf(entry.item)), el('span', { className: 'note' }, entry.texte)),
          editable ? lineButton('Laisser tel quel', titleOf(entry.item), () => setNormal([entry.item], anomalie)) : ''))),
        volumes.length > ANOMALIES_SHOWN ? el('div', { className: 'actions' },
          el('button', { type: 'button', className: 'link', 'data-unfold': anomalie, onclick: () => {
            unfolded[all ? 'delete' : 'add'](anomalie);
            const section = document.getElementById('inventory-diagnosis').parentNode;
            section.replaceWith(diagnosisSection(groups, editable));
            document.querySelector(`[data-unfold="${anomalie}"]`)?.focus();
          } }, all ? 'Montrer moins' : `Tout montrer (${volumes.length.toLocaleString('fr')})`),
          editable && all ? el('button', { type: 'button', className: 'link', onclick: () => setNormal(volumes.map(({ item }) => item), anomalie) }, 'Tout laisser tel quel') : '') : '');
    }));
}

/** Résumé en tête de l'Entretien : ce qui attend, avec un lien vers chaque section. */
function maintenanceSummary({ missing, duplicates, proposals, findings, waiting, values }) {
  const counts = [
    ['inventory-search', findings, 'réponse à valider', 'réponses à valider'],
    ['inventory-search', waiting, 'volume à chercher', 'volumes à chercher'],
    ['inventory-local', proposals.length, 'proposition d\'après vos volumes', 'propositions d\'après vos volumes'],
    ['inventory-duplicates', duplicates.length, 'doublon possible', 'doublons possibles'],
    ['inventory-missing', missing.length, 'série incomplète', 'séries incomplètes'],
    ['inventory-value', values.length, 'volume de valeur à estimer', 'volumes de valeur à estimer'],
  ].filter(([, count]) => count);
  if (!counts.length) return el('p', {}, 'Rien d\'autre n\'attend : pas de série incomplète, de doublon ni de fiche à compléter.');
  return el('p', { className: 'maintenance-summary' }, 'Aussi : ', ...counts.flatMap(([id, count, one, many], index) => [
    index ? ' · ' : '',
    el('a', { href: `#${id}`, onclick: (event) => { event.preventDefault(); openAll(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
      `${count.toLocaleString('fr')} ${count > 1 ? many : one}`),
  ]));
}

// --- Une chose à la fois (S76) ---

// Gardés d'un écran à l'autre : on revient de la fiche corrigée là où l'on en était.
const visit = { done: {}, allOpen: false, asideOpen: false };
const openAll = () => {
  const all = document.getElementById('upkeep-all');
  if (all) all.open = true;
};

/** Tâches en attente, par sorte (js/upkeep.js). */
function upkeepQueues({ groups, duplicates, proposals, findings, waiting }) {
  const queues = {
    local: proposals.map((proposal) => ({ cle: `local:${proposal.item.id}:${proposal.text}`, proposal })),
    doublon: duplicates.map((group) => ({ cle: `doublon:${group.items.map(({ id }) => id).join('+')}`, group })),
  };
  for (const { anomalie, volumes } of groups) queues[anomalie] = volumes.filter(({ item }) => anomalie !== 'incomplet' || !justSearched(item, today())).map((entry) => ({ cle: `${anomalie}:${entry.item.id}`, ...entry }));
  if (findings || (waiting && navigator.onLine)) queues.recherche = [{ cle: 'recherche' }];
  return queues;
}

/**
 * S110 : un genre proposé se tranche d'un glissement — à droite gardé (noté « déduit », modifiable), à gauche écarté : refus
 * durable pour ce volume (users/{uid}/settings/entretien). Deux boutons équivalents font la même chose ; « Annuler » après.
 */
function genreCard({ item, genre, raison }, { card, waiting, volume, skip, keep, next }) {
  const refuse = () => {
    leaveProposal({ item, kind: 'genre', genre });
    next();
  };
  const sheet = el('div', { className: 'swipe-card', 'data-salle': salleOf(item.type) },
    el('span', { className: 'swipe-stamp is-keep', 'aria-hidden': 'true' }, 'Gardé'),
    el('span', { className: 'swipe-stamp is-drop', 'aria-hidden': 'true' }, 'Écarté'),
    volume(item, el('p', { className: 'swipe-genre' }, genre), el('p', {}, unbreakable(capitalize(raison)))));
  const decide = attachSwipe(sheet, (outcome) => (outcome === 'garder' ? keep() : refuse()));
  return card('Un genre à trancher', waiting, sheet,
    el('p', { className: 'note' }, 'Glissez à droite pour le garder, à gauche pour l\'écarter : il ne sera plus proposé pour ce volume.'),
    el('div', { className: 'actions swipe-actions' },
      el('button', { type: 'button', onclick: () => decide('ecarter') }, 'Écarter'),
      el('button', { type: 'button', onclick: () => decide('garder') }, `Garder : ${genre}`),
      skip()));
}

/** La carte : une tâche, ses réponses, « Plus tard ». searchNode : la rubrique de recherche, prêtée à la carte. */
function taskCard({ sorte, tache, reste }, { next, searchNode }) {
  const concerned = tache.group?.items ?? [tache.proposal?.item ?? tache.item].filter(Boolean);
  const id = 'upkeep-task';
  const card = (title, count, ...children) => el('section', { className: 'upkeep-card', 'aria-labelledby': id },
    el('div', { className: 'upkeep-head' }, el('h2', { id, tabIndex: -1 }, title), count ? el('span', { className: 'note' }, count) : ''), ...children);
  const skip = () => el('button', { type: 'button', className: 'link', onclick: () => { putOff(concerned.map(({ id }) => id), titleOf(concerned[0])); next(sorte); } }, 'Plus tard');
  const volume = (item, ...text) => el('div', { className: 'upkeep-volume' },
    coverImage(item) ?? '', el('div', {}, el('p', {}, el('strong', {}, titleOf(item))), ...text));
  const waiting = countOf(reste, 'à voir', 'à voir');

  if (sorte === 'local') {
    const { proposal } = tache;
    const apply = () => {
      const current = getItems().find((item) => item.id === proposal.item.id);
      if (current) {
        saveItem(proposal.apply(current));
        offerUndo(`${titleOf(current)} : proposition appliquée.`, () => saveItem(current));
      }
      next(sorte);
    };
    if (proposal.kind === 'genre') return genreCard(proposal, { card, waiting, volume, skip, keep: apply, next: () => next(sorte) });
    return card('D\'après vos autres volumes', waiting, volume(proposal.item, el('p', {}, unbreakable(capitalize(proposal.text)))),
      el('div', { className: 'actions' }, el('button', { type: 'button', className: 'primary', onclick: apply }, 'Appliquer'),
        el('button', { type: 'button', onclick: () => { leaveProposal(proposal); next(sorte); } }, 'Laisser tel quel'), skip()));
  }
  if (sorte === 'doublon') {
    return card('Doublon\u00a0?', waiting, ...duplicateEntry(tache.group, true, () => next(sorte)), el('div', { className: 'actions' }, skip()));
  }
  if (sorte === 'recherche') return el('div', { className: 'upkeep-card' }, searchNode, el('div', { className: 'actions' }, el('button', { type: 'button', className: 'link', onclick: () => next(sorte, IN_A_ROW) }, 'Passer à autre chose')));

  const { item, texte } = tache;
  const { titre, aide } = ANOMALIES[sorte];
  const asIs = el('button', { type: 'button', onclick: () => { setNormal([item], sorte); next(sorte); } }, 'Laisser tel quel');
  if (sorte === 'desaccord') {
    return card(titre, waiting, volume(item), disagreementList(item, (field, valeur) => {
      saveItem(settleField(item, field, valeur, today()));
      offerUndo(`${titleOf(item)} : votre choix est gardé.`, () => saveItem(item));
      next(sorte);
    }), el('div', { className: 'actions' }, asIs, skip()));
  }
  return card(titre, waiting, volume(item, el('p', {}, unbreakable(texte))), el('p', { className: 'note' }, aide),
    el('div', { className: 'actions' },
      el('a', { className: 'button primary', href: '#/', onclick: () => queueRecordOpen(item.id) }, 'Ouvrir la fiche'),
      asIs, skip()));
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
    (document.querySelector('#upkeep-aside > summary') ?? document.querySelector('#upkeep-all > summary')).focus();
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
  // Les sections de recherche et de cotes ne sont pas recréées à chaque changement : une recherche peut être en cours.
  const search = searchSection(canEditLibrary());
  let lent = false; // recherche montrée dans la carte : elle y reste tant qu'on n'en sort pas, même si les fiches changent
  /** Tâche suivante ; la recherche compte pour une série entière. */
  function next(sorte, count = 1) {
    visit.done[sorte] = (visit.done[sorte] ?? 0) + count;
    lent = false;
    render();
    const heading = root.querySelector('.upkeep-card h2, .upkeep-done');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  const quotes = quotesSection(getItems(), canEditLibrary()) || el('span');
  const compare = compareBatch();
  function render() {
    const items = getItems();
    const editable = canEditLibrary();
    // S113 : un volume remis à plus tard n'est dans aucune rubrique ; il compte toujours pour comparer les autres.
    const upkeep = getUpkeep();
    const shown = (id) => !isPostponed(upkeep, id, today());
    const work = {
      groups: diagnose(items).map(({ anomalie, volumes }) => ({ anomalie, volumes: volumes.filter(({ item }) => shown(item.id)) })).filter(({ volumes }) => volumes.length),
      duplicates: findDuplicates(items).filter((group) => group.items.every(({ id }) => shown(id))),
      proposals: localProposals(items, upkeep).filter(({ item }) => shown(item.id)),
      missing: missingTomes(items).filter((entry) => shown(seriesKeyOf(entry)) && !isLeft(upkeep, seriesKeyOf(entry))),
      values: toEstimate(items).filter(({ item }) => shown(item.id) && !isLeft(upkeep, `valeur:${item.id}`)),
      findings: findingsOf(items, upkeep).length,
      waiting: waitingSearch(items, upkeep).length,
    };
    const task = !editable ? null : lent ? { sorte: 'recherche', tache: {}, reste: 0 } : pickTask(upkeepQueues(work), visit);
    lent = task?.sorte === 'recherche';
    const focused = document.activeElement?.id; // une recherche en cours redessine l'écran à chaque réponse
    search.refresh();
    // Une chose à la fois ; toutes les rubriques restent dessous, repliées.
    const all = el('details', { id: 'upkeep-all', className: 'upkeep-all', open: visit.allOpen || !editable, ontoggle: ({ target }) => { if (editable) visit.allOpen = target.open; } }, el('summary', {}, 'Toutes les rubriques'));
    root.replaceChildren(
      el('h1', {}, 'Entretien'),
      task ? taskCard(task, { next, searchNode: search.node })
        : editable ? el('p', { className: 'upkeep-done', tabIndex: -1 }, setAside(upkeep, items, today()).some(({ sorte }) => sorte === 'plusTard') ? 'Plus rien à voir, à part ce que vous avez remis à plus tard.' : 'Rien à faire : vos fiches sont en ordre.') : '',
      editable ? rangesSection(items) : '',
      all,
      editable ? asideSection(items) : '');
    all.append(
      diagnosisSection(work.groups, editable),
      maintenanceSummary(work),
      lent ? el('p', { className: 'note' }, 'Compléter les fiches : en haut de l\'écran.') : search.node,
      localSection(work.proposals, editable, render),
      duplicatesSection(work.duplicates, editable, render),
      missingSection(work.missing, editable),
      editable ? '' : rangesSection(items),
      conflictsSection(items, editable, compare),
      valueSection(work.values, editable),
      quotes,
      el('p', { className: 'note' }, 'Liste imprimable des volumes possédés (assurance) : ', el('a', { href: '#/inventaire' }, 'Inventaire'), '.'));
    if (focused && document.activeElement?.id !== focused && root.contains(document.getElementById(focused))) document.getElementById(focused).focus({ preventScroll: true });
  }
  render();
  return subscribe(() => {
    // Pas de redessin pendant une confirmation de suppression.
    if (!root.querySelector('[data-confirm]')) render();
  });
}
