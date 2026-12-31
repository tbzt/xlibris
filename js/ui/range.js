// Écran d'une gamme de jeu de rôle (S55) : ce que l'on a, ce qui manque d'après les listes lues, d'où viennent ces listes.
// « #/gamme » : toutes les gammes ; « #/gamme?nom=… » : l'une d'elles. Une page ou une requête par geste.

import { tomeText } from '../issues.js';
import { localDay } from '../day.js';
import { getRelay } from '../keys.js';
import {
  RANGE_TYPES, addVolume, compareRange, correctVolume, markComplete, mergeReading, rangeExtent, rangeId, rangeTimeline, rangesOf, removeVolume, stillListed, wishlistVolume,
} from '../ranges.js';
import { searchRange } from '../sources/bnf.js';
import { findRangeOfProduct, isProductUrl, rangeUrl, readRangePage } from '../sources/philibertrange.js';
import { pageSearchLinks } from '../sources/productpage.js';
import { sortItems } from '../order.js';
import { coverRatio, createColorLookup, describeItem, spineTitle } from '../spine.js';
import { trueRatio } from '../cover-ratio.js';
import { addItem, canEditLibrary, getItems, getRange, getSettings, saveRange, subscribe } from '../store.js';
import { toCloth } from '../style.js';
import { capitalize, countOf } from '../words.js';
import { queueRecordOpen } from './collection.js';
import { coverImage, plate } from './cover.js';
import { el, icon } from './dom.js';
import { emptyPlace } from './empty.js';
import { factsBlock } from './facts.js';
import { findForItem } from '../sources/wikidata.js';
import { createSheet } from './sheet.js';
import { offerUndo, offerUndoAdd } from './undo.js';
import { formatDay } from './view-helpers.js';

const phoneScreen = window.matchMedia('(max-width: 40rem)');
const today = () => localDay();
const LANGUAGES = { fr: 'Français', en: 'Anglais', de: 'Allemand', es: 'Espagnol', it: 'Italien' };
const SOURCE_NAMES = { philibert: 'Philibert', bnf: 'BnF' };
const euros = (amount) => amount.toLocaleString('fr', { style: 'currency', currency: 'EUR' });

export const rangeHref = (name) => `#/gamme?nom=${encodeURIComponent(name)}`;
const askedName = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('nom')?.trim() ?? '';

/** « 14 manquants d'après Philibert et la BnF », ou « étendue inconnue » : la même phrase dans la fiche et ici. */
export function rangeSentence(name) {
  const range = getRange(rangeId(name));
  const { connue, manquants } = compareRange(range, getItems(), name);
  if (!connue) return 'Étendue inconnue : aucune liste.';
  if (rangeExtent(range) === 'complete') return manquants.length ? `${countOf(manquants.length, 'manquant')} : liste complète selon vous.` : 'Gamme complète, selon vous.';
  const from = [range.lectures.philibert && 'Philibert', range.lectures.bnf && 'la BnF', range.volumes.some(({ vus }) => vus.vous) && 'vos ajouts'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' et $1');
  return manquants.length ? `${countOf(manquants.length, 'manquant')} d'après ${from}.` : `Rien ne manque d'après ${from}.`;
}

function renderIndex(root) {
  const ranges = rangesOf(getItems());
  root.replaceChildren(
    el('h1', {}, 'Gammes'),
    ranges.length ? el('ul', { className: 'range-index' }, ...ranges.map(({ nom, volumes }) => el('li', {},
      el('a', { href: rangeHref(nom) }, nom),
      el('span', { className: 'note' }, `${countOf(volumes.filter(({ possession }) => possession === 'possede').length, 'possédé', 'possédés', { none: 'aucun possédé' })}. ${rangeSentence(nom)}`))))
      : emptyPlace('Aucune gamme : le champ « Gamme » des fiches est vide.', { label: 'Gammes' }, el('p', {}, 'La ', el('a', { href: '#/entretien' }, 'Collation'), ' peut le chercher.')));
}

export function renderRange(root) {
  const name = askedName();
  const id = rangeId(name);
  if (!id) {
    renderIndex(root);
    return subscribe(() => renderIndex(root));
  }
  let message = ''; // résultat de la dernière lecture
  let address = null; // saisie en cours dans le champ d'adresse
  let busy = false;
  // S69 : la gamme accrochée par année, couvertures et vides ; S151 : au Rayonnage aussi, sur téléphone, où les années sont des tablettes
  const hung = () => getSettings().style === 'cabinet' || (getSettings().style === 'rayonnage' && phoneScreen.matches);
  // S152 : ce que Wikidata dit du jeu ; demandé une fois par visite.
  const about = factsBlock(findForItem({ type: 'jdr', meta: { gamme: name } }));
  let view = getSettings().style === 'cabinet' ? 'chronologie' : 'manques'; // (S62)
  const open = new Set(); // rubriques et lignes dépliées, gardées d'un dessin à l'autre

  const keepOpen = (key, node, byDefault = false) => {
    node.open = open.has(key) || (byDefault && !open.has(`-${key}`));
    node.addEventListener('toggle', () => {
      open.delete(node.open ? `-${key}` : key);
      open.add(node.open ? key : `-${key}`);
    });
    return node;
  };

  /** Enregistre la liste ; annulable. */
  function store(next, text) {
    const before = getRange(id) ?? null;
    saveRange(id, next);
    offerUndo(text, () => saveRange(id, before));
  }

  async function read(source, work) {
    if (busy) return;
    busy = true;
    message = `Lecture en cours : ${SOURCE_NAMES[source]}…`;
    render();
    try {
      message = await work();
    } catch (error) {
      message = capitalize(error.message.endsWith('.') ? error.message : `${error.message}.`);
    }
    busy = false;
    if (askedName() === name && root.isConnected) render();
  }

  const readBnf = () => read('bnf', async () => {
    const { volumes, lus, total } = await searchRange(name);
    if (!volumes.length) return `La BnF ne connaît aucun volume sous le nom « ${name} ».`;
    store(mergeReading(getRange(id), { source: 'bnf', date: today(), volumes, lecture: { lus, total } }, name), `Liste de la BnF lue : ${countOf(lus, 'volume')}.`);
    return '';
  });

  const readShop = (url) => read('philibert', async () => {
    if (isProductUrl(url)) {
      const found = await findRangeOfProduct(url, getRelay());
      if (!found) return 'Cette page produit ne mène à aucune gamme de jeu de rôle.';
      address = found.url;
      return `Gamme trouvée : « ${found.nom} ». Lisez maintenant sa liste.`;
    }
    const page = await readRangePage(url, getRelay());
    const previous = getRange(id)?.lectures?.philibert;
    const following = previous?.suite === page.url; // la suite d'une lecture commencée
    store(mergeReading(getRange(id), {
      source: 'philibert',
      date: today(),
      volumes: page.volumes,
      lecture: {
        nom: page.nom,
        url: following ? previous.url : page.url,
        debut: following ? previous.debut : today(),
        lus: (following ? previous.lus : 0) + page.volumes.length,
        ...(page.suite ? { suite: page.suite } : {}),
      },
    }, name), `« ${page.nom} » lu chez Philibert : ${countOf(page.volumes.length, 'article')}.`);
    address = null;
    return page.suite ? 'La gamme continue sur une autre page.' : '';
  });

  const change = (changes, text) => store({ ...getRange(id), ...changes }, text);

  function setAside(volume, aside) {
    const range = getRange(id);
    const without = (list) => (list ?? []).filter((key) => key !== volume.cle);
    change({
      ecartes: aside ? [...without(range.ecartes), volume.cle] : without(range.ecartes),
      remis: aside ? without(range.remis) : [...without(range.remis), volume.cle],
    }, `« ${volume.titre} » ${aside ? 'mis de côté' : 'remis dans la liste'}.`);
  }

  // ——— Saisie (S62) : ajouter un ouvrage que les sources n'ont pas, corriger ce qu'elles disent ———

  /** Feuille de saisie ; volume : ouvrage à corriger, ou null pour en ajouter un. */
  function openForm(volume = null) {
    const field = (key, label, props = {}) => {
      const input = el('input', { id: `range-${key}`, autocomplete: 'off', value: volume?.[key] ?? '', ...props });
      return { input, node: el('div', { className: 'order-field' }, el('label', { htmlFor: input.id }, label), input) };
    };
    const choice = (key, label, options, none) => {
      const input = el('select', { id: `range-${key}` }, el('option', { value: '' }, none),
        ...Object.entries(options).map(([value, text]) => el('option', { value, selected: volume?.[key] === value }, text)));
      return { input, node: el('div', { className: 'order-field' }, el('label', { htmlFor: input.id }, label), input) };
    };
    const languages = volume?.langue && !LANGUAGES[volume.langue] ? { ...LANGUAGES, [volume.langue]: volume.langue } : LANGUAGES;
    const fields = {
      titre: field('titre', 'Titre, sans le nom de la gamme'),
      sousTitre: field('sousTitre', 'Sous-titre'),
      type: choice('type', 'Type', RANGE_TYPES, 'À préciser'),
      edition: field('edition', 'Édition', { placeholder: 'ex. 2e édition' }),
      editeur: field('editeur', 'Éditeur'),
      annee: field('annee', 'Année', { inputMode: 'numeric', placeholder: 'ex. 2009' }),
      langue: choice('langue', 'Langue', languages, 'Non précisée'),
      isbn: field('isbn', 'ISBN', { inputMode: 'numeric' }),
    };
    const problem = el('p', { className: 'add-problem', role: 'alert', hidden: true });
    const byHand = volume?.vus.vous && Object.keys(volume.vus).length === 1;
    const close = () => sheet.toggle(false);
    const act = (make, text) => () => {
      try {
        const next = make();
        close();
        store(next, text);
      } catch (error) {
        problem.textContent = error.message;
        problem.hidden = false;
      }
    };
    const values = () => Object.fromEntries(Object.entries(fields).map(([key, { input }]) => [key, input.value]));
    const titleNow = () => fields.titre.input.value.trim();
    const submit = () => act(() => (volume ? correctVolume(getRange(id), volume.cle, values()) : addVolume(getRange(id), name, values(), today())),
      volume ? `« ${titleNow()} » corrigé.` : `« ${titleNow()} » ajouté à la liste.`)();
    const sheet = createSheet(volume ? 'Corriger un ouvrage' : 'Ajouter un ouvrage', { onClose: () => sheet.node.remove() });
    sheet.body.append(el('form', { className: 'range-form', onsubmit: (event) => { event.preventDefault(); submit(); } },
      volume?.corriges.length && !byHand ? el('p', { className: 'note' }, 'Vos corrections restent quand la liste est relue.') : '',
      el('div', { className: 'order-fields' }, ...Object.values(fields).map(({ node }) => node)),
      volume && !volume.typeSaisi && volume.type ? el('p', { className: 'note' }, 'Type deviné d\'après le titre : enregistrer le confirme.') : '',
      problem,
      el('div', { className: 'actions' },
        el('button', { className: 'primary' }, volume ? 'Enregistrer' : 'Ajouter à la liste'),
        byHand ? el('button', { type: 'button', className: 'danger', onclick: act(() => removeVolume(getRange(id), volume.cle), `« ${volume.titre} » retiré de la liste.`) }, 'Retirer de la liste')
          : volume?.corriges.length ? el('button', { type: 'button', onclick: act(() => {
            const { [volume.cle]: ignored, ...corrections } = getRange(id).corrections;
            return { ...getRange(id), corrections };
          }, 'Valeurs des sources rétablies.') }, 'Revenir aux sources') : '')));
    root.append(sheet.node);
    sheet.toggle(true);
    fields.titre.input.focus();
  }

  // ——— Rendu ———

  /** Volumes de la bibliothèque, en couvertures ; toucher ouvre la fiche. */
  function owned(items) {
    const colorOf = createColorLookup(getItems());
    return el('ul', { className: 'range-shelf' }, ...sortItems(items).map((item) => {
      const title = spineTitle(item);
      const face = coverImage(item, { className: 'strip-cover', loading: 'lazy' }) ?? plate('strip-cover', colorOf(item), title);
      face.style.setProperty('--ratio', coverRatio(item));
      return el('li', {}, el('a', {
        href: '#/', 'data-possession': item.possession, 'aria-label': `Ouvrir la fiche : ${describeItem(item)}`, title: describeItem(item), onclick: () => queueRecordOpen(item.id),
      }, face));
    }));
  }

  const link = (url, text) => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text);

  function facts(volume) {
    const range = getRange(id);
    const shop = volume.vus.philibert && (stillListed(range, volume, 'philibert')
      ? [volume.prix && `${euros(volume.prix)}, `, volume.vus.philibert.url ? link(volume.vus.philibert.url, 'Philibert') : 'Philibert']
      : [`plus en liste chez Philibert (vu le ${formatDay(volume.vus.philibert.date)})`]);
    const parts = [
      volume.type && RANGE_TYPES[volume.type] + (volume.typeSaisi ? '' : ' ?'),
      volume.ligne && rangeId(volume.ligne) !== id ? volume.ligne : volume.edition, volume.editeur, volume.annee, volume.langue && volume.langue !== 'fr' && (LANGUAGES[volume.langue] ?? volume.langue), shop,
      volume.vus.bnf && (volume.vus.bnf.url ? link(volume.vus.bnf.url, 'BnF') : 'BnF'),
      volume.vus.vous ? 'ajouté par vous' : volume.corriges?.length > 0 && 'corrigé par vous',
    ].filter(Boolean);
    return el('p', { className: 'note' }, ...parts.flatMap((part, index) => [index ? ' · ' : '', ...[part].flat().filter(Boolean)]));
  }

  const titleOf = ({ titre, sousTitre }) => [titre, sousTitre].filter(Boolean).join(' : ');

  const wishButton = (volume, model, ...content) => el('button', {
    type: 'button', className: 'range-wish', 'aria-label': `Ajouter « ${volume.titre} » en wishlist`, title: 'Ajouter en wishlist',
    onclick: () => {
      const added = addItem(wishlistVolume(volume, name, model));
      offerUndoAdd(`« ${volume.titre} » ajouté en wishlist.`, [added]);
    },
  }, icon('heart'), ...content);

  function missingRow({ volume }, comparison, editable) {
    const wish = wishButton(volume, comparison.chezMoi[0]);
    // Rapprochement manqué (titres trop différents) : l'utilisateur dit lequel de ses volumes c'est.
    const choice = comparison.horsListe.length && el('select', { 'aria-label': `Lequel de vos volumes est « ${volume.titre} » ?` },
      el('option', { value: '' }, 'Je l\'ai déjà, c\'est…'),
      ...comparison.horsListe.map((item) => el('option', { value: item.id }, spineTitle(item))));
    choice && choice.addEventListener('change', () => {
      if (choice.value) change({ liens: { ...getRange(id).liens, [volume.cle]: choice.value } }, `« ${volume.titre} » relié à votre volume.`);
    });
    return el('li', { className: 'range-row' },
      el('div', {}, el('p', { className: 'range-title' }, titleOf(volume)), facts(volume),
        editable ? keepOpen(volume.cle, el('details', { className: 'range-fix' }, el('summary', {}, 'Corriger, écarter'),
          el('div', { className: 'actions' }, choice || '', el('button', { type: 'button', onclick: () => openForm(volume) }, 'Corriger'), el('button', { type: 'button', onclick: () => setAside(volume, true) }, 'Mettre de côté')))) : ''),
      editable ? wish : '');
  }

  function missing(comparison, range, editable) {
    const { manquants, autresEditions, ecartes } = comparison;
    const byTitle = (a, b) => titleOf(a.volume).localeCompare(titleOf(b.volume), 'fr', { numeric: true });
    const byYear = (a, b) => (a.volume.annee ?? 0) - (b.volume.annee ?? 0) || byTitle(a, b);
    const sold = manquants.filter(({ volume }) => stillListed(range, volume, 'philibert')).sort(byTitle);
    const older = manquants.filter((entry) => !sold.includes(entry)).sort(byYear);
    const list = (entries) => el('ul', { className: 'range-list' }, ...entries.map((entry) => missingRow(entry, comparison, editable)));
    const group = (key, title, entries, byDefault) => (entries.length
      ? keepOpen(key, el('details', { className: 'range-group' }, el('summary', {}, `${title} (${entries.length})`), list(entries)), byDefault) : '');
    return el('section', { 'aria-labelledby': 'range-missing' },
      el('h2', { id: 'range-missing' }, 'Il vous manque'),
      manquants.length ? '' : el('p', {}, 'Rien, d\'après cette liste.'),
      group('sold', 'En vente chez Philibert', sold, true),
      group('older', 'Pas vus en vente', older, !sold.length),
      autresEditions.length ? keepOpen('editions', el('details', { className: 'range-group' }, el('summary', {}, `Vous en avez une autre édition (${autresEditions.length})`),
        el('ul', { className: 'range-list' }, ...autresEditions.map(({ volume, item }) => el('li', { className: 'range-row' }, el('div', {},
          el('p', { className: 'range-title' }, titleOf(volume)), facts(volume),
          el('p', { className: 'note' }, `Chez vous : ${[item.meta.editeur, item.meta.annee].filter(Boolean).join(', ') || describeItem(item)}`))))))) : '',
      ecartes.length ? keepOpen('aside', el('details', { className: 'range-group' }, el('summary', {}, `Mis de côté : dés, autres gammes de la page, vos choix (${ecartes.length})`),
        el('ul', { className: 'range-list' }, ...ecartes.map(({ volume }) => el('li', { className: 'range-row' }, el('div', {}, el('p', { className: 'range-title' }, titleOf(volume)), facts(volume)),
          editable ? el('button', { type: 'button', 'aria-label': `Remettre « ${volume.titre} » dans la liste`, onclick: () => setAside(volume, false) }, 'Remettre') : ''))))) : '');
  }

  /** Complète, partielle, à revoir : l'utilisateur seul peut dire qu'une liste est complète. */
  function extentPart(range) {
    const extent = rangeExtent(range);
    if (extent === 'inconnue') return '';
    const text = {
      partielle: 'Liste partielle : des ouvrages peuvent y manquer.',
      complete: `Liste complète selon vous, le ${formatDay(range.etendue?.date ?? today())}.`,
      revoir: 'Vous l\'aviez dite complète ; des ouvrages y sont apparus depuis.',
    }[extent];
    const mark = (date, label) => () => store(markComplete(getRange(id), date), label);
    return el('div', { className: 'range-extent' }, el('p', {}, text), canEditLibrary() ? (extent === 'complete'
      ? el('button', { type: 'button', className: 'link', onclick: mark(null, 'Liste notée partielle.') }, 'Elle est partielle')
      : el('button', { type: 'button', className: 'link', onclick: mark(today(), 'Liste notée complète.') }, 'Elle est complète')) : '');
  }

  /**
   * La gamme accrochée (style Cabinet, S69) : par année, la couverture de ce qu'on a, un cadre vide au nom de ce qui manque.
   * Toucher une couverture ouvre la fiche ; toucher un cadre corrige l'ouvrage, le cœur l'ajoute en wishlist.
   */
  function hanging(comparison, editable) {
    const colorOf = createColorLookup(getItems());
    const WORDS = { wishlist: 'Wishlist', attendu: 'Attendu', emprunte: 'Emprunté' };
    const frame = ({ type, etat, item, volume }) => {
      const kind = type && RANGE_TYPES[type];
      if (!item) {
        const title = titleOf(volume);
        const text = [el('span', {}, title), el('small', {}, etat === 'autre' ? 'Autre édition chez vous' : kind || 'Manque')];
        return el('li', { 'data-state': etat },
          editable ? el('button', { type: 'button', className: 'frame-empty', 'aria-label': `Corriger « ${title} »${etat === 'manque' ? ', manquant' : ''}`, onclick: () => openForm(volume) }, ...text) : el('span', { className: 'frame-empty' }, ...text),
          editable && etat === 'manque' ? wishButton(volume, comparison.chezMoi[0], el('span', { 'aria-hidden': 'true' }, 'Wishlist')) : '');
      }
      const title = item.meta.sousTitre && rangeId(item.meta.titre) === id ? item.meta.sousTitre : spineTitle(item);
      const image = coverImage(item, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(item)), title);
      image.style.setProperty('--ratio', trueRatio(item));
      return el('li', { 'data-state': etat },
        el('a', { href: '#/', 'aria-label': `Ouvrir la fiche : ${describeItem(item)}`, onclick: () => queueRecordOpen(item.id) }, image),
        WORDS[etat] ? el('span', { className: 'status-word', 'aria-hidden': 'true' }, WORDS[etat]) : '',
        el('p', { className: 'frame-title', 'aria-hidden': 'true' }, title), kind && kind !== title ? el('small', {}, kind) : '');
    };
    return el('section', { 'aria-labelledby': 'range-timeline' }, el('h2', { id: 'range-timeline', className: 'visually-hidden' }, 'Chronologie'),
      el('ol', { className: 'range-hanging' }, ...rangeTimeline(comparison).map(({ annee, entrees }) => el('li', {},
        el('h3', {}, annee ? String(annee) : 'Sans date'), el('ul', {}, ...entrees.map(frame))))));
  }

  /** La gamme par année de parution : ce qu'on a, ce qui manque, dans le même fil. */
  function timeline(comparison, range, editable) {
    const STATES = { possede: 'possédé', wishlist: 'en wishlist', attendu: 'attendu', emprunte: 'emprunté', autre: 'autre édition chez vous', manque: 'manque' };
    const line = ({ type, etat, item, volume }) => {
      const title = item ? [item.meta.sousTitre && rangeId(item.meta.titre) === id ? item.meta.sousTitre : item.meta.titre, tomeText(item.meta, item.type)].filter(Boolean).join(', ') : titleOf(volume);
      const sale = volume?.vus.philibert && stillListed(range, volume, 'philibert') && 'en vente chez Philibert';
      const about = [type && RANGE_TYPES[type] !== title && RANGE_TYPES[type], item ? item.meta.edition : volume.edition, item ? item.meta.editeur : volume.editeur, STATES[etat], !item && sale].filter(Boolean).join(' · ');
      return el('li', { 'data-state': etat },
        item ? el('a', { className: 'range-title', href: '#/', onclick: () => queueRecordOpen(item.id) }, title)
          : editable ? el('button', { type: 'button', className: 'range-title link', 'aria-label': `Corriger « ${title} »`, onclick: () => openForm(volume) }, title) : el('span', { className: 'range-title' }, title),
        el('span', { className: 'note' }, about));
    };
    return el('section', { 'aria-labelledby': 'range-timeline' }, el('h2', { id: 'range-timeline' }, 'Chronologie'),
      el('ol', { className: 'range-timeline' }, ...rangeTimeline(comparison).map(({ annee, entrees }) => el('li', {},
        el('h3', {}, annee ? String(annee) : 'Sans date'), el('ul', {}, ...entrees.map(line))))));
  }

  const views = () => el('div', { className: 'choices segmented', role: 'group', 'aria-label': 'Vue' }, ...[['manques', 'Ce qui manque'], ['chronologie', 'Chronologie']].map(([value, label]) => el('button', {
    type: 'button', id: `range-view-${value}`, 'aria-pressed': String(view === value), onclick: () => { view = value; render(); },
  }, label)));

  function sourcesPart(range, chezMoi) {
    const { philibert, bnf } = range?.lectures ?? {};
    const added = (range?.volumes ?? []).filter(({ vus }) => vus.vous).length;
    const relay = getRelay();
    // Adresse proposée : la page déjà lue, sinon la page produit d'un volume de la gamme, qui mène à elle.
    const product = chezMoi.find((item) => isProductUrl(item.ids?.pageUrl))?.ids.pageUrl;
    const input = el('input', { id: 'range-url', type: 'url', value: address ?? philibert?.url ?? product ?? '', placeholder: 'https://www.philibertnet.com/fr/943-appel-de-cthulhu', autocomplete: 'off' });
    input.addEventListener('input', () => { address = input.value; });
    const form = el('form', { className: 'field' },
      el('label', { htmlFor: 'range-url' }, 'Page de la gamme chez Philibert, ou d\'un de ses ouvrages'),
      el('div', { className: 'field-row' }, input, el('button', { disabled: busy }, 'Lire cette page')),
      el('p', { className: 'note' }, link(pageSearchLinks(name).find(({ label }) => label === 'Philibert').url, 'Chercher la gamme chez Philibert'), ', puis coller ici son adresse.'));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const url = input.value.trim();
      if (!rangeUrl(url) && !isProductUrl(url)) {
        message = 'Adresse attendue : une page de gamme ou d\'ouvrage de philibertnet.com.';
        render();
        root.querySelector('#range-url').focus();
        return;
      }
      readShop(url);
    });
    return el('section', { 'aria-labelledby': 'range-sources' },
      el('h2', { id: 'range-sources' }, 'La liste et ses sources'),
      philibert || bnf || added ? el('ul', { className: 'record-list' },
        philibert ? el('li', {}, link(philibert.url, `Philibert, « ${philibert.nom} »`), ` : ${countOf(philibert.lus, 'article')}, lus le ${formatDay(philibert.date)}${philibert.suite ? ' ; la liste continue' : ''}.`) : '',
        bnf ? el('li', {}, `Catalogue de la BnF : ${countOf(bnf.lus, 'volume retenu', 'volumes retenus')}${bnf.total > bnf.lus ? ` sur ${bnf.total} notices` : ''}, lus le ${formatDay(bnf.date)}.`) : '',
        added ? el('li', {}, `Vous : ${countOf(added, 'ouvrage ajouté', 'ouvrages ajoutés')}.`) : '') : '',
      extentPart(range),
      el('p', { className: 'note' }, 'Philibert donne ce qui est en vente, la BnF surtout les titres anciens. Entre les deux, beaucoup d\'ouvrages épuisés manquent : ajoutez ceux que vous connaissez.'),
      el('p', { role: 'status', className: message ? 'range-message' : 'visually-hidden' }, message),
      el('div', { className: 'actions' },
        philibert?.suite && relay ? el('button', { type: 'button', className: 'primary', disabled: busy, onclick: () => readShop(philibert.suite) }, 'Lire la suite de la liste') : '',
        el('button', { type: 'button', className: range?.volumes ? '' : 'primary', disabled: busy, onclick: readBnf }, bnf ? 'Relire à la BnF' : 'Chercher à la BnF'),
        canEditLibrary() ? el('button', { type: 'button', id: 'range-add', onclick: () => openForm() }, 'Ajouter un ouvrage') : ''),
      relay ? form : el('p', { className: 'note' }, 'Pour lire aussi Philibert : adresse du relais à indiquer dans ', el('a', { href: '#/reglages?ouvrir=avance' }, 'Menu → Avancé'), '.'));
  }

  function render() {
    const items = getItems();
    const range = getRange(id);
    const comparison = compareRange(range, items, name);
    const { chezMoi, connue } = comparison;
    const editable = canEditLibrary();
    const count = (possession) => chezMoi.filter((item) => item.possession === possession).length;
    const focused = root.contains(document.activeElement) && document.activeElement.id;
    // Une ligne ajoutée ou mise de côté quitte la liste : la suivante reprend le focus.
    const rows = '.range-row, .range-hanging ul > li';
    const place = [...root.querySelectorAll(rows)].indexOf(document.activeElement.closest(rows));
    const sources = sourcesPart(range, chezMoi);
    root.replaceChildren(el('div', { className: 'range-page' },
      el('p', { className: 'range-back' }, el('a', { href: '#/gamme' }, icon('previous'), 'Toutes les gammes')),
      el('h1', { tabIndex: -1 }, name),
      el('p', {}, `${[countOf(count('possede'), 'volume possédé', 'volumes possédés', { none: 'Aucun volume possédé' }), count('wishlist') && `${count('wishlist')} en wishlist`, count('attendu') && countOf(count('attendu'), 'attendu')].filter(Boolean).join(', ')}. ${rangeSentence(name)}`),
      about,
      connue || chezMoi.length > 1 ? views() : '',
      view === 'chronologie' ? (hung() ? hanging(comparison, editable) : timeline(comparison, range, editable)) : chezMoi.length ? el('section', { 'aria-labelledby': 'range-owned' }, el('h2', { id: 'range-owned' }, 'Dans votre bibliothèque'), owned(chezMoi)) : '',
      connue && view === 'manques' ? missing(comparison, range, editable) : '',
      sources));
    if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
    else if (place >= 0) ([...root.querySelectorAll(rows)].at(place)?.querySelector(':scope > :is(button, a)') ?? root.querySelector('h1')).focus({ preventScroll: true });
  }

  render();
  const refresh = () => {
    if (root.querySelector('dialog[open]')) return; // saisie en cours (S62)
    if (!root.contains(document.activeElement) || !['INPUT', 'SELECT'].includes(document.activeElement.tagName)) render();
  };
  phoneScreen.addEventListener('change', refresh);
  const unsubscribe = subscribe(refresh);
  return () => {
    phoneScreen.removeEventListener('change', refresh);
    unsubscribe();
  };
}
