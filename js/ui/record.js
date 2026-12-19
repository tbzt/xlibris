// Fiche d'un item : résumé, prêt, actions ; détails, prêts passés et provenance dépliables.

import { currentLoan, giveBack, lend } from '../item-edit.js';
import { POSSESSION_LABELS, READING_LABELS, RPG_STATE_LABELS, SUPPORT_LABELS, TYPE_LABELS } from '../schema.js';
import { SOURCE_LABELS, currentKeys } from '../sources/index.js';
import { lookupByCode as discogsLookup, marketStats } from '../sources/discogs.js';
import { addComparable, removeComparable, searchLinks } from '../estimation.js';
import { saveItem } from '../store.js';
import { coverImage } from './cover.js';
import { el } from './dom.js';
import { renderEditForm } from './record-edit.js';
import { formatDay } from './view-helpers.js';

const joinLabels = (values, labels) => (values ?? []).map((value) => labels[value]).join(', ');
const today = () => new Date().toISOString().slice(0, 10);
const sourceLabel = (name) => (name === 'manuel' ? 'Saisie manuelle' : SOURCE_LABELS[name] ?? name);

function cover(item, color) {
  const image = coverImage(item, { className: 'cover' });
  if (image) return image;
  const plate = el('div', { className: 'cover', 'aria-hidden': 'true' }, item.meta.titre.trim().charAt(0));
  plate.style.backgroundColor = color;
  return plate;
}

function details({ type, meta, univers, possession, lecture, jdr, ids, manuel }) {
  const music = type === 'cd' || type === 'vinyle';
  const rows = {
    Type: TYPE_LABELS[type],
    Possession: POSSESSION_LABELS[possession],
    Lecture: READING_LABELS[lecture?.statut],
    'États JdR': joinLabels(jdr?.etats, RPG_STATE_LABELS),
    'Auteur(s)': music ? null : meta.auteurs?.join(', '),
    'Artiste(s)': music ? meta.auteurs?.join(', ') : null,
    Série: meta.serie,
    Tome: meta.tome,
    Gamme: meta.gamme,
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
    Notes: manuel?.notes,
  };
  return el('dl', {}, ...Object.entries(rows)
    .filter(([, value]) => value)
    .map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, value))));
}

function provenance({ sources }) {
  if (!sources?.length) return null;
  return el('details', {}, el('summary', {}, 'Provenance'),
    el('ul', { className: 'record-list' }, ...sources.map(({ nom, date, champs }) => el('li', {},
      `${sourceLabel(nom)}${date ? `, ${formatDay(date.slice(0, 10))}` : ''} : ${champs?.join(', ') || '—'}`))));
}

function loanHistory({ prets }) {
  const past = (prets ?? []).filter(({ rendu }) => rendu);
  if (!past.length) return null;
  return el('details', {}, el('summary', {}, 'Prêts passés'),
    el('ul', { className: 'record-list' }, ...past.toReversed().map(({ a, depuis, rendu }) => el('li', {},
      `${a} : du ${formatDay(depuis)} au ${formatDay(rendu)}`))));
}

/** Ligne de prêt : état courant et action (prêter, marquer comme rendu). */
function loanBlock(item, rerender) {
  const loan = currentLoan(item);
  const block = el('div', { className: 'record-loan' });
  const save = (next) => {
    saveItem(next);
    rerender(next);
  };

  if (loan) {
    block.append(
      el('p', { className: 'loan-current' }, `Prêté à ${loan.a} depuis le ${formatDay(loan.depuis)}`),
      el('button', { type: 'button', onclick: () => save(giveBack(item, today())) }, 'Marquer comme rendu'));
    return block;
  }
  if (item.possession !== 'possede') return null;

  const openForm = () => {
    const who = el('input', { id: 'loan-to', autocomplete: 'off', required: true });
    const since = el('input', { id: 'loan-since', type: 'date', value: today(), max: today(), required: true });
    const error = el('p', { className: 'note', role: 'status' });
    const form = el('form', { className: 'loan-form' },
      el('div', { className: 'field' }, el('label', { htmlFor: 'loan-to' }, 'Prêté à'), who),
      el('div', { className: 'field' }, el('label', { htmlFor: 'loan-since' }, 'Depuis le'), since),
      el('div', { className: 'actions' },
        el('button', { className: 'primary' }, 'Enregistrer le prêt'),
        el('button', { type: 'button', onclick: () => rerender(item) }, 'Annuler')),
      error);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        save(lend(item, who.value, since.value || today()));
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

const money = (amount, currency) => amount.toLocaleString('fr', { style: 'currency', currency });

/**
 * Cote indicative des disques (Discogs) : relevée à la demande, affichée seulement avec son comparable
 * sourcé (lien, date, prix). Un prix demandé n'est pas un prix de vente.
 */
function estimationBlock(item, rerender) {
  if (item.type !== 'cd' && item.type !== 'vinyle') return null;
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
  }
  if (!keys.discogs) {
    block.append(el('p', { className: 'note' }, 'Saisissez un jeton Discogs dans Réglages pour relever la cote.'));
    return block;
  }
  const button = el('button', { type: 'button' }, comparable ? 'Actualiser la cote' : 'Relever la cote Discogs');
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Interrogation de Discogs…';
    try {
      const day = today();
      let next = item;
      let releaseId = item.ids?.discogsReleaseId;
      if (!releaseId) {
        const code = item.ids?.ean;
        const [found] = code ? await discogsLookup(code, keys) : [];
        if (!found) throw new Error(code ? 'Discogs ne connaît pas ce code-barres.' : 'Pas de code-barres (EAN) sur cette fiche : ajoutez-le dans « Modifier ».');
        releaseId = found.fields.ids.discogsReleaseId;
        const sources = (item.sources ?? []).filter(({ nom }) => nom !== 'discogs');
        next = { ...next, ids: { ...next.ids, discogsReleaseId: releaseId }, sources: [...sources, { nom: 'discogs', date: day, champs: ['discogsReleaseId'] }] };
      }
      const value = await marketStats(releaseId, keys, day);
      if (!value) {
        status.textContent = 'Aucun exemplaire de ce pressage n\'est en vente sur Discogs : pas de cote.';
        if (next !== item) saveItem(next);
        button.disabled = false;
        return;
      }
      next = { ...next, estimation: value };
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
  if (item.type === 'cd' || item.type === 'vinyle') return null;
  const estimation = item.estimation?.methode === 'discogs' ? null : item.estimation;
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

/** Remplit le panneau root avec la fiche de l'item. */
export function renderRecord(root, item, options) {
  const { color, onClose } = options;
  const { meta, supports, pdf } = item;
  const rerender = (next) => renderRecord(root, next, options);
  const title = [meta.titre, meta.tome && `tome ${meta.tome}`, meta.sousTitre].filter(Boolean).join(' — ');
  const facts = [meta.auteurs?.join(', '), meta.editeur, meta.annee, meta.pages && `${meta.pages} p.`].filter(Boolean).join(' · ');
  const grog = item.type === 'jdr'
    && el('a', { href: `https://www.legrog.org/recherche?q=${encodeURIComponent(meta.gamme || meta.titre)}`, target: '_blank', rel: 'noopener noreferrer' }, 'Voir sur le GRoG');

  delete root.dataset.mode;
  root.replaceChildren(
    el('div', { className: 'record-summary' },
      cover(item, color),
      el('div', { className: 'record-text' },
        el('h2', {}, title),
        el('p', {}, facts),
        el('p', {}, supports.map((support) => SUPPORT_LABELS[support]).join(' + ')),
        pdf?.lien && el('p', {}, el('a', { href: pdf.lien, target: '_blank', rel: 'noopener noreferrer' }, `Ouvrir le PDF${pdf.service ? ` (${pdf.service})` : ''}`))),
      el('button', { type: 'button', className: 'close', 'aria-label': 'Fermer la fiche', onclick: onClose }, '×')),
    loanBlock(item, rerender) ?? '',
    estimationBlock(item, rerender) ?? '',
    manualEstimationBlock(item, rerender) ?? '',
    el('div', { className: 'record-actions' },
      el('button', {
        type: 'button',
        onclick: () => {
          root.dataset.mode = 'edit';
          renderEditForm(root, item, { onDone: rerender, onDeleted: onClose });
        },
      }, 'Modifier'),
      grog || ''),
    el('details', {}, el('summary', {}, 'Détails'), details(item)),
    loanHistory(item) ?? '',
    provenance(item) ?? '',
  );
  root.hidden = false;
}
