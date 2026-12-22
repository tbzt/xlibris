// Écran d'une gamme de jeu de rôle (S55) : ce que l'on a, ce qui manque d'après les listes lues, d'où viennent ces listes.
// « #/gamme » : toutes les gammes ; « #/gamme?nom=… » : l'une d'elles. Une page ou une requête par geste.

import { getRelay } from '../keys.js';
import { compareRange, mergeReading, rangeId, rangesOf, stillListed, wishlistVolume } from '../ranges.js';
import { searchRange } from '../sources/bnf.js';
import { findRangeOfProduct, isProductUrl, rangeUrl, readRangePage } from '../sources/philibertrange.js';
import { pageSearchLinks } from '../sources/productpage.js';
import { compareItems, coverRatio, createColorLookup, describeItem, spineTitle } from '../spine.js';
import { addItem, canEditLibrary, getItems, getRange, saveRange, subscribe } from '../store.js';
import { capitalize, countOf } from '../words.js';
import { queueRecordOpen } from './collection.js';
import { coverImage, plate } from './cover.js';
import { el, icon } from './dom.js';
import { offerUndo, offerUndoAdd } from './undo.js';
import { formatDay } from './view-helpers.js';

const today = () => new Date().toISOString().slice(0, 10);
const SOURCE_NAMES = { philibert: 'Philibert', bnf: 'BnF' };
const euros = (amount) => amount.toLocaleString('fr', { style: 'currency', currency: 'EUR' });

export const rangeHref = (name) => `#/gamme?nom=${encodeURIComponent(name)}`;
const askedName = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('nom')?.trim() ?? '';

/** « 14 manquants d'après Philibert et la BnF », ou « étendue inconnue » : la même phrase dans la fiche et ici. */
export function rangeSentence(name) {
  const range = getRange(rangeId(name));
  const { connue, manquants } = compareRange(range, getItems(), name);
  if (!connue) return 'Étendue inconnue : aucune liste lue.';
  const from = [range.lectures.philibert && 'Philibert', range.lectures.bnf && 'la BnF'].filter(Boolean).join(' et ');
  return manquants.length ? `${countOf(manquants.length, 'manquant')} d'après ${from}.` : `Rien ne manque d'après ${from}.`;
}

function renderIndex(root) {
  const ranges = rangesOf(getItems());
  root.replaceChildren(
    el('h1', {}, 'Gammes'),
    ranges.length ? el('ul', { className: 'range-index' }, ...ranges.map(({ nom, volumes }) => el('li', {},
      el('a', { href: rangeHref(nom) }, nom),
      el('span', { className: 'note' }, `${countOf(volumes.filter(({ possession }) => possession === 'possede').length, 'possédé', 'possédés', { none: 'aucun possédé' })}. ${rangeSentence(nom)}`))))
      : el('p', {}, 'Aucune gamme : le champ « Gamme » des fiches est vide. L\'', el('a', { href: '#/entretien' }, 'Entretien'), ' peut le chercher.'));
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

  // ——— Rendu ———

  /** Volumes de la bibliothèque, en couvertures ; toucher ouvre la fiche. */
  function owned(items) {
    const colorOf = createColorLookup(getItems());
    return el('ul', { className: 'range-shelf' }, ...items.toSorted(compareItems).map((item) => {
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
      volume.ligne && rangeId(volume.ligne) !== id && volume.ligne, volume.editeur, volume.annee, shop,
      volume.vus.bnf && (volume.vus.bnf.url ? link(volume.vus.bnf.url, 'BnF') : 'BnF'),
    ].filter(Boolean);
    return el('p', { className: 'note' }, ...parts.flatMap((part, index) => [index ? ' · ' : '', ...[part].flat().filter(Boolean)]));
  }

  const titleOf = ({ titre, sousTitre }) => [titre, sousTitre].filter(Boolean).join(' : ');

  function missingRow({ volume }, comparison, editable) {
    const model = comparison.chezMoi[0];
    const wish = el('button', {
      type: 'button', className: 'range-wish', 'aria-label': `Ajouter « ${volume.titre} » en wishlist`, title: 'Ajouter en wishlist',
      onclick: () => {
        const added = addItem(wishlistVolume(volume, name, model));
        offerUndoAdd(`« ${volume.titre} » ajouté en wishlist.`, [added]);
      },
    }, icon('heart'));
    // Rapprochement manqué (titres trop différents) : l'utilisateur dit lequel de ses volumes c'est.
    const choice = comparison.horsListe.length && el('select', { 'aria-label': `Lequel de vos volumes est « ${volume.titre} » ?` },
      el('option', { value: '' }, 'Je l\'ai déjà, c\'est…'),
      ...comparison.horsListe.map((item) => el('option', { value: item.id }, spineTitle(item))));
    choice && choice.addEventListener('change', () => {
      if (choice.value) change({ liens: { ...getRange(id).liens, [volume.cle]: choice.value } }, `« ${volume.titre} » relié à votre volume.`);
    });
    return el('li', { className: 'range-row' },
      el('div', {}, el('p', { className: 'range-title' }, titleOf(volume)), facts(volume),
        editable ? keepOpen(volume.cle, el('details', { className: 'range-fix' }, el('summary', {}, 'Pas un manque ?'),
          el('div', { className: 'actions' }, choice || '', el('button', { type: 'button', onclick: () => setAside(volume, true) }, 'Mettre de côté')))) : ''),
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
      manquants.length ? '' : el('p', {}, 'Rien, d\'après les listes lues.'),
      group('sold', 'En vente chez Philibert', sold, true),
      group('older', 'Plus anciens ou introuvables en boutique', older, !sold.length),
      autresEditions.length ? keepOpen('editions', el('details', { className: 'range-group' }, el('summary', {}, `Vous en avez une autre édition (${autresEditions.length})`),
        el('ul', { className: 'range-list' }, ...autresEditions.map(({ volume, item }) => el('li', { className: 'range-row' }, el('div', {},
          el('p', { className: 'range-title' }, titleOf(volume)), facts(volume),
          el('p', { className: 'note' }, `Chez vous : ${[item.meta.editeur, item.meta.annee].filter(Boolean).join(', ') || describeItem(item)}`))))))) : '',
      ecartes.length ? keepOpen('aside', el('details', { className: 'range-group' }, el('summary', {}, `Mis de côté : dés, autres gammes de la page, vos choix (${ecartes.length})`),
        el('ul', { className: 'range-list' }, ...ecartes.map(({ volume }) => el('li', { className: 'range-row' }, el('div', {}, el('p', { className: 'range-title' }, titleOf(volume)), facts(volume)),
          editable ? el('button', { type: 'button', 'aria-label': `Remettre « ${volume.titre} » dans la liste`, onclick: () => setAside(volume, false) }, 'Remettre') : ''))))) : '');
  }

  function sourcesPart(range, chezMoi) {
    const { philibert, bnf } = range?.lectures ?? {};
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
      el('h2', { id: 'range-sources' }, 'D\'où vient la liste'),
      philibert || bnf ? el('ul', { className: 'record-list' },
        philibert ? el('li', {}, link(philibert.url, `Philibert, « ${philibert.nom} »`), ` : ${countOf(philibert.lus, 'article')}, lus le ${formatDay(philibert.date)}${philibert.suite ? ' ; la liste continue' : ''}.`) : '',
        bnf ? el('li', {}, `Catalogue de la BnF : ${countOf(bnf.lus, 'volume')}, lus le ${formatDay(bnf.date)}.`) : '') : '',
      el('p', { className: 'note' }, 'Philibert donne ce qui est en vente, la BnF surtout les titres anciens. Un volume absent des deux peut exister.'),
      el('p', { role: 'status', className: message ? 'range-message' : 'visually-hidden' }, message),
      el('div', { className: 'actions' },
        philibert?.suite && relay ? el('button', { type: 'button', className: 'primary', disabled: busy, onclick: () => readShop(philibert.suite) }, 'Lire la suite de la liste') : '',
        el('button', { type: 'button', className: range?.volumes ? '' : 'primary', disabled: busy, onclick: readBnf }, bnf ? 'Relire à la BnF' : 'Chercher à la BnF')),
      relay ? form : el('p', { className: 'note' }, 'Pour lire aussi Philibert : adresse du relais à indiquer dans ', el('a', { href: '#/reglages' }, 'Réglages'), ' → Avancé.'));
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
    const place = [...root.querySelectorAll('.range-row')].indexOf(document.activeElement.closest('.range-row'));
    const sources = sourcesPart(range, chezMoi);
    root.replaceChildren(el('div', { className: 'range-page' },
      el('p', { className: 'range-back' }, el('a', { href: '#/gamme' }, icon('previous'), 'Toutes les gammes')),
      el('h1', { tabIndex: -1 }, name),
      el('p', {}, `${[countOf(count('possede'), 'volume possédé', 'volumes possédés', { none: 'Aucun volume possédé' }), count('wishlist') && `${count('wishlist')} en wishlist`, count('attendu') && countOf(count('attendu'), 'attendu')].filter(Boolean).join(', ')}. ${rangeSentence(name)}`),
      chezMoi.length ? el('section', { 'aria-labelledby': 'range-owned' }, el('h2', { id: 'range-owned' }, 'Dans votre bibliothèque'), owned(chezMoi)) : '',
      connue ? missing(comparison, range, editable) : '',
      sources));
    if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
    else if (place >= 0) ([...root.querySelectorAll('.range-row')].at(place)?.querySelector(':scope > button') ?? root.querySelector('h1')).focus({ preventScroll: true });
  }

  render();
  return subscribe(() => {
    if (!root.contains(document.activeElement) || !['INPUT', 'SELECT'].includes(document.activeElement.tagName)) render();
  });
}
