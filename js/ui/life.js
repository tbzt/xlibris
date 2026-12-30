// Le Récit (S144, docs/brief-recit.md) : la vie de la bibliothèque, d'aujourd'hui aux débuts. Une vraie liste ordonnée, lisible sans le
// dessin (js/ui/tree-drawing.js). Toucher un fait ouvre sa fiche et votre phrase ; toucher une année montre le reste. Personnel : ni vitrine,
// ni florilège, ni cercle.

import { arrivalOf, arrivalText, parseArrival } from '../arrival.js';
import { localDay } from '../day.js';
import { PHRASE_MAX, phraseOn } from '../phrases.js';
import { searchItems } from '../search.js';
import {
  canEditLibrary, getDepartures, getGuardian, getItemsReadBy, getLibrary, getLifeKey, getPhrases, getSeriesTotals, getSettings, getTrophies, removeDepartures, restoreDeparture, saveItem, savePhrase, subscribe,
} from '../store.js';
import { ME } from '../readers.js';
import { SALLES } from '../style.js';
import { buildStory, isTellable, nameOf } from '../threads.js';
import { agree, countOf } from '../words.js';
import { chronicleHref } from './chronicle.js';
import { queueRecordOpen } from './collection.js';
import { coverImage } from './cover.js';
import { el } from './dom.js';
import { growsHere } from './guardian-watch.js';
import { drawTree, geometry } from './tree-drawing.js';
import { offerUndo } from './undo.js';

const COVERS = 3;
const MORE = 40; // faits ordinaires montrés d'abord en ouvrant une année
const WORDS = ['Aucun', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
const keyOf = ({ cle, rang }) => `${cle}~${rang}`;

/** Le récit de la bibliothèque affichée, pour une personne ; collection : la bibliothèque est la sienne. */
export const currentStory = ({ reader = ME, collection = true } = {}) => buildStory({
  items: getItemsReadBy(reader), departures: getDepartures(), totals: getSeriesTotals(), trophies: reader === ME ? getTrophies() : null,
  guardian: reader === ME && growsHere() ? getGuardian() : null, // il ne vit que dans votre bibliothèque principale
  phrases: getPhrases(undefined, reader), reader, collection, today: localDay(),
});

/** Dessine le Récit dans root ; retourne la fonction de nettoyage. */
export function renderLife(root, { reader = ME, collection = true } = {}) {
  let story = null;
  let seen = null; // ce dont le dessin dépend
  let opened = null; // fait ouvert
  let telling = false; // « Raconter les débuts » ouvert
  const years = new Map(); // année ouverte → tout montré ?
  let stopPlaying = () => {};
  let playing = false; // le déroulé en cours : une arrivée du réseau attend sa fin
  let late = false;
  const nodes = new Map();
  const tree = el('div', { className: 'life-tree' });
  const tools = el('div', { className: 'life-tools' });
  root.replaceChildren(tools, tree);

  const quote = (text) => el('blockquote', {}, `«\u00a0${text}\u00a0»`);
  const pieces = (fact) => [...fact.mots.map(quote), ...fact.phrases.map(({ texte }) => quote(texte))];
  const itemOf = (fact) => (fact.item && !fact.item.depart ? fact.item : null);

  function open(fact) {
    opened = fact && opened !== keyOf(fact) ? keyOf(fact) : null;
    render();
    if (opened) root.querySelector('.life-panel textarea')?.focus({ preventScroll: true });
    else if (fact) root.querySelector(`[data-fact="${CSS.escape(keyOf(fact))}"]`)?.focus({ preventScroll: true });
  }

  /** Votre phrase, et la fiche. Aucune invite ailleurs qu'ici. */
  function panel(fact) {
    const known = fact.phrases.at(-1) ?? null;
    const id = 'life-phrase';
    const field = el('textarea', { id, rows: 2, maxLength: PHRASE_MAX, value: known?.texte ?? '' });
    const keep = (text) => {
      const phrase = phraseOn(fact, text, { bibliotheque: getLibrary().id, lecteur: reader, now: new Date().toISOString(), known });
      if (!phrase && !known) return;
      if (phrase?.texte === known?.texte) return;
      const saved = savePhrase(known?.id ?? null, phrase);
      if (!phrase) offerUndo('Phrase effacée.', () => savePhrase(saved, known));
    };
    const review = itemOf(fact)?.avis?.texte;
    return el('form', { className: 'life-panel', onsubmit: (event) => { event.preventDefault(); const text = field.value; const key = keyOf(fact); opened = null; keep(text); render(); root.querySelector(`[data-fact="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }); } },
      el('label', { htmlFor: id }, 'Votre phrase'), field,
      el('div', { className: 'actions' },
        el('button', { type: 'submit', className: 'primary' }, 'Enregistrer'),
        el('button', { type: 'button', onclick: () => open(fact) }, 'Fermer'),
        review && fact.genre === 'lecture' && !known ? el('button', { type: 'button', className: 'link', onclick: () => { field.value = review.slice(0, PHRASE_MAX); field.focus(); } }, 'Reprendre mon avis') : '',
        itemOf(fact) ? el('a', { href: '#/', onclick: () => queueRecordOpen(fact.item.id) }, 'Voir la fiche') : ''));
  }

  function factNode(fact, { level = 'h3', small = false } = {}) {
    const key = keyOf(fact);
    const isOpen = opened === key;
    const big = fact.grand && !small;
    const covers = big ? fact.volumes.slice(0, 4 * COVERS).map((item) => coverImage(item, { loading: 'lazy' })).filter(Boolean).slice(0, COVERS) : [];
    return el('li', { className: `life-fact${big ? ' is-big' : ''}${fact.ouvert ? ' is-open' : ''}`, 'data-salle': fact.salle ?? '' },
      el(level, { className: 'life-title' }, el('button', { type: 'button', 'data-fact': key, 'aria-expanded': String(isOpen), onclick: () => open(fact) }, fact.titre)),
      fact.note ? el('p', { className: 'note' }, fact.note) : '',
      ...pieces(fact),
      covers.length ? el('div', { className: 'life-covers' }, ...covers) : '',
      isOpen ? panel(fact) : '');
  }

  function yearNode({ annee, racontes, autres, volumes, arrives }) {
    const shown = years.has(annee);
    const facts = racontes.map((fact) => { const node = factNode(fact); nodes.set(fact, node); return node; });
    const count = volumes != null ? countOf(volumes, 'volume') : arrives ? `${arrives} ${agree(arrives, 'arrivé')}` : '';
    const limit = years.get(annee) ? Infinity : MORE;
    return el('li', { className: 'life-year', 'data-year': String(annee) },
      el('div', { className: 'life-when' },
        el('h2', {}, el('button', { type: 'button', 'data-annee': String(annee), 'aria-expanded': String(shown), 'aria-label': `${annee}, ${shown ? 'refermer' : 'tout voir'}`, onclick: () => {
          if (shown) years.delete(annee); else years.set(annee, false);
          render();
          root.querySelector(`[data-annee="${annee}"]`)?.focus({ preventScroll: true });
        } }, String(annee))),
        count ? el('p', {}, count) : ''),
      el('ol', { className: 'life-facts' }, ...facts),
      shown ? el('div', { className: 'life-more' },
        autres.length ? el('ol', {}, ...autres.slice(0, limit).map((fact) => factNode(fact, { small: true }))) : el('p', { className: 'note' }, 'Tout est déjà raconté.'),
        autres.length > limit ? el('button', { type: 'button', onclick: () => { years.set(annee, true); render(); } }, `Voir les ${autres.length - limit} autres`) : '',
        el('p', {}, el('a', { href: chronicleHref(annee, reader) }, `Lire ${annee}, mois par mois`))) : '');
  }

  /** Un volume, une année, une phrase facultative : il devient une racine. */
  function beginnings() {
    if (!canEditLibrary() || !collection || !getItemsReadBy(reader).some(({ possession }) => possession === 'possede')) return '';
    const toggle = el('button', { type: 'button', id: 'life-tell', 'aria-expanded': String(telling), onclick: () => { telling = !telling; render(); root.querySelector(telling ? '#life-volume' : '#life-tell')?.focus(); } }, telling ? 'Fermer' : 'Raconter les débuts');
    if (!telling) return el('p', { className: 'life-tell' }, toggle);
    let chosen = null;
    const status = el('p', { className: 'note', role: 'status' });
    const found = el('div', { className: 'life-found' });
    const search = el('input', { id: 'life-volume', type: 'search', autocomplete: 'off' });
    const when = el('input', { id: 'life-when', autocomplete: 'off', placeholder: '2008, ou mars 2008' });
    const words = el('textarea', { id: 'life-words', rows: 2, maxLength: PHRASE_MAX });
    const choose = (item) => {
      chosen = item;
      search.value = nameOf(item);
      found.replaceChildren();
      const arrival = arrivalOf(item);
      when.readOnly = Boolean(arrival && arrival.source !== 'dite');
      when.value = arrival ? (when.readOnly ? arrivalText(arrival.date) : arrival.date) : '';
      status.textContent = when.readOnly ? 'Sa date est déjà connue ; elle se corrige dans sa fiche.' : '';
      (when.readOnly ? words : when).focus();
    };
    search.addEventListener('input', () => {
      chosen = null;
      const query = search.value.trim();
      const matches = query.length < 2 ? [] : searchItems(getItemsReadBy(reader), { query }).filter(({ possession }) => possession === 'possede').slice(0, 6);
      found.replaceChildren(...matches.map((item) => el('button', { type: 'button', onclick: () => choose(item) }, nameOf(item))));
      status.textContent = query.length >= 2 && !matches.length ? 'Aucun volume possédé ne porte ce titre.' : '';
    });
    return el('div', { className: 'life-tell' }, toggle, el('form', {
      onsubmit: (event) => {
        event.preventDefault();
        try {
          if (!chosen) throw new Error('Choisissez d\'abord un volume dans la liste.');
          const arrivee = when.readOnly ? null : parseArrival(when.value, localDay());
          if (!when.readOnly && !arrivee) throw new Error('Indiquez au moins une année.');
          const before = chosen;
          if (arrivee) saveItem({ ...before, manuel: { ...before.manuel, arrivee } });
          const fact = { cle: `arrivee~${before.id}`, rang: 0, sur: 1, repere: null, titre: `${nameOf(before)} arrive`, date: null };
          const phrase = phraseOn(fact, words.value, { bibliotheque: getLibrary().id, lecteur: reader, now: new Date().toISOString() });
          const id = phrase && savePhrase(null, phrase);
          offerUndo(`${nameOf(before)} : ${arrivee ? arrivalText(arrivee) : 'phrase gardée'}.`, () => { if (arrivee) saveItem(before); if (id) savePhrase(id, null); });
          telling = false;
          render();
          root.querySelector('#life-tell')?.focus({ preventScroll: true });
        } catch (error) {
          status.textContent = error.message;
        }
      },
    },
    el('div', { className: 'field' }, el('label', { htmlFor: 'life-volume' }, 'Un volume'), search, found),
    el('div', { className: 'field' }, el('label', { htmlFor: 'life-when' }, 'Arrivé vers'), when),
    el('div', { className: 'field' }, el('label', { htmlFor: 'life-words' }, 'Votre phrase, si vous voulez'), words),
    status, el('button', { type: 'submit', className: 'primary' }, 'Enregistrer')));
  }

  function groundNode() {
    const rooms = Object.entries(SALLES).filter(([salle]) => story.sol[salle]);
    const total = rooms.reduce((sum, [salle]) => sum + story.sol[salle], 0);
    const small = geometry(tree.clientWidth || root.clientWidth || innerWidth).small;
    const row = small ? 26 : 44;
    const rows = total ? Math.min(8, Math.max(1, Math.ceil((total * 3) / ((tree.clientWidth || innerWidth) - (small ? 28 : 0))))) : 0;
    const soil = el('div', { className: 'life-soil', 'data-row': String(row) });
    soil.style.height = `${rows ? (small ? 70 : 120) + rows * (row + 6) : 24}px`;
    return el('div', { className: 'life-ground' }, soil,
      total ? el('div', { className: 'life-undated' },
        el('h2', {}, `${countOf(total, 'volume')}, ${agree(total, 'arrivé')} sans date`),
        rooms.length > 1 ? el('ul', {}, ...rooms.map(([salle, nom]) => el('li', { 'data-salle': salle }, el('b', {}, story.sol[salle].toLocaleString('fr')), ` ${nom}`))) : '') : '',
      story.racines.length ? el('section', { className: 'life-roots', 'aria-label': 'Les débuts' }, el('h2', {}, 'Les débuts'),
        el('ol', {}, ...story.racines.map((fact) => { const node = factNode(fact, { small: true }); node.classList.add('life-root'); return node; }))) : '',
      story.trophees.length ? el('p', { className: 'note' }, `${countOf(story.trophees.length, 'trophée obtenu', 'trophées obtenus')} sans date : `, el('a', { href: '#/trophees' }, 'les voir'), '.') : '',
      beginnings(),
      story.seuls.length ? el('section', { className: 'life-alone' }, el('h2', {}, 'Phrases sans leur fait'),
        el('p', { className: 'note' }, 'Le fait a changé ou disparu ; la phrase reste.'),
        el('ul', {}, ...story.seuls.map((phrase) => el('li', {}, el('p', { className: 'note' }, phrase.fait.titre ?? ''), quote(phrase.texte),
          el('button', { type: 'button', className: 'link', onclick: () => { savePhrase(phrase.id, null); offerUndo('Phrase effacée.', () => savePhrase(phrase.id, phrase)); } }, 'Effacer'))))) : '',
      departuresNode());
  }

  /** Les départs notés : effaçables, si l'un était une erreur et que « Annuler » a expiré. */
  function departuresNode() {
    const list = collection ? getDepartures() : [];
    return list.length ? el('details', { className: 'life-gone' }, el('summary', {}, countOf(list.length, 'volume parti', 'volumes partis')),
      el('ul', {}, ...list.toSorted((a, b) => b.le.localeCompare(a.le)).map((departure) => el('li', {}, nameOf(departure.fiche), ' ',
        el('button', { type: 'button', className: 'link', 'aria-label': `Oublier ${nameOf(departure.fiche)}`, onclick: () => { removeDepartures([departure.id]); offerUndo(`« ${nameOf(departure.fiche)} » oublié : son histoire et ses lectures quittent le Récit et les Chiffres.`, () => restoreDeparture(departure)); } }, 'Oublier'))))) : '';
  }

  function render() {
    stopPlaying();
    const key = [getItemsReadBy(reader), getTrophies(), getGuardian(), getSeriesTotals(), ...getLifeKey()];
    if (!story || key.some((value, index) => value !== seen?.[index])) story = currentStory({ reader, collection });
    seen = key;
    // Un nouveau dessin (réseau, geste) garde la place du clavier.
    const active = tree.contains(document.activeElement) ? document.activeElement : null;
    const place = active && (active.dataset.fact ? `[data-fact="${CSS.escape(active.dataset.fact)}"]` : active.dataset.annee ? `[data-annee="${active.dataset.annee}"]` : active.id ? `#${active.id}` : null);
    nodes.clear();
    const { ouverts, sansDate } = story;
    const n = ouverts.length;
    const g = geometry(root.clientWidth || innerWidth);
    tree.classList.toggle('is-small', g.small);
    for (const name of ['trunk', 'text']) tree.style.setProperty(`--${name}`, `${g[name]}px`);
    const top = story.annees[0]?.volumes;
    tree.replaceChildren(
      el('div', { className: 'life-head' },
        el('p', { className: 'life-title' }, `Aujourd'hui${n ? `, ${WORDS[n] ?? n} ${agree(n, 'fil ouvert', 'fils ouverts')}` : ''}`),
        top ? el('p', { className: 'note' }, `${countOf(top, 'volume')} dans la bibliothèque.`) : '',
        !top && !story.annees.length ? el('p', { className: 'note' }, collection ? 'Le récit commence avec le premier volume.' : 'Rien n\'est encore daté pour cette personne.') : '',
        sansDate.length ? el('ul', { className: 'life-facts' }, ...sansDate.map((fact) => factNode(fact, { small: true }))) : ''),
      el('ol', { className: 'life-years' }, ...story.annees.map(yearNode)),
      groundNode());
    const canPlay = isTellable(story) && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    tools.replaceChildren(canPlay ? el('button', { type: 'button', className: 'link', onclick: play }, 'Dérouler depuis le début') : '');
    if (place) root.querySelector(place)?.focus({ preventScroll: true });
    redraw();
  }

  let frame = 0;
  function redraw() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { if (tree.isConnected) drawTree(tree, story, nodes, getSettings().style); });
  }

  /** L'arbre pousse des racines à aujourd'hui, en dix secondes au plus ; un toucher montre tout. */
  function play() {
    stopPlaying();
    const height = tree.scrollHeight;
    const duration = Math.min(10000, 3000 + story.racontes.length * 250);
    const from = performance.now();
    const top = tree.getBoundingClientRect().top + window.scrollY;
    let running = 0;
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    const stop = () => {
      cancelAnimationFrame(running);
      tree.style.clipPath = '';
      for (const type of events) window.removeEventListener(type, stop, true);
      stopPlaying = () => {};
      playing = false;
      if (late) { late = false; requestAnimationFrame(() => { if (tree.isConnected) render(); }); }
    };
    const step = (now) => {
      const part = Math.min(1, Math.max(0, (now - from) / duration));
      const cut = height * (1 - part);
      tree.style.clipPath = `inset(${cut}px 0 0 0)`;
      window.scrollTo(0, Math.max(0, top + cut - window.innerHeight * 0.45));
      if (part < 1) running = requestAnimationFrame(step);
      else stop();
    };
    for (const type of events) window.addEventListener(type, stop, { capture: true, passive: true });
    stopPlaying = stop;
    playing = true;
    running = requestAnimationFrame(step);
  }

  render();
  document.fonts?.ready.then(redraw);
  let width = root.clientWidth;
  const sizes = new ResizeObserver(() => {
    if (root.clientWidth !== width) { // la composition change : tout est remis en place, sauf une saisie en cours
      width = root.clientWidth;
      if (!root.querySelector('form')) { render(); return; }
    }
    redraw();
  });
  sizes.observe(tree);
  let style = getSettings().style;
  const stop = subscribe(() => {
    const key = [getItemsReadBy(reader), getTrophies(), getGuardian(), getSeriesTotals(), ...getLifeKey()];
    if (getSettings().style !== style) { style = getSettings().style; redraw(); }
    // Une phrase en train de s'écrire n'est pas interrompue par une arrivée du réseau.
    if (key.some((value, index) => value !== seen[index]) && !root.querySelector('form')) {
      if (playing) late = true;
      else render();
    }
  });
  return () => {
    stopPlaying();
    cancelAnimationFrame(frame);
    sizes.disconnect();
    stop();
  };
}
