// Carte culturelle du Bilan (S67). Chaque nom est un vrai bouton posé sur le dessin des liens : clavier, lecteur d'écran et
// doigt s'en servent comme du reste de l'application. La même carte existe en liste, plus bas.

import { NODE_TYPES, bridges, cultureGraph, layoutGraph } from '../culture.js';
import { RAYON_LABELS } from '../catalog.js';
import { countOf } from '../words.js';
import { el } from './dom.js';

const SVG = 'http://www.w3.org/2000/svg';
const TITLES_SHOWN = 8;
const joined = (parts) => parts.join(', ').replace(/, ([^,]*)$/, ' et $1');
const titleOf = ({ meta }) => [meta.titre, meta.tome && `tome ${meta.tome}`].filter(Boolean).join(', ');

/** Forme d'un type : la couleur ne porte jamais seule l'information. */
const mark = (type, size = 14) => {
  const node = el('span', { className: `map-mark is-${type}`, 'aria-hidden': 'true' });
  node.style.setProperty('--size', `${size}px`);
  return node;
};

/**
 * state : { mode: 'annee' | 'tout', choisi: id, enListe } gardé par le Bilan d'un dessin à l'autre.
 * sources : { annee: { label, volumes }, tout: { label, volumes } } ; hrefOf(volume) : adresse de sa fiche ou null ;
 * onOpen(volume), onSearch(nom) : appelés avant de quitter l'écran.
 */
export function cultureMap(state, sources, { onOpen, hrefOf, onSearch }) {
  const root = el('section', { 'aria-labelledby': 'stats-map', className: 'culture' });
  let observer = null;

  function render(focusId = null) {
    observer?.disconnect();
    if (!sources[state.mode].volumes.length) state.mode = 'tout';
    const { volumes } = sources[state.mode];
    const narrow = (root.clientWidth || innerWidth) < 640;
    const letters = innerWidth / parseFloat(getComputedStyle(document.documentElement).fontSize); // largeur en caractères : texte agrandi, moins de noms
    const graph = cultureGraph(volumes, letters < 16 ? 7 : narrow ? 12 : 24);
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    if (!byId.has(state.choisi)) state.choisi = null;
    const modes = el('div', { className: 'choices segmented', role: 'group', 'aria-label': 'Carte de' }, ...Object.entries(sources).filter(([, { volumes: list }]) => list.length).map(([mode, { label }]) => el('button', {
      type: 'button', 'aria-pressed': String(mode === state.mode), 'data-map-mode': mode,
      onclick: () => {
        state.mode = mode;
        state.choisi = null;
        render();
        root.querySelector(`[data-map-mode="${mode}"]`)?.focus();
      },
    }, label)));
    const head = [el('h2', { id: 'stats-map' }, 'Carte culturelle'), modes.children.length > 1 ? modes : ''];
    if (graph.nodes.length < 3) {
      root.replaceChildren(...head.filter(Boolean), el('p', { className: 'note' }, 'Pas encore assez de liens à dessiner. La carte relie les auteurs, séries, gammes, univers et éditeurs qui partagent des volumes : renseigner la série, la gamme ou l\'univers des fiches la fait grandir.'));
      return;
    }

    const across = bridges(graph);
    const biggest = Math.max(...graph.nodes.map(({ nombre }) => nombre));
    const canvas = el('div', { className: 'culture-canvas' });
    const lines = document.createElementNS(SVG, 'svg');
    lines.setAttribute('aria-hidden', 'true');
    const buttons = new Map(graph.nodes.map((node) => [node.id, el('button', {
      type: 'button', className: 'culture-node', title: `${node.nom} — ${NODE_TYPES[node.type]}, ${countOf(node.nombre, 'volume')}`,
      'aria-label': `${node.nom}, ${NODE_TYPES[node.type].toLowerCase()}, ${countOf(node.nombre, 'volume')}`,
      onclick: () => choose(state.choisi === node.id ? null : node.id),
    }, mark(node.type, 10 + 14 * Math.sqrt(node.nombre / biggest)), el('span', { className: 'culture-name' }, node.nom))]));
    canvas.append(lines, ...buttons.values());
    const strokes = graph.links.map((link) => {
      const line = document.createElementNS(SVG, 'line');
      line.setAttribute('stroke-width', String(Math.min(4, 1 + Math.log2(link.nombre) * 0.6)));
      lines.append(line);
      return { ...link, line };
    });
    const detail = el('div', { className: 'culture-detail', role: 'status' });

    function choose(id) {
      state.choisi = id;
      const near = id ? new Set([id, ...byId.get(id).voisins]) : null;
      canvas.classList.toggle('has-choice', Boolean(id));
      for (const [key, button] of buttons) {
        button.setAttribute('aria-pressed', String(key === id));
        button.classList.toggle('is-near', Boolean(near?.has(key)));
      }
      for (const { a, b, line } of strokes) line.classList.toggle('is-near', id === a || id === b);
      detail.replaceChildren(...(id ? about(byId.get(id)) : [el('p', { className: 'note' }, 'Touchez un nom pour voir ses volumes et ce qu\'il relie.')]));
    }

    const jump = (id) => el('button', { type: 'button', className: 'link', onclick: () => { choose(id); buttons.get(id).focus(); } }, byId.get(id).nom);
    const separated = (nodes) => nodes.flatMap((node, index) => (index ? [', ', node] : [node]));
    function about(node) {
      const shown = node.volumes.slice(0, TITLES_SHOWN);
      return [
        el('h3', {}, mark(node.type), ` ${node.nom}`),
        el('p', {}, `${NODE_TYPES[node.type]}, ${countOf(node.nombre, 'volume')}${node.rayons.length > 1 ? `, entre ${joined(node.rayons.map((rayon) => RAYON_LABELS[rayon]))}` : ''}.`),
        node.voisins.length ? el('p', {}, 'Relié à ', ...separated(node.voisins.map(jump)), '.') : '',
        el('p', { className: 'note' }, ...separated(shown.map((volume) => (hrefOf(volume) ? el('a', { href: hrefOf(volume), onclick: () => onOpen(volume) }, titleOf(volume)) : el('span', {}, titleOf(volume))))),
          node.nombre > shown.length ? `… et ${countOf(node.nombre - shown.length, 'autre')}` : '', '.'),
        el('p', {}, el('a', { href: '#/', onclick: () => onSearch(node.nom) }, `Chercher « ${node.nom} » dans la Collection`)),
      ].filter(Boolean);
    }

    const table = el('details', { open: state.enListe, ontoggle: (event) => { state.enListe = event.target.open; } }, el('summary', {}, 'La même carte en liste'),
      el('div', { className: 'table-scroll' }, el('table', { className: 'family-table' },
        el('caption', { className: 'visually-hidden' }, 'Noms de la carte, nombre de volumes et noms reliés'),
        el('thead', {}, el('tr', {}, ...['Nom', 'Volumes', 'Relié à'].map((label) => el('th', { scope: 'col' }, label)))),
        el('tbody', {}, ...graph.nodes.map((node) => el('tr', {},
          el('th', { scope: 'row' }, node.nom, el('span', { className: 'note' }, ` ${NODE_TYPES[node.type].toLowerCase()}`)), el('td', {}, String(node.nombre)),
          el('td', {}, node.voisins.map((id) => byId.get(id).nom).join(', '))))))));

    root.replaceChildren(...head, across.length ? el('p', { className: 'story-more' }, ...across.flatMap(({ nom, rayons }, index) => [index ? ' ' : '', `« ${nom} » relie ${joined(rayons)}.`])) : '',
      canvas,
      el('ul', { className: 'culture-legend' }, ...Object.entries(NODE_TYPES).filter(([type]) => graph.nodes.some((node) => node.type === type)).map(([type, label]) => el('li', {}, mark(type), label))),
      detail,
      el('p', { className: 'note' }, `Un trait : des volumes en commun ; plus il est épais, plus il y en a.${graph.masques ? ` Les noms les plus présents seulement : ${countOf(graph.masques, 'autre n\'est pas dessiné', 'autres ne sont pas dessinés')}.` : ''}`),
      table);

    let drawnWidth = 0;
    const draw = () => {
      const width = canvas.clientWidth;
      if (!width || width === drawnWidth) return;
      if ((width < 640) !== narrow) return render(document.activeElement?.closest?.('.culture-node') ? state.choisi : null); // téléphone tourné : autre nombre de noms
      drawnWidth = width;
      const boxes = new Map([...buttons].map(([id, button]) => [id, { width: button.offsetWidth, height: button.offsetHeight }]));
      const { places, height } = layoutGraph(graph, boxes, { width, height: narrow ? 440 : Math.min(600, width * 0.55) });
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
      for (const { a, b, line } of strokes) {
        const [from, to] = [centre(a), centre(b)];
        for (const [name, value] of [['x1', from.x], ['y1', from.y], ['x2', to.x], ['y2', to.y]]) line.setAttribute(name, String(value));
      }
    };
    observer = new ResizeObserver(draw);
    observer.observe(canvas);
    choose(state.choisi);
    if (focusId) buttons.get(focusId)?.focus({ preventScroll: true });
  }

  render();
  return root;
}
