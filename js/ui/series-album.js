// L'album d'une série (S106, docs/proposition-ressenti-2.md § 2.2) : « #/serie » toutes les séries ; « #/serie?id=… » l'une
// d'elles, un emplacement par tome, une silhouette numérotée pour un tome absent. Conçu d'abord pour le Cabinet : la couleur
// de la salle, le nom en grand, des nombres ; ni jauge ni phrase d'ambiance.
//
// « complète » seulement si l'utilisateur dit en combien de tomes la série est finie (js/series.js). Toucher une silhouette
// propose la wishlist et, si un ami du cercle a ce tome, son écran, où l'on peut demander à l'emprunter. Aucun lien marchand.
// « &colle=id » (lien « Voir l'album » du Scanner) : le tome qui vient d'arriver se pose à sa place.

import { friendsWith } from '../circle.js';
import { CATEGORY_LABELS } from '../catalog.js';
import { localDay } from '../day.js';
import { albumLine, declareTotal, formatNumbers, missingTomes, seriesAlbum, seriesDocId, seriesList, wishlistTome } from '../series.js';
import { coverRatio, createColorLookup, describeItem, spineTitle } from '../spine.js';
import { addItems, canEditLibrary, getFriendCatalogues, getItems, getSeriesTotals, getUpkeep, saveSeriesTotal, subscribe } from '../store.js';
import { salleOf, toCloth } from '../style.js';
import { isLeft, isPostponed } from '../upkeep.js';
import { countOf } from '../words.js';
import { explain, leave, lineButton, putOff } from './answers.js';
import { queueRecordOpen } from './collection.js';
import { coverImage, plate } from './cover.js';
import { el, icon } from './dom.js';
import { offerUndo, offerUndoAdd } from './undo.js';

const GLUE = 520; // ms : le tome arrivé se pose
const WORDS = { wishlist: 'Wishlist', attendu: 'Attendu', emprunte: 'Emprunté' };

export const seriesHref = (id, glued = null) => `#/serie?id=${encodeURIComponent(id)}${glued ? `&colle=${encodeURIComponent(glued)}` : ''}`;
const param = (name) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(name)?.trim() ?? '';

/** Séries à trou, sauf celles remises à plus tard ou laissées telles quelles (S113). Dans l'Entretien jusqu'à S114. */
function missingHere() {
  const upkeep = getUpkeep();
  return missingTomes(getItems()).filter((entry) => !isPostponed(upkeep, seriesKeyOf(entry), localDay()) && !isLeft(upkeep, seriesKeyOf(entry)));
}
const seriesKeyOf = (entry) => `serie:${seriesDocId(entry.modele)}`;

/** Séries incomplètes, avec ajout en wishlist des tomes manquants. */
function missingSection(series, editable) {
  const add = (entry, numbers, button) => {
    const ids = addItems(numbers.map((number) => wishlistTome(entry.modele, number, localDay())));
    button.disabled = true;
    button.textContent = numbers.length > 1 ? `${numbers.length} tomes ajoutés en wishlist` : 'Ajouté en wishlist';
    offerUndoAdd(`${entry.serie} : ${button.textContent.toLowerCase()}.`, ids);
  };
  if (!series.length) return '';
  return el('section', { 'aria-labelledby': 'series-missing', className: 'series-missing' },
    el('h2', { id: 'series-missing' }, 'Tomes manquants'),
    el('ul', { className: 'missing-list' }, ...series.map((entry) => {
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
    })),
    explain('D\'après les champs « Série » et « Tome » des fiches (tomes numérotés seulement) : chaque série possédée doit être complète jusqu\'à son dernier tome numéroté. Les tomes parus après le dernier possédé ne sont pas connus de l\'application.', true));
}

function renderIndex(root) {
  const list = seriesList(getItems(), getSeriesTotals());
  root.replaceChildren(el('div', { className: 'range-page album-index-page' },
    el('h1', {}, 'Séries'),
    missingSection(missingHere(), canEditLibrary()),
    list.length
      ? el('ul', { className: 'range-index' }, ...list.map(({ id, nom, album }) => el('li', {},
        el('a', { href: seriesHref(id) }, nom), el('span', { className: 'note' }, albumLine(album)))))
      : el('p', {}, 'Aucune série : le champ « Série » des fiches est vide.')));
}

export function renderSeriesAlbum(root) {
  const id = param('id');
  if (!id) {
    renderIndex(root);
    return subscribe(() => renderIndex(root));
  }
  let offered = null; // numéro de la silhouette touchée
  let glued = param('colle') || null; // une fois posé, on ne le rejoue pas

  /** Sous une silhouette touchée : wishlist, et qui l'a dans le cercle. */
  function offer(album, n) {
    const modele = album.slots.find(({ item }) => item)?.item ?? album.horsNumero[0];
    const friends = friendsWith(getFriendCatalogues(), { titre: album.nom, tome: String(n) });
    const wish = () => {
      offered = null; // fermé avant l'ajout : le magasin redessine aussitôt
      const ids = addItems([wishlistTome(modele, n, localDay())]);
      offerUndoAdd(`${album.nom} : tome ${n} ajouté en wishlist.`, ids);
      root.querySelector(`.album-slots > li:nth-child(${n}) a`)?.focus();
    };
    return el('div', { className: 'album-offer', id: 'album-offer' },
      el('h2', {}, `Tome ${n}`),
      el('div', { className: 'actions' },
        canEditLibrary() && modele ? el('button', { type: 'button', className: 'primary', onclick: wish }, 'Ajouter en wishlist') : '',
        ...friends.map(({ catalogue }) => el('a', { href: `#/cercle?ami=${encodeURIComponent(catalogue.de)}` }, `Chez ${catalogue.nom || 'un ami'}`)),
        el('button', { type: 'button', className: 'link', onclick: () => { offered = null; render(); root.querySelector(`[data-n="${n}"]`)?.focus(); } }, 'Fermer')),
      friends.length ? '' : el('p', { className: 'note' }, 'Personne dans votre cercle ne le montre.'));
  }

  function slot(album, { n, item }, colorOf) {
    if (!item) {
      return el('li', { className: 'album-slot is-empty' },
        el('button', {
          type: 'button', className: 'album-silhouette', 'data-n': n, 'aria-expanded': String(offered === n), 'aria-controls': 'album-offer',
          'aria-label': `Tome ${n}, absent`, onclick: () => { offered = offered === n ? null : n; render(); root.querySelector('#album-offer button, #album-offer a')?.focus(); },
        }, el('span', { 'aria-hidden': 'true' }, String(n))));
    }
    const face = coverImage(item, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(item)), spineTitle(item));
    face.style.setProperty('--ratio', coverRatio(item));
    return el('li', { className: 'album-slot', 'data-id': item.id, 'data-state': item.possession },
      el('a', { href: '#/', 'aria-label': `Ouvrir la fiche : ${describeItem(item)}`, onclick: () => queueRecordOpen(item.id) }, face),
      WORDS[item.possession] ? el('span', { className: 'status-word', 'aria-hidden': 'true' }, WORDS[item.possession]) : '',
      el('p', { className: 'album-number', 'aria-hidden': 'true' }, String(n)));
  }

  /** « Série finie en … tomes » : la seule façon de dire « complète ». */
  function totalPart(album) {
    const problem = el('p', { className: 'add-problem', role: 'alert', hidden: true });
    const save = (value, text) => {
      try {
        const before = getSeriesTotals().get(id) ?? null;
        saveSeriesTotal(id, declareTotal(value, localDay()));
        offerUndo(text, () => saveSeriesTotal(id, before));
      } catch (error) {
        problem.textContent = error.message;
        problem.hidden = false;
      }
    };
    if (album.total != null) {
      const highest = album.slots.findLast(({ item }) => item)?.n;
      return el('div', { className: 'album-total' },
        el('p', {}, `Finie en ${countOf(album.total, 'tome')}, selon vous.`),
        album.depasse ? el('p', {}, `Le tome ${highest} est chez vous. `, el('button', { type: 'button', className: 'link', onclick: () => save(highest, `${album.nom} : finie en ${highest} tomes.`) }, `Passer à ${highest}`)) : '',
        el('button', { type: 'button', className: 'link', onclick: () => save(null, `${album.nom} : nombre de tomes retiré.`) }, 'Ne plus le dire'), problem);
    }
    const input = el('input', { id: 'album-total', type: 'number', min: '1', max: '300', step: '1', inputMode: 'numeric', value: album.slots.length || '' });
    return el('form', { className: 'album-total', onsubmit: (event) => { event.preventDefault(); save(input.value, `${album.nom} : finie en ${input.value} tomes.`); } },
      el('label', { htmlFor: 'album-total' }, 'Série finie en'), input, el('span', {}, 'tomes'),
      el('button', {}, 'Enregistrer'), problem);
  }

  /** Format des silhouettes : celui du premier tome de la série, pour qu'un absent ait la taille des autres. */
  const shape = (album) => { const first = album.slots.find(({ item }) => item)?.item; return first ? coverRatio(first) : '2 / 3'; };

  function render() {
    const items = getItems();
    const album = seriesAlbum(items, id, getSeriesTotals().get(id));
    if (!album) {
      root.replaceChildren(el('div', { className: 'range-page' },
        el('p', { className: 'range-back' }, el('a', { href: '#/serie' }, icon('previous'), 'Toutes les séries')),
        el('h1', {}, 'Série introuvable'), el('p', {}, 'Aucun volume de la bibliothèque affichée ne porte cette série.')));
      return;
    }
    const colorOf = createColorLookup(items);
    const slots = album.slots.map((entry) => slot(album, entry, colorOf));
    const at = album.slots.findIndex(({ n, item }) => n === offered && !item);
    if (at >= 0) slots.splice(at + 1, 0, el('li', { className: 'album-offer-row' }, offer(album, offered)));
    root.replaceChildren(el('div', { className: 'range-page album-page' },
      el('p', { className: 'range-back' }, el('a', { href: '#/serie' }, icon('previous'), 'Toutes les séries')),
      el('section', { className: 'album-band', 'data-salle': salleOf(album.type), 'aria-labelledby': 'album-title' },
        el('h1', { id: 'album-title', tabIndex: -1 }, album.nom),
        el('p', { className: 'album-line' }, albumLine(album)),
        album.slots.length ? el('ol', { className: 'album-slots', 'aria-label': 'Tomes', style: `--ratio: ${shape(album)}` }, ...slots) : '',
        album.horsNumero.length ? el('div', { className: 'album-extra' },
          el('h2', {}, 'Hors numéros'),
          el('ul', { className: 'album-slots' }, ...album.horsNumero.map((item) => {
            const face = coverImage(item, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(item)), spineTitle(item));
            face.style.setProperty('--ratio', coverRatio(item));
            return el('li', { className: 'album-slot', 'data-state': item.possession },
              el('a', { href: '#/', 'aria-label': `Ouvrir la fiche : ${describeItem(item)}`, onclick: () => queueRecordOpen(item.id) }, face),
              el('p', { className: 'album-number' }, item.meta.tome || item.meta.titre));
          }))) : ''),
      album.slots.length ? totalPart(album) : ''));
    if (glued) glue(root, glued);
    glued = null;
  }

  render();
  return subscribe(() => {
    if (root.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // saisie en cours
    render();
  });
}

/** Le tome arrivé se pose à sa place : il descend un peu et prend sa taille ; rien si les animations sont réduites. */
function glue(root, itemId) {
  const node = root.querySelector(`.album-slot[data-id="${CSS.escape(itemId)}"]`);
  if (!node) return;
  node.scrollIntoView({ block: 'nearest' });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !node.animate) return;
  node.animate([
    { transform: 'translateY(-1.5rem) scale(1.12) rotate(-3deg)', opacity: 0 },
    { transform: 'translateY(.25rem) scale(.98)', opacity: 1, offset: 0.75 },
    { transform: 'none', opacity: 1 },
  ], { duration: GLUE, easing: 'cubic-bezier(.3,.7,.4,1)' });
}
