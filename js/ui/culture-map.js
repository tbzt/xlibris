// Carte culturelle du Bilan (S67). Chaque nom est un vrai bouton posé sur le dessin des liens : clavier, lecteur d'écran et
// doigt s'en servent comme du reste de l'application. La même carte existe en liste, plus bas.
//
// S125 : la carte commence par une phrase ; toucher un nom le met au centre, avec tous ceux qui partagent ses volumes ; toucher un
// trait, ou « en commun » dans la liste, dit quels volumes le font. S126 : une jauge sous le nom dit la part lue ; un nom s'ouvre dans l'Archipel.

import { NODE_TYPES, allNames, bridges, cultureGraph, focusGraph, layoutGraph, mostAwaited, readShare, strongestLink } from '../culture.js';
import { RAYON_LABELS } from '../catalog.js';
import { isOnShelf } from '../finds.js';
import { agree, countOf } from '../words.js';
import { el } from './dom.js';

const SVG = 'http://www.w3.org/2000/svg';
const TITLES_SHOWN = 8;
const NEAR_SHOWN = 8;
const TOUCH = 22; // px : largeur sensible d'un trait, bien plus fin à l'œil
const joined = (parts) => parts.join(', ').replace(/, ([^,]*)$/, ' et $1');
const titleOf = ({ meta }) => [meta.titre, meta.tome && `tome ${meta.tome}`].filter(Boolean).join(', ');

/** Forme d'un type : la couleur ne porte jamais seule l'information. */
const mark = (type, size = 14) => {
  const node = el('span', { className: `map-mark is-${type}`, 'aria-hidden': 'true' });
  node.style.setProperty('--size', `${size}px`);
  return node;
};

/** Part lue, sous le nom : dite en toutes lettres dans l'étiquette du bouton et dans le détail. */
const gauge = ({ lus, lisibles }) => {
  const bar = el('span', { className: 'culture-gauge', 'aria-hidden': 'true' }, el('span', {}));
  bar.firstChild.style.width = `${(100 * lus) / lisibles}%`;
  return bar;
};
const readingWords = ({ lus, enCours, aLire, sansStatut }) => [
  lus && `${lus.toLocaleString('fr')} ${agree(lus, 'lu')}`, enCours && `${enCours.toLocaleString('fr')} en cours`, aLire && `${aLire.toLocaleString('fr')} à lire`,
  sansStatut && `${sansStatut.toLocaleString('fr')} sans statut de lecture`].filter(Boolean);

/**
 * state : { mode: 'annee' | 'tout', centre: id, chemin: [id], lien: [id, id], enListe } gardé par le Bilan d'un dessin à l'autre.
 * sources : { annee: { label, volumes }, tout: { label, volumes } } ; hrefOf(volume) : adresse de sa fiche ou null ;
 * onOpen(volume), onSearch(nom), onMap(nom) : appelés avant de quitter l'écran, le dernier pour l'Archipel.
 */
export function cultureMap(state, sources, { onOpen, hrefOf, onSearch, onMap }) {
  const root = el('section', { 'aria-labelledby': 'stats-map', className: 'culture' });
  let observer = null;

  function render(focusId = null) {
    observer?.disconnect();
    if (!sources[state.mode].volumes.length) state.mode = 'tout';
    const { volumes } = sources[state.mode];
    const narrow = (root.clientWidth || innerWidth) < 640;
    const letters = innerWidth / parseFloat(getComputedStyle(document.documentElement).fontSize); // largeur en caractères : texte agrandi, moins de noms
    const limit = letters < 16 ? 7 : narrow ? 12 : 24;
    const focused = state.centre ? focusGraph(volumes, state.centre, limit) : null;
    if (!focused) Object.assign(state, { centre: null, chemin: [] });
    const graph = focused ?? cultureGraph(volumes, limit);
    const byId = new Map([...(focused?.proches ?? []), ...graph.nodes].map((node) => [node.id, node]));
    const modes = el('div', { className: 'choices segmented', role: 'group', 'aria-label': 'Carte de' }, ...Object.entries(sources).filter(([, { volumes: list }]) => list.length).map(([mode, { label }]) => el('button', {
      type: 'button', 'aria-pressed': String(mode === state.mode), 'data-map-mode': mode,
      onclick: () => {
        state.mode = mode;
        Object.assign(state, { centre: null, chemin: [], lien: null });
        render();
        root.querySelector(`[data-map-mode="${mode}"]`)?.focus();
      },
    }, label)));
    const head = [el('h2', { id: 'stats-map' }, 'Carte culturelle'), modes.children.length > 1 ? modes : ''];
    if (!focused && graph.nodes.length < 3) {
      root.replaceChildren(...head.filter(Boolean), el('p', { className: 'note' }, 'Pas encore assez de liens à dessiner. La carte relie les auteurs, séries, gammes, univers et éditeurs qui partagent des volumes : renseigner la série, la gamme ou l\'univers des fiches la fait grandir.'));
      return;
    }

    const shares = new Map(state.mode === 'tout' ? graph.nodes.map(({ id, volumes: own }) => [id, readShare(own)]) : []); // l'année : tout est lu, rien à distinguer
    const spoken = (id) => (shares.get(id) ? `, ${countOf(shares.get(id).lus, 'lu')} sur ${shares.get(id).lisibles.toLocaleString('fr')}` : '');
    const biggest = Math.max(...graph.nodes.map(({ nombre }) => nombre));
    const canvas = el('div', { className: 'culture-canvas' });
    const lines = document.createElementNS(SVG, 'svg');
    lines.setAttribute('aria-hidden', 'true');
    const buttons = new Map(graph.nodes.map((node) => [node.id, el('button', {
      type: 'button', className: 'culture-node', title: `${node.nom} — ${NODE_TYPES[node.type]}, ${countOf(node.nombre, 'volume')}${spoken(node.id)}`,
      'aria-label': `${node.nom}, ${NODE_TYPES[node.type].toLowerCase()}, ${countOf(node.nombre, 'volume')}${spoken(node.id)}`,
      onclick: () => goTo(node.id), ...(node.id === state.centre ? { 'aria-current': 'true' } : {}),
    }, mark(node.type, 10 + 14 * Math.sqrt(node.nombre / biggest)), el('span', { className: 'culture-name' }, node.nom), shares.get(node.id) ? gauge(shares.get(node.id)) : '')]));
    canvas.append(lines, ...buttons.values());
    const strokes = graph.links.map((link) => {
      const line = document.createElementNS(SVG, 'line');
      line.setAttribute('stroke-width', String(Math.min(4, 1 + Math.log2(link.nombre) * 0.6)));
      const touch = document.createElementNS(SVG, 'line');
      touch.setAttribute('class', 'culture-touch');
      touch.setAttribute('stroke-width', String(TOUCH));
      touch.addEventListener('click', () => explainLink(link));
      lines.append(line, touch);
      return { ...link, line, touch };
    });
    const detail = el('div', { className: 'culture-detail', role: 'status' });

    /** Un nom au centre ; toucher celui qui y est déjà ne change rien. */
    function goTo(id, { back = false } = {}) {
      if (id === state.centre) return showDetail(null);
      const chemin = back ? state.chemin.slice(0, -1) : [...state.chemin, state.centre].slice(-20);
      Object.assign(state, { centre: id, chemin: id ? chemin : [], lien: null });
      render(id);
      if (root.querySelector('.culture-canvas').getBoundingClientRect().bottom < 120) root.scrollIntoView({ block: 'start' }); // choisi en bas de liste : la carte était passée au-dessus
      if (!id) root.querySelector('.culture-node')?.focus({ preventScroll: true });
      return undefined;
    }
    /** Le trait choisi, ou null pour revenir au nom du centre. */
    function showDetail(link) {
      state.lien = link ? [link.a, link.b] : null;
      canvas.classList.toggle('has-choice', Boolean(link));
      for (const [key, button] of buttons) button.classList.toggle('is-near', Boolean(link) && (key === link.a || key === link.b));
      for (const { a: from, b: to, line } of strokes) line.classList.toggle('is-near', from === link?.a && to === link?.b);
      detail.replaceChildren(...(link ? aboutLink(link) : focused ? aboutName() : [el('p', { className: 'note' }, 'Touchez un nom pour le mettre au centre, ou un trait pour voir les volumes en commun.')]));
    }
    const focusLinks = new Map((focused ? focused.liens : []).map((link) => [link.a === state.centre ? link.b : link.a, link]));
    const explainLink = (link) => showDetail(state.lien?.[0] === link.a && state.lien?.[1] === link.b ? null : link);

    const jump = (id) => el('button', { type: 'button', className: 'link', onclick: () => goTo(id) }, byId.get(id).nom);
    const separated = (nodes) => nodes.flatMap((node, index) => (index ? [', ', node] : [node]));
    const titles = (list) => {
      const link = (volume) => (hrefOf(volume) ? el('a', { href: hrefOf(volume), onclick: () => onOpen(volume) }, titleOf(volume)) : el('span', {}, titleOf(volume)));
      const rest = list.length - TITLES_SHOWN;
      return el('p', { className: 'note' }, ...separated(list.slice(0, TITLES_SHOWN).map(link)), rest > 0 ? `… et ${countOf(rest, 'autre')}` : '', '.');
    };
    function aboutLink({ a, b, nombre, volumes: shared }) {
      return [
        el('h3', {}, mark(byId.get(a).type), ' ', a === state.centre ? byId.get(a).nom : jump(a), ' et ', mark(byId.get(b).type), ' ', b === state.centre ? byId.get(b).nom : jump(b)),
        el('p', {}, `${countOf(nombre, 'volume')} en commun :`), titles(shared),
        el('p', {}, el('button', { type: 'button', className: 'link', onclick: () => { showDetail(null); (buttons.get(state.centre) ?? buttons.get(a)).focus({ preventScroll: true }); } }, focused ? `Revenir à « ${byId.get(state.centre).nom} »` : 'Fermer')),
      ];
    }
    function aboutName() {
      const node = byId.get(state.centre);
      const row = ({ id, type, nom, communs }) => el('li', {}, mark(type), jump(id), el('button', {
        type: 'button', className: 'link culture-shared', 'aria-label': `${countOf(communs, 'volume')} en commun avec ${nom} : voir lesquels`,
        onclick: () => { showDetail(focusLinks.get(id)); detail.querySelector('button')?.focus({ preventScroll: true }); },
      }, `${communs.toLocaleString('fr')} en commun`));
      const near = focused.proches;
      const words = shares.get(node.id) ? readingWords(shares.get(node.id)) : [];
      return [
        el('h3', {}, mark(node.type), ` ${node.nom}`),
        el('p', {}, `${NODE_TYPES[node.type]}, ${countOf(node.nombre, 'volume')}${node.rayons.length > 1 ? `, entre ${joined(node.rayons.map((rayon) => RAYON_LABELS[rayon]))}` : ''}.`),
        words.length ? el('p', {}, `${joined(words)}.`) : '',
        titles(node.volumes),
        near.length ? el('ul', { className: 'culture-near' }, ...near.slice(0, NEAR_SHOWN).map(row)) : el('p', { className: 'note' }, 'Aucun autre nom sur ces volumes.'),
        near.length > NEAR_SHOWN ? el('details', {}, el('summary', {}, `Voir ${countOf(near.length - NEAR_SHOWN, 'autre nom', 'autres noms')}`), el('ul', { className: 'culture-near' }, ...near.slice(NEAR_SHOWN).map(row))) : '',
        el('p', {}, el('a', { href: '#/', onclick: () => onSearch(node.nom) }, `Chercher « ${node.nom} » dans la Collection`)),
        node.volumes.some((volume) => isOnShelf(volume) && hrefOf(volume)) ? el('p', {}, el('a', { href: '#/', onclick: () => onMap(node.nom) }, `Voir « ${node.nom} » dans l'Archipel`)) : '',
      ].filter(Boolean);
    }

    /** Ce que la carte dit d'abord : les noms qui passent d'un rayon à l'autre, même non dessinés ; sinon, les deux qui se croisent le plus. */
    function opening() {
      const name = ({ id, nom }) => el('button', { type: 'button', className: 'link', onclick: () => goTo(id) }, nom);
      const names = allNames(volumes);
      const waiting = state.mode === 'tout' ? mostAwaited(names) : null;
      const wait = waiting ? [' Rien de lu encore de «\u00a0', name(waiting), `\u00a0» : ${countOf(waiting.aLire, 'volume')} à lire.`] : [];
      const across = bridges(names);
      if (across.length) return el('p', { className: 'story-more' }, ...across.flatMap((node, index) => [index ? ' ' : '', '«\u00a0', name(node), `\u00a0» relie ${joined(node.rayons)}.`]), ...wait);
      const pair = strongestLink(volumes);
      const crossing = pair ? ['«\u00a0', name(pair.a), '\u00a0» et «\u00a0', name(pair.b), `\u00a0» se croisent le plus : ${countOf(pair.nombre, 'volume')} en commun.`] : [];
      return crossing.length || wait.length ? el('p', { className: 'story-more' }, ...crossing, ...wait) : '';
    }
    const before = state.chemin.at(-1);
    const beforeName = before ? allNames(volumes).nodes.find(({ id }) => id === before)?.nom : null;
    const path = focused ? el('div', { className: 'actions' },
      beforeName ? el('button', { type: 'button', onclick: () => goTo(before, { back: true }) }, `Revenir à « ${beforeName} »`) : '',
      el('button', { type: 'button', onclick: () => goTo(null) }, 'Vue d\'ensemble')) : '';

    const table = el('details', { open: state.enListe, ontoggle: (event) => { state.enListe = event.target.open; } }, el('summary', {}, 'La même carte en liste'),
      el('div', { className: 'table-scroll' }, el('table', { className: 'family-table' },
        el('caption', { className: 'visually-hidden' }, 'Noms de la carte, nombre de volumes et noms reliés'),
        el('thead', {}, el('tr', {}, ...['Nom', 'Volumes', 'Relié à'].map((label) => el('th', { scope: 'col' }, label)))),
        el('tbody', {}, ...graph.nodes.map((node) => el('tr', {},
          el('th', { scope: 'row' }, node.nom, el('span', { className: 'note' }, ` ${NODE_TYPES[node.type].toLowerCase()}`)), el('td', {}, `${node.nombre.toLocaleString('fr')}${shares.get(node.id) ? ` (${countOf(shares.get(node.id).lus, 'lu')})` : ''}`),
          el('td', {}, node.voisins.map((id) => byId.get(id).nom).join(', '))))))));

    root.replaceChildren(...head, focused ? path : opening(),
      canvas,
      el('ul', { className: 'culture-legend' }, ...Object.entries(NODE_TYPES).filter(([type]) => graph.nodes.some((node) => node.type === type)).map(([type, label]) => el('li', {}, mark(type), label)),
        [...shares.values()].some(Boolean) ? el('li', {}, gauge({ lus: 1, lisibles: 2 }), 'Part lue') : ''),
      detail,
      el('p', { className: 'note' }, `Un trait : des volumes en commun ; plus il est épais, plus il y en a.${focused ? (graph.masques ? ` ${countOf(graph.masques, 'nom relié n\'est pas dessiné', 'noms reliés ne sont pas dessinés')} : ils sont dans la liste ci-dessus.` : '') : graph.masques ? ` Les noms les plus présents seulement : ${countOf(graph.masques, 'autre n\'est pas dessiné', 'autres ne sont pas dessinés')}.` : ''}`),
      table);

    let drawnWidth = 0;
    const draw = () => {
      const width = canvas.clientWidth;
      if (!width || width === drawnWidth) return;
      if ((width < 640) !== narrow) return render(document.activeElement?.closest?.('.culture-node') ? state.centre : null); // téléphone tourné : autre nombre de noms
      drawnWidth = width;
      const boxes = new Map([...buttons].map(([id, button]) => [id, { width: button.offsetWidth, height: button.offsetHeight }]));
      const { places, height } = layoutGraph(graph, boxes, { width, height: narrow ? 440 : Math.min(600, width * 0.55) });
      canvas.style.minHeight = '0'; // la place gardée avant le dessin dépassait une carte basse : les traits glissaient sous les noms (S148)
      canvas.style.height = `${Math.ceil(height)}px`;
      lines.setAttribute('viewBox', `0 0 ${width} ${Math.ceil(height)}`);
      for (const [id, { x, y }] of places) {
        const button = buttons.get(id);
        button.style.left = `${Math.round(x - button.offsetWidth / 2)}px`;
        button.style.top = `${Math.round(y - button.offsetHeight / 2)}px`;
      }
      // Les traits vont de forme à forme : elles sont en haut de leur étiquette.
      const centre = (id) => {
        const button = buttons.get(id);
        const shape = button.firstChild;
        return { x: button.offsetLeft + shape.offsetLeft + shape.offsetWidth / 2, y: button.offsetTop + shape.offsetTop + shape.offsetHeight / 2 };
      };
      for (const { a, b, line, touch } of strokes) {
        const [from, to] = [centre(a), centre(b)];
        for (const [name, value] of [['x1', from.x], ['y1', from.y], ['x2', to.x], ['y2', to.y]]) for (const stroke of [line, touch]) stroke.setAttribute(name, String(value));
      }
    };
    observer = new ResizeObserver(draw);
    observer.observe(canvas);
    const kept = state.lien && [...graph.links, ...focusLinks.values()].find(({ a, b }) => a === state.lien[0] && b === state.lien[1]);
    showDetail(kept ?? null);
    if (focusId) buttons.get(focusId)?.focus({ preventScroll: true });
  }

  render();
  return root;
}
