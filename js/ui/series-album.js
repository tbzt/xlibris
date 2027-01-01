// L'album d'une série (S106, docs/proposition-ressenti-2.md § 2.2) : « #/serie » toutes les séries ; « #/serie?id=… » l'une
// d'elles, un emplacement par tome, une silhouette numérotée pour un tome absent. Conçu d'abord pour le Cabinet : la couleur
// de la salle, le nom en grand, des nombres ; ni jauge ni phrase d'ambiance.
//
// « complète » seulement si l'utilisateur dit en combien de tomes la série est finie (js/series.js). Toucher une silhouette
// propose la wishlist et, si un ami du cercle a ce tome, son écran, où l'on peut demander à l'emprunter. Aucun lien marchand.
// « &colle=id » (lien « Voir l'album » du Scanner) : le tome qui vient d'arriver se pose à sa place.

import { friendsWith } from '../circle.js';
import { localDay } from '../day.js';
import { cleanIssue } from '../issues.js';
import { albumLine, declareTotal, formatNumbers, missingTomes, publishedTome, seriesAlbum, seriesDocId, seriesList, shownSlots, wishlistTome } from '../series.js';
import { coverRatio, createColorLookup, describeItem, spineTitle } from '../spine.js';
import { addItems, canEditLibrary, getFriendCatalogues, getItems, getSeriesTotals, getUpkeep, saveSeriesTotal, subscribe } from '../store.js';
import { salleOf, toCloth } from '../style.js';
import { isLeft, isPostponed } from '../upkeep.js';
import { countOf } from '../words.js';
import { explain, leave, lineButton, putOff } from './answers.js';
import { volumeHref } from '../volume-link.js';
import { coverImage, plate } from './cover.js';
import { el, icon } from './dom.js';
import { emptyPlace } from './empty.js';
import { factsBlock } from './facts.js';
import { findForItem } from '../sources/wikidata.js';
import { offerUndo, offerUndoAdd } from './undo.js';

const GLUE = 520; // ms : le tome arrivé se pose
const WORDS = { wishlist: 'Wishlist', attendu: 'Attendu', emprunte: 'Emprunté' };

export const seriesHref = (id, glued = null) => `#/serie?id=${encodeURIComponent(id)}${glued ? `&colle=${encodeURIComponent(glued)}` : ''}`;
const param = (name) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(name)?.trim() ?? '';

/** Séries à trou, sauf celles remises à plus tard ou laissées telles quelles (S113). Dans l'Entretien jusqu'à S114. */
function missingHere() {
  const upkeep = getUpkeep();
  return missingTomes(getItems(), getSeriesTotals()).filter((entry) => !isPostponed(upkeep, seriesKeyOf(entry), localDay()) && !isLeft(upkeep, seriesKeyOf(entry)));
}
const seriesKeyOf = (entry) => `serie:${seriesDocId(entry.modele)}`;

const WANTED = { toutes: 'Toutes', trous: 'À compléter', completes: 'Complètes' };
let wanted = 'toutes'; // gardé pendant la visite
const LONG = 8; // au-delà, sur téléphone, les tomes sont plus petits (S149)
const STRIP = 40; // places montrées sur l'étagère d'une série ; l'album montre tout

/** Ce qui manque à une série, et de quoi répondre, sur sa propre ligne. */
function missingActions(entry) {
  const { serie, manquants, modele } = entry;
  const add = () => offerUndoAdd(`${serie} : ${manquants.length > 1 ? `${manquants.length} tomes ajoutés` : `tome ${manquants[0]} ajouté`} en wishlist.`, addItems(manquants.map((number) => wishlistTome(modele, number, localDay(), publishedTome(getSeriesTotals().get(seriesDocId(modele)), number)))));
  return el('div', { className: 'actions' },
    lineButton(manquants.length > 1 ? `Ajouter les ${manquants.length} en wishlist` : `Ajouter le tome ${manquants[0]} en wishlist`, serie, add),
    lineButton('Plus tard', serie, () => putOff([seriesKeyOf(entry)], serie)),
    lineButton('Laisser tel quel', serie, () => leave(seriesKeyOf(entry), { texte: `« ${serie} » : tomes manquants` }, serie)));
}

/** L'index des séries (S131) : chacune est l'ensemble de ses tomes, posés côte à côte ; un vide numéroté tient la place d'un absent. */
function renderIndex(root) {
  const items = getItems();
  const list = seriesList(items, getSeriesTotals());
  const holes = new Map(missingHere().map((entry) => [seriesDocId(entry.modele), entry]));
  const kept = { toutes: () => true, trous: ({ id }) => holes.has(id), completes: ({ album }) => album.complete };
  const counts = Object.fromEntries(Object.keys(WANTED).map((name) => [name, list.filter(kept[name]).length]));
  if (!counts[wanted]) wanted = 'toutes';
  const colorOf = createColorLookup(items);
  const editable = canEditLibrary();
  const place = ({ n, item, numeros }) => {
    if (!item) return el('li', { className: 'is-empty' }, String(n));
    const face = coverImage(item, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(item)), numeros?.length > 1 ? formatNumbers(numeros) : item.meta.tome || spineTitle(item));
    face.style.setProperty('--ratio', coverRatio(item));
    return el('li', { 'data-state': item.possession }, face);
  };
  const row = ({ id, nom, type, album }) => el('li', { 'data-salle': salleOf(type), className: [album.complete && 'is-complete', album.slots.length + album.horsNumero.length > LONG && 'is-long'].filter(Boolean).join(' ') },
    el('a', { href: seriesHref(id) }, el('span', { className: 'series-name' }, nom),
      el('ul', { className: 'series-strip', 'aria-hidden': 'true' }, ...[...shownSlots(album.slots), ...album.horsNumero.map((item) => ({ item }))].slice(0, STRIP).map(place))),
    el('p', { className: 'note' }, albumLine(album)), editable && holes.has(id) ? missingActions(holes.get(id)) : '');
  root.replaceChildren(el('div', { className: 'range-page album-index-page' },
    el('h1', {}, 'Séries'),
    counts.trous || counts.completes ? el('div', { className: 'choices segmented', role: 'group', 'aria-label': 'Séries montrées' }, ...Object.entries(WANTED).filter(([name]) => counts[name]).map(([name, label]) => el('button', {
      type: 'button', id: `series-${name}`, 'aria-pressed': String(name === wanted), onclick: () => { wanted = name; renderIndex(root); document.getElementById(`series-${name}`)?.focus(); },
    }, `${label} ${counts[name].toLocaleString('fr')}`))) : '',
    list.length ? el('ul', { className: 'range-index series-shelves' }, ...list.filter(kept[wanted]).map(row)) : emptyPlace('Aucune série : le champ « Série » des fiches est vide.', { label: 'Séries' }),
    counts.trous ? explain('Un vide est un tome absent entre le premier et le dernier que vous avez, d\'après les champs « Série » et « Tome ». Ce qui a paru après votre dernier tome n\'est connu que des séries lues à la Bédéthèque (« Collationner » l\'un de leurs volumes) ; pour les autres, dites dans l\'album en combien de tomes la série est finie.', true) : ''));
}

export function renderSeriesAlbum(root) {
  const id = param('id');
  if (!id) {
    renderIndex(root);
    return subscribe(() => renderIndex(root));
  }
  let offered = null; // numéro de la silhouette touchée
  let arriving = null; // S193 : tome tout juste souhaité ; le clavier y va quand il paraît, un instant après
  let glued = param('colle') || null; // une fois posé, on ne le rejoue pas

  /** Sous une silhouette touchée : wishlist, et qui l'a dans le cercle. */
  function offer(album, n) {
    const modele = album.slots.find(({ item }) => item)?.item ?? album.horsNumero[0];
    const paru = publishedTome(getSeriesTotals().get(id), n);
    const friends = friendsWith(getFriendCatalogues(), { titre: album.nom, tome: String(n) });
    const wish = () => {
      offered = null; // fermé avant l'ajout : le magasin redessine aussitôt
      const ids = addItems([wishlistTome(modele, n, localDay(), paru)]);
      offerUndoAdd(`${album.nom} : tome ${n} ajouté en wishlist.`, ids);
      [arriving] = ids;
    };
    return el('div', { className: 'album-offer', id: 'album-offer' },
      paru?.couvertureUrl ? coverImage({ type: album.type, meta: paru }, { className: 'album-offer-cover', alt: '' }) : '',
      el('h2', {}, `Tome ${n}`, paru ? ` : ${paru.titre}` : ''),
      paru ? el('p', { className: 'note' }, [paru.editeur, paru.annee].filter(Boolean).join(', '), paru.editeur || paru.annee ? ' · ' : '', el('a', { href: paru.pageUrl ?? getSeriesTotals().get(id).parus.url, target: '_blank', rel: 'noopener noreferrer' }, 'Bédéthèque')) : '',
      el('div', { className: 'actions' },
        canEditLibrary() && modele ? el('button', { type: 'button', className: 'primary', onclick: wish }, 'Ajouter en wishlist') : '',
        ...friends.map(({ catalogue }) => el('a', { href: `#/cercle?ami=${encodeURIComponent(catalogue.de)}` }, `Chez ${catalogue.nom || 'un·e ami·e'}`)),
        el('button', { type: 'button', className: 'link', onclick: () => { offered = null; render(); root.querySelector(`[data-n="${n}"]`)?.focus(); } }, 'Fermer')),
      friends.length ? '' : el('p', { className: 'note' }, 'Personne dans votre cercle ne le montre.'));
  }

  function slot(album, { n, item, numeros }, colorOf) {
    if (!item) {
      const paru = publishedTome(getSeriesTotals().get(id), n);
      return el('li', { className: 'album-slot is-empty' },
        el('button', {
          type: 'button', className: 'album-silhouette', 'data-n': n, 'aria-expanded': String(offered === n), 'aria-controls': 'album-offer',
          'aria-label': `Tome ${n}${paru ? ` : ${paru.titre}` : ''}, absent`, title: paru?.titre ?? '', onclick: () => { offered = offered === n ? null : n; render(); root.querySelector('#album-offer button, #album-offer a')?.focus(); },
        }, el('span', { 'aria-hidden': 'true' }, String(n))));
    }
    const face = coverImage(item, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(item)), spineTitle(item));
    face.style.setProperty('--ratio', coverRatio(item));
    return el('li', { className: 'album-slot', 'data-id': item.id, 'data-state': item.possession },
      el('a', { href: volumeHref(item.id), 'aria-label': `Ouvrir la fiche : ${describeItem(item)}` }, face),
      WORDS[item.possession] ? el('span', { className: 'status-word', 'aria-hidden': 'true' }, WORDS[item.possession]) : '',
      el('p', { className: 'album-number', 'aria-hidden': 'true' }, album.type === 'magazine' ? cleanIssue(item.meta.tome) : formatNumbers(numeros))); // un numéro double : « 4001-4002 »
  }

  /** « Série finie en … tomes » : dit par vous, ou par la page de la série à la Bédéthèque (S176) ; votre réponse passe avant. */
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
    const highest = album.slots.findLast(({ item }) => item)?.n;
    const read = getSeriesTotals().get(id)?.parus;
    const source = read ? el('a', { href: read.url, target: '_blank', rel: 'noopener noreferrer' }, 'la Bédéthèque') : null;
    if (album.selon === 'vous') {
      return el('div', { className: 'album-total' },
        el('p', {}, `Finie en ${countOf(album.total, 'tome')}, selon vous.`),
        album.depasse ? el('p', {}, `Le tome ${highest} est chez vous. `, el('button', { type: 'button', className: 'link', onclick: () => save(highest, `${album.nom} : finie en ${highest} tomes.`) }, `Passer à ${highest}`)) : '',
        el('button', { type: 'button', className: 'link', onclick: () => save(null, `${album.nom} : nombre de tomes retiré.`) }, 'Ne plus le dire'), problem);
    }
    const input = el('input', { id: 'album-total', type: 'number', min: '1', max: '300', step: '1', inputMode: 'numeric', value: album.slots.length || '' });
    const said = !read ? '' : el('p', {}, album.total != null ? `Finie en ${countOf(album.total, 'tome')}, d'après ` : `${countOf(read.tomes.at(-1).n, 'tome paru', 'tomes parus')}, d'après `, source, `, page lue le ${new Date(`${read.date}T12:00`).toLocaleDateString('fr')}.`,
      read.finie === false ? ' Série en cours.' : '', album.depasse ? ` Le tome ${highest} est pourtant chez vous.` : '');
    return el('form', { className: 'album-total', onsubmit: (event) => { event.preventDefault(); save(input.value, `${album.nom} : finie en ${input.value} tomes.`); } },
      said, el('label', { htmlFor: 'album-total' }, read ? 'Selon vous, finie en' : 'Série finie en'), input, el('span', {}, 'tomes'),
      el('button', {}, 'Enregistrer'), problem);
  }

  /** Format des silhouettes : celui du premier tome de la série, pour qu'un absent ait la taille des autres. */
  const shape = (album) => { const first = album.slots.find(({ item }) => item)?.item; return first ? coverRatio(first) : '2 / 3'; };

  let facts = null; // S152 : ce que Wikidata dit de la série, demandé une fois par visite

  function render() {
    const items = getItems();
    const album = seriesAlbum(items, id, getSeriesTotals().get(id));
    if (!album) {
      root.replaceChildren(el('div', { className: 'range-page' },
        el('p', { className: 'range-back' }, el('a', { href: '#/serie' }, icon('previous'), 'Toutes les séries')),
        el('h1', {}, 'Série introuvable'), el('p', {}, 'Aucun volume de la bibliothèque affichée ne porte cette série.')));
      return;
    }
    const known = [...album.slots.map(({ item }) => item), ...album.horsNumero].filter(Boolean);
    facts ??= factsBlock(findForItem({ type: album.type, meta: { serie: album.nom, auteurs: known[0]?.meta.auteurs } }));
    const colorOf = createColorLookup(items);
    const held = root.contains(document.activeElement) ? document.activeElement.closest('.album-slot')?.dataset.id : null; // le tome où est le clavier, gardé d'un dessin à l'autre
    const shown = shownSlots(album.slots);
    const slots = shown.map((entry) => slot(album, entry, colorOf));
    const at = shown.findIndex(({ n, item }) => n === offered && !item);
    if (at >= 0) slots.splice(at + 1, 0, el('li', { className: 'album-offer-row' }, offer(album, offered)));
    root.replaceChildren(el('div', { className: 'range-page album-page' },
      el('p', { className: 'range-back' }, el('a', { href: '#/serie' }, icon('previous'), 'Toutes les séries')),
      el('section', { className: 'album-band', 'data-salle': salleOf(album.type), 'aria-labelledby': 'album-title' },
        el('h1', { id: 'album-title', tabIndex: -1 }, album.nom),
        el('p', { className: 'album-line' }, albumLine(album)),
        album.incertain ? el('p', { className: 'note' }, 'Écrivez dans son champ « Tome » les numéros qu\'elle réunit, par exemple « 1-3 » : ce qui manque se comptera.') : '',
        facts,
        album.slots.length ? el('ol', { className: 'album-slots', 'aria-label': album.type === 'magazine' ? 'Numéros' : 'Tomes', style: `--ratio: ${shape(album)}` }, ...slots) : '',
        album.horsNumero.length ? el('div', { className: 'album-extra' },
          el('h2', {}, album.type === 'magazine' ? 'Hors-séries' : 'Hors numéros'),
          el('ul', { className: 'album-slots' }, ...album.horsNumero.map((item) => {
            const face = coverImage(item, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(item)), spineTitle(item));
            face.style.setProperty('--ratio', coverRatio(item));
            return el('li', { className: 'album-slot', 'data-state': item.possession },
              el('a', { href: volumeHref(item.id), 'aria-label': `Ouvrir la fiche : ${describeItem(item)}` }, face),
              el('p', { className: 'album-number' }, item.meta.tome || item.meta.titre));
          }))) : ''),
      album.slots.length && album.type !== 'magazine' ? totalPart(album) : '')); // S170 : on ne finit pas un magazine
    const next = arriving ?? held;
    const target = next && root.querySelector(`.album-slot[data-id="${CSS.escape(next)}"] a`);
    target?.focus({ preventScroll: true });
    if (target) arriving = null;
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
