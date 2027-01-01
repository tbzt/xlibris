// Carte culturelle du Colophon (S67, S125, S126), refaite en S150. On s'y promène (culture-stage.js) ; toucher un nom le met au centre,
// toucher un trait dit quels volumes le font, et l'on peut demander un chemin d'un nom à un autre. La couleur dit le rayon, la forme dit
// le type ; une série se montre par une couverture. Tout ce que dit le dessin est aussi dans le panneau et dans la liste.

import { titleWithTome } from '../issues.js';
import {
  NODE_TYPES, allNames, bridges, cultureGraph, farthestFrom, focusGraph, layoutGraph, mostAwaited, pathBetween, readShare, searchNames, strongestLink,
} from '../culture.js';
import { RAYON_LABELS } from '../catalog.js';
import { isOnShelf } from '../finds.js';
import { layoutAround, layoutPath } from '../map-layout.js';
import { nameHref } from '../names.js';
import { SALLES, hasCover, salleOf } from '../style.js';
import { agree, countOf } from '../words.js';
import { createLayer } from './back-stack.js';
import { coverImage, plate } from './cover.js';
import { createStage } from './culture-stage.js';
import { el } from './dom.js';

const COVERS_SHOWN = 6; // volumes montrés dans le panneau avant « Voir les autres »
const NEAR_SHOWN = 8;
const INDEX_KINDS = { auteur: 'personne', editeur: 'editeur', univers: 'univers' };
const PLURALS = { auteur: 'Auteurices', ensemble: 'Séries et gammes', univers: 'Univers', editeur: 'Éditeurs' };
const joined = (parts) => parts.join(', ').replace(/, ([^,]*)$/, ' et $1');
const titleOf = ({ type, meta }) => titleWithTome(meta, type);

/** Rayons de ces volumes, du plus présent au moins présent : [[salle, nombre]]. */
function roomsOf(volumes) {
  const rooms = new Map();
  for (const { type } of volumes) rooms.set(salleOf(type), (rooms.get(salleOf(type)) ?? 0) + 1);
  return [...rooms].sort((a, b) => b[1] - a[1]);
}
/** Couleur d'un nom : celle de son rayon, ou des parts quand il en traverse plusieurs. */
function roomsPaint(volumes) {
  let from = 0;
  const parts = roomsOf(volumes).map(([salle, count]) => {
    const start = from;
    from += (100 * count) / volumes.length;
    return `var(--vie-${salle}) ${start.toFixed(1)}% ${from.toFixed(1)}%`;
  });
  return parts.length > 1 ? `conic-gradient(${parts.join(', ')})` : parts[0]?.replace(/\).*/, ')') ?? '';
}
/** Forme d'un type : la couleur ne porte jamais seule l'information. */
const mark = (type, size = 14, volumes = null) => {
  const node = el('span', { className: `map-mark is-${type}`, 'aria-hidden': 'true' });
  node.style.setProperty('--size', `${size}px`);
  if (volumes) node.style.background = roomsPaint(volumes);
  return node;
};

/** Volume qui représente une série : le premier tome qui a une couverture. */
const faceOf = (volumes) => volumes.filter(hasCover).sort((a, b) => (parseInt(a.meta.tome, 10) || 999) - (parseInt(b.meta.tome, 10) || 999))[0] ?? null;

/** Part lue, sous le nom : dite en toutes lettres dans l'étiquette du bouton et dans le détail. */
const gauge = ({ lus, lisibles }) => {
  const bar = el('span', { className: 'culture-gauge', 'aria-hidden': 'true' }, el('span', {}));
  bar.firstChild.style.width = `${(100 * lus) / lisibles}%`;
  return bar;
};
const readingWords = ({ lus, enCours, aLire, sansStatut }) => [
  lus && `${lus.toLocaleString('fr')} ${agree(lus, 'lu')}`, enCours && `${enCours.toLocaleString('fr')} en cours`, aLire && `${aLire.toLocaleString('fr')} à lire`,
  sansStatut && `${sansStatut.toLocaleString('fr')} sans statut de lecture`].filter(Boolean);

let fields = 0;
/** Champ qui propose les noms de la carte ; onPick(id) à un choix. find(texte) : [{ id, type, nom, nombre, volumes }]. */
function nameField(label, find, onPick) {
  fields += 1;
  const id = `culture-field-${fields}`;
  const input = el('input', { id, type: 'search', autocomplete: 'off', placeholder: 'Auteurice, série, univers, éditeur' });
  const list = el('ul', { className: 'culture-found', hidden: true });
  const say = el('p', { className: 'visually-hidden', role: 'status' });
  const close = () => { list.hidden = true; };
  const pick = (chosen) => {
    input.value = '';
    close();
    onPick(chosen);
  };
  input.addEventListener('input', () => {
    const found = find(input.value);
    const asked = Boolean(input.value.trim());
    list.replaceChildren(...found.map((node) => el('li', {}, el('button', { type: 'button', onclick: () => pick(node.id) },
      mark(node.type, 12, node.volumes), el('span', {}, node.nom), el('small', {}, `${NODE_TYPES[node.type].toLowerCase()}, ${node.nombre.toLocaleString('fr')}`)))));
    if (asked && !found.length) list.append(el('li', { className: 'note' }, 'Aucun nom de la carte ne contient ce texte.'));
    list.hidden = !asked;
    say.textContent = asked ? (found.length ? countOf(found.length, 'nom proposé', 'noms proposés') : 'Aucun nom proposé') : '';
  });
  const box = el('div', { className: 'culture-search' }, el('label', { htmlFor: id }, label), input, list, say);
  box.addEventListener('keydown', (event) => {
    const buttons = [...list.querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement);
    if (event.key === 'Enter' && event.target === input && buttons.length) buttons[0].click();
    else if (event.key === 'ArrowDown' && !list.hidden && buttons.length) buttons[Math.min(buttons.length - 1, at + 1)].focus();
    else if (event.key === 'ArrowUp' && at >= 0) (buttons[at - 1] ?? input).focus();
    else if (event.key === 'Escape' && !list.hidden) {
      close();
      input.focus();
      event.stopPropagation();
    } else return;
    event.preventDefault();
  });
  box.addEventListener('focusout', (event) => { if (!box.contains(event.relatedTarget)) close(); });
  input.addEventListener('focus', () => { if (input.value.trim() && list.children.length) list.hidden = false; });
  return box;
}

/**
 * state : { mode: 'annee' | 'tout', centre: id, chemin: [id], lien: [id, id], vers: id, enListe, sans: [types écartés], salle, grand } gardé
 * par le Colophon d'un dessin à l'autre.
 * sources : { annee: { label, volumes }, tout: { label, volumes } } ; hrefOf(volume) : adresse de sa fiche ou null ;
 * onOpen(volume), onSearch(nom), onMap(nom) : appelés avant de quitter l'écran, le dernier pour l'Archipel.
 */
export function cultureMap(state, sources, { onOpen, hrefOf, onSearch, onMap }) {
  state.sans ??= [];
  if (!sources[state.mode].volumes.length) state.mode = 'tout';
  const volumes = () => sources[state.mode].volumes;
  const root = el('section', { 'aria-labelledby': 'stats-map', className: 'culture' });
  const parts = Object.fromEntries(['modes', 'story', 'path', 'legend', 'note', 'table'].map((name) => [name, el('div', { className: `culture-${name}` })]));
  const detail = el('div', { className: 'culture-detail', tabIndex: -1 });
  const spoken = el('p', { className: 'visually-hidden', role: 'status' });
  let graph = null; // ce qui est dessiné
  let focused = null;
  let route = null;
  let byId = new Map();

  const stage = createStage({
    onPick: (id) => goTo(id),
    onLink: (link) => explain(link),
    onSettle: ({ hidden, closest, farthest }) => {
      closer.disabled = closest;
      farther.disabled = farthest;
      quiet.textContent = hidden ? `${countOf(hidden, 'nom')} à lire de plus près` : '';
    },
  });
  const tool = (label, sign, onclick) => el('button', { type: 'button', 'aria-label': label, title: label, onclick }, el('span', { 'aria-hidden': 'true' }, sign));
  const farther = tool('Éloigner', '−', () => stage.zoom(-1));
  const closer = tool('Rapprocher', '+', () => stage.zoom(1));
  const quiet = el('span', { className: 'culture-quiet' });
  const large = el('button', { type: 'button', className: 'culture-large', onclick: () => setLarge(!state.grand) }, 'Plein écran');
  const tools = el('div', { className: 'culture-tools' }, quiet, el('span', { className: 'culture-zoom', role: 'group', 'aria-label': 'Zoom' }, farther, closer, el('button', { type: 'button', onclick: () => stage.fit() }, 'Tout voir')), large);
  const search = nameField('Aller à un nom', (text) => searchNames(volumes(), text, 8, state.sans), (id) => goTo(id));
  const scene = el('div', { className: 'culture-scene' }, el('div', { className: 'culture-board' }, stage.node, tools, parts.legend), el('div', { className: 'culture-side' }, parts.path, detail));
  const empty = el('p', { className: 'note', hidden: true }, 'Pas encore assez de liens à dessiner. La carte relie les auteurices, séries, gammes, univers et éditeurs qui partagent des volumes : renseigner la série, la gamme ou l\'univers des fiches la fait grandir.');
  root.append(el('h2', { id: 'stats-map' }, 'Carte culturelle'), parts.story, el('div', { className: 'culture-bar' }, parts.modes, search), empty, scene, parts.note, parts.table, spoken);

  // ——— Plein écran : la section passe au-dessus de tout, sans changer de place dans la page ———
  state.layer ??= createLayer(() => state.leaveLarge?.());
  const outside = (event) => {
    if (!root.isConnected) return document.removeEventListener('focusin', outside);
    if (!root.contains(event.target)) large.focus(); // la page dessous est cachée : le clavier n'y descend pas
    return undefined;
  };
  function setLarge(on, { sync = true } = {}) {
    state.grand = on;
    if (on) root.popover = 'manual';
    root.classList.toggle('is-full', on);
    if (on && !root.matches(':popover-open')) root.showPopover();
    if (!on) root.removeAttribute('popover');
    document[on ? 'addEventListener' : 'removeEventListener']('focusin', outside);
    large.textContent = on ? 'Réduire' : 'Plein écran';
    if (sync) state.layer.sync(on);
    render({ still: true });
    if (!on) large.scrollIntoView({ block: 'nearest' });
    large.focus({ preventScroll: true });
  }
  state.leaveLarge = () => setLarge(false, { sync: false });
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !state.grand) return;
    event.preventDefault();
    event.stopPropagation();
    setLarge(false);
  });

  /** Noms dessinés : selon la place, et moins quand le texte est agrandi. */
  function capacity() {
    const width = root.clientWidth || innerWidth;
    const letters = innerWidth / parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (letters < 16) return { limit: 9, covers: 3, narrow: true };
    if (width < 640) return { limit: state.grand ? 28 : 22, covers: 5, narrow: true };
    return { limit: state.grand ? 60 : 44, covers: state.grand ? 14 : 11, narrow: false };
  }

  /** Plein écran sur téléphone : sans choix, le panneau laisse sa place à la carte. */
  const openAir = (yes) => root.classList.toggle('is-open-air', yes);

  // ——— Choisir ———
  function goTo(id, { back = false } = {}) {
    if (id === state.centre && !state.vers) return state.lien ? explain(null) : null;
    const from = state.centre;
    const chemin = back ? state.chemin.slice(0, -1) : from && from !== id ? [...state.chemin, from].slice(-20) : state.chemin;
    Object.assign(state, { centre: id, chemin: id ? chemin : [], lien: null, vers: null });
    render({ from: id ?? from });
    if (id) stage.focus(id);
    if (stage.node.getBoundingClientRect().bottom < 120 || stage.node.getBoundingClientRect().top > innerHeight - 120) stage.node.scrollIntoView({ block: 'center' }); // choisi en bas de liste
    return undefined;
  }
  function lead(id) {
    Object.assign(state, { vers: id, lien: null });
    render({ from: state.centre });
    detail.focus({ preventScroll: true });
  }
  /** Le trait choisi, ou null pour revenir au nom du centre ; le même trait touché deux fois se referme. */
  function explain(link) {
    const same = link && state.lien?.[0] === link.a && state.lien?.[1] === link.b;
    state.lien = link && !same ? [link.a, link.b] : null;
    tell();
  }
  const linkOf = (pair) => pair && [...graph.links, ...(focused?.liens ?? [])].find(({ a, b }) => a === pair[0] && b === pair[1]);

  // ——— Le dessin ———
  function render({ from = null, still = false } = {}) {
    const { limit, covers, narrow } = capacity();
    if (state.centre) focused = focusGraph(volumes(), state.centre, Math.min(limit, narrow ? 16 : 28), state.sans, true);
    if (!state.centre || !focused) {
      focused = null;
      Object.assign(state, { centre: null, chemin: [], vers: null });
    }
    route = focused && state.vers ? pathBetween(volumes(), state.centre, state.vers, state.sans) : null;
    graph = route ?? focused ?? cultureGraph(volumes(), limit, state.sans);
    byId = new Map([...(focused?.proches ?? []), ...graph.nodes].map((node) => [node.id, node]));
    if (state.vers && !route) byId.set(state.vers, allNames(volumes()).nodes.find(({ id }) => id === state.vers));
    const thin = !focused && graph.nodes.length < 3;
    empty.hidden = !thin;
    for (const part of [parts.note, parts.table, search, stage.node, tools, detail]) part.hidden = thin;
    controls();
    if (thin) {
      parts.legend.replaceChildren();
      if (state.sans.length) legend(); // un type éteint peut avoir vidé la carte : on doit pouvoir le rallumer
      return parts.story.replaceChildren();
    }

    const shares = new Map(state.mode === 'tout' ? graph.nodes.map(({ id, volumes: own }) => [id, readShare(own)]) : []); // l'année : tout est lu, rien à distinguer
    const biggest = Math.max(...graph.nodes.map(({ nombre }) => nombre));
    let faces = 0;
    const entries = [...graph.nodes].sort((a, b) => Number(b.id === state.centre) - Number(a.id === state.centre)).map((node) => {
      const [central, share] = [!route && node.id === state.centre, shares.get(node.id)];
      const weight = Math.sqrt(node.nombre / biggest);
      const face = (node.type === 'ensemble' && !node.par && (central || faces < covers)) || (central && node.type === 'univers') ? faceOf(node.volumes) : null;
      let shape;
      let half;
      if (face) {
        faces += 1;
        const height = central ? (narrow ? 84 : 112) : (narrow ? 38 : 46) + (narrow ? 16 : 26) * weight;
        shape = el('span', { className: 'culture-face', 'aria-hidden': 'true' }, coverImage(face, { draggable: false }) ?? plate('', 'var(--leather-4)', face.meta.titre));
        shape.style.setProperty('--size', `${Math.round(height)}px`);
        shape.style.setProperty('--salle', roomsPaint(node.volumes).startsWith('conic') ? 'var(--carte-ink)' : roomsPaint(node.volumes));
        half = { x: height * 0.37, y: height / 2 };
      } else {
        const size = central ? 44 : (node.type === 'editeur' ? 10 : 13) + (narrow ? 12 : 18) * weight;
        shape = mark(node.type, Math.round(size), node.volumes);
        half = { x: size / 2, y: size / 2 };
      }
      const caption = el('span', { className: 'culture-name' }, node.nom, share && (central || (share.lus && !narrow)) ? gauge(share) : '');
      return {
        id: node.id, shape, caption, half, className: `is-${node.type}${face ? ' has-face' : ''}${weight > 0.6 ? ' is-major' : ''}${node.par ? ' is-distant' : ''}`,
        name: `${node.nom}, ${NODE_TYPES[node.type].toLowerCase()}, ${countOf(node.nombre, 'volume')}${share ? `, ${countOf(share.lus, 'lu')} sur ${share.lisibles.toLocaleString('fr')}` : ''}`,
      };
    });
    const links = graph.links.map((link) => Object.assign(link, { salle: roomsOf(link.volumes)[0]?.[0], minor: focused ? !route && link.a !== state.centre && link.b !== state.centre : [link.a, link.b].some((id) => byId.get(id).type === 'editeur') }));
    const airy = (boxes, room) => new Map([...boxes].map(([id, { width, height, label }]) => [id, id === state.centre
      ? { width: Math.max(width, label.width), height: height + 2 * label.height + 16 } : { width: Math.max(room, width), height: height + 18 }])); // la place d'une étiquette ; celle du centre s'écrit toujours
    const place = route ? (boxes, frame) => layoutPath(graph.nodes, frame)
      : focused ? (boxes, frame) => layoutAround(entries.map(({ id }) => byId.get(id)), airy(boxes, narrow ? 40 : 76), frame)
        : (boxes, frame) => layoutGraph(graph, airy(boxes, narrow ? 44 : 84), frame).places;
    openAir(!focused && !state.lien); // avant de placer : la hauteur de la carte en dépend
    stage.show(entries, links, place, { centre: route ? null : state.centre, from, still, forced: new Set(route ? graph.nodes.map(({ id }) => id) : focused ? [state.centre] : []) });
    legend();
    notes(shares);
    tell();
    return undefined;
  }

  function controls() {
    const choices = Object.entries(sources).filter(([, { volumes: list }]) => list.length);
    parts.modes.replaceChildren(choices.length > 1 ? el('div', { className: 'choices segmented', role: 'group', 'aria-label': 'Carte de' }, ...choices.map(([mode, { label }]) => el('button', {
      type: 'button', 'aria-pressed': String(mode === state.mode), 'data-map-mode': mode,
      onclick: () => {
        if (mode === state.mode) return;
        Object.assign(state, { mode, chemin: [], lien: null, vers: null, centre: null, salle: null });
        render();
        parts.modes.querySelector(`[data-map-mode="${mode}"]`)?.focus();
      },
    }, label))) : '');
    const before = state.chemin.at(-1);
    const beforeName = before && allNames(volumes()).nodes.find(({ id }) => id === before)?.nom;
    parts.path.replaceChildren(...(focused ? [
      state.vers ? el('button', { type: 'button', onclick: () => { Object.assign(state, { vers: null }); render({ from: state.centre }); stage.focus(state.centre); } }, `Revenir à « ${byId.get(state.centre).nom} »`)
        : beforeName ? el('button', { type: 'button', onclick: () => goTo(before, { back: true }) }, `Revenir à « ${beforeName} »`) : '',
      el('button', { type: 'button', onclick: () => goTo(null) }, 'Vue d\'ensemble')].filter(Boolean) : []));
    parts.story.replaceChildren(opening());
  }

  /** Légende qui sert de filtre : un type s'éteint (la carte se refait), un rayon se met en lumière. */
  function legend() {
    const types = Object.keys(NODE_TYPES).map((type) => el('button', {
      type: 'button', 'aria-pressed': String(!state.sans.includes(type)), 'data-type': type, disabled: !state.sans.includes(type) && state.sans.length === 2,
      onclick: () => {
        state.sans = state.sans.includes(type) ? state.sans.filter((other) => other !== type) : [...state.sans, type];
        render({ from: state.centre });
        parts.legend.querySelector(`[data-type="${type}"]`)?.focus({ preventScroll: true });
      },
    }, mark(type), PLURALS[type]));
    const here = new Set(graph.nodes.flatMap(({ volumes: own }) => own.map(({ type }) => salleOf(type))));
    if (!here.has(state.salle)) state.salle = null;
    const rooms = Object.keys(SALLES).filter((salle) => here.has(salle)).map((salle) => el('button', {
      type: 'button', 'aria-pressed': String(state.salle === salle), 'data-salle': salle,
      onclick: (event) => {
        state.salle = state.salle === salle ? null : salle;
        for (const button of event.currentTarget.parentNode.children) button.setAttribute('aria-pressed', String(button.dataset.salle === state.salle));
        state.lien = null;
        tell();
      },
    }, el('span', { className: 'culture-swatch', 'aria-hidden': 'true' }), SALLES[salle]));
    parts.legend.replaceChildren(
      el('div', { className: 'culture-types', role: 'group', 'aria-label': 'Noms montrés' }, ...types),
      rooms.length > 1 ? el('div', { className: 'culture-rooms', role: 'group', 'aria-label': 'Mettre un rayon en lumière' }, ...rooms) : '');
  }

  function notes(shares) {
    const missing = focused && !route ? (graph.masques ? ` ${countOf(graph.masques, 'nom relié n\'est pas dessiné', 'noms reliés ne sont pas dessinés')} : ils sont dans la liste des voisins.` : '')
      : graph.masques ? ` Les noms les plus présents seulement : ${countOf(graph.masques, 'autre se trouve', 'autres se trouvent')} par « Aller à un nom ».` : '';
    parts.note.replaceChildren(el('p', { className: 'note' }, `Un trait : des volumes en commun ; plus il est épais, plus il y en a.${[...shares.values()].some(Boolean) ? ' La barre sous un nom dit la part lue.' : ''}${missing}`));
    parts.table.replaceChildren(el('details', { open: Boolean(state.enListe), ontoggle: (event) => { state.enListe = event.target.open; } }, el('summary', {}, 'La même carte en liste'),
      el('div', { className: 'table-scroll' }, el('table', { className: 'family-table' },
        el('caption', { className: 'visually-hidden' }, 'Noms de la carte, nombre de volumes et noms reliés'),
        el('thead', {}, el('tr', {}, ...['Nom', 'Volumes', 'Relié à'].map((label) => el('th', { scope: 'col' }, label)))),
        el('tbody', {}, ...graph.nodes.map((node) => el('tr', {},
          el('th', { scope: 'row' }, node.nom, el('span', { className: 'note' }, ` ${NODE_TYPES[node.type].toLowerCase()}`)), el('td', {}, `${node.nombre.toLocaleString('fr')}${shares.get(node.id) ? ` (${countOf(shares.get(node.id).lus, 'lu')})` : ''}`),
          el('td', {}, graph.links.filter(({ a, b }) => a === node.id || b === node.id).map(({ a, b }) => byId.get(a === node.id ? b : a).nom).join(', ')))))))));
  }

  // ——— Le panneau ———
  /** Dit le choix courant, et met en lumière ce dont il parle. */
  function tell() {
    const link = linkOf(state.lien) ?? null;
    if (!link) state.lien = null;
    const inRoom = ({ volumes: own }) => own.some(({ type }) => salleOf(type) === state.salle);
    const room = state.salle ? { ids: new Set(graph.nodes.filter(inRoom).map(({ id }) => id)), links: new Set(graph.links.filter(inRoom)) } : null;
    openAir(!link && !focused);
    stage.lightUp(link ? { ids: new Set([link.a, link.b]), links: new Set([link]) } : room);
    const content = link ? aboutLink(link) : state.vers ? aboutRoute() : focused ? aboutName() : aboutAll();
    detail.replaceChildren(...content.filter(Boolean));
    detail.parentNode.scrollTop = 0;
    spoken.textContent = link ? `${byId.get(link.a).nom} et ${byId.get(link.b).nom} : ${countOf(link.nombre, 'volume')} en commun` : route ? `Chemin en ${countOf(route.links.length, 'pas', 'pas')}` : focused ? `${byId.get(state.centre).nom} au centre, ${countOf(focused.proches.length, 'nom relié', 'noms reliés')}` : '';
  }
  const jump = (id) => el('button', { type: 'button', className: 'link', onclick: () => goTo(id) }, byId.get(id).nom);
  const badge = (id, size) => mark(byId.get(id).type, size, byId.get(id).volumes);

  /** Les volumes, par leur couverture entière et leur titre. */
  function covers(list, limit = COVERS_SHOWN) {
    const figure = (volume) => {
      const image = coverImage(volume, { loading: 'lazy' }) ?? plate('', volume.dos?.couleur ?? 'var(--leather-4)', volume.meta.titre, volume.meta.tome);
      const inside = [el('span', { className: 'culture-cover' }, image), el('span', {}, titleOf(volume))];
      return el('li', {}, hrefOf(volume) ? el('a', { href: hrefOf(volume), onclick: () => onOpen(volume) }, ...inside) : el('span', {}, ...inside));
    };
    const row = (some) => el('ul', { className: 'culture-covers' }, ...some.map(figure));
    const [first, rest] = [list.slice(0, limit), list.slice(limit)];
    if (!rest.length) return [row(first)];
    const more = el('details', {}, el('summary', {}, `Voir ${countOf(rest.length, 'autre')}`));
    more.addEventListener('toggle', () => { if (more.open && more.children.length === 1) more.append(row(rest)); }); // les couvertures cachées ne se chargent pas
    return [row(first), more];
  }

  function aboutLink(link) {
    const { a, b, nombre, volumes: shared } = link;
    return [
      el('h3', {}, badge(a), ' ', a === state.centre ? byId.get(a).nom : jump(a), ' et ', badge(b), ' ', b === state.centre ? byId.get(b).nom : jump(b)),
      el('p', {}, `${countOf(nombre, 'volume')} en commun`), ...covers(shared, 9),
      el('div', { className: 'actions' }, el('button', { type: 'button', onclick: () => { explain(null); stage.focus(state.centre ?? a); } }, focused ? (state.vers ? 'Revenir au chemin' : `Revenir à « ${byId.get(state.centre).nom} »`) : 'Fermer')),
    ];
  }

  function aboutRoute() {
    const [from, to] = [byId.get(state.centre), byId.get(state.vers)];
    if (!route) return [el('h3', {}, `De ${from.nom} à ${to?.nom ?? '…'}`), el('p', {}, 'Aucun chemin : rien ne les relie, même de proche en proche.')];
    const steps = route.nodes.flatMap((node, index) => {
      const link = route.links[index];
      const [first, ...others] = link?.volumes ?? [];
      return [
        el('li', { className: 'culture-stop' }, badge(node.id, 16), jump(node.id), el('small', {}, NODE_TYPES[node.type].toLowerCase())),
        link ? el('li', { className: 'culture-step' }, el('button', { type: 'button', className: 'link', onclick: () => explain(link) }, titleOf(first), others.length ? ` et ${countOf(others.length, 'autre')}` : '')) : null,
      ];
    }).filter(Boolean);
    return [
      el('h3', {}, `De ${from.nom} à ${to.nom}`),
      el('p', {}, route.links.length === 1 ? 'Ils se touchent : un seul pas.' : `${route.links.length.toLocaleString('fr')} pas, chacun fait par un volume que ses deux noms partagent.`),
      el('ol', { className: 'culture-route' }, ...steps),
      nameField('Un autre chemin, vers', (text) => searchNames(volumes(), text, 6, state.sans).filter(({ id }) => id !== state.centre), lead),
    ];
  }

  function aboutName() {
    const node = byId.get(state.centre);
    const row = ({ id, nom, communs }) => el('li', {}, badge(id), jump(id), el('button', {
      type: 'button', className: 'link culture-shared', 'aria-label': `${countOf(communs, 'volume')} en commun avec ${nom} : voir lesquels`,
      onclick: () => {
        explain(focused.liens.find(({ a, b }) => a === id || b === id));
        detail.focus({ preventScroll: true });
      },
    }, `${communs.toLocaleString('fr')} en commun`));
    const near = focused.proches;
    const share = state.mode === 'tout' ? readShare(node.volumes) : null;
    const words = share ? readingWords(share) : [];
    const far = farthestFrom(volumes(), node.id, state.sans);
    const kind = INDEX_KINDS[node.type];
    return [
      el('h3', {}, badge(node.id, 18), ` ${node.nom}`),
      el('p', {}, `${NODE_TYPES[node.type]}, ${countOf(node.nombre, 'volume')}${node.rayons.length > 1 ? `, entre ${joined(node.rayons.map((rayon) => RAYON_LABELS[rayon]))}` : ''}.${words.length ? ` ${joined(words)}.` : ''}`),
      share ? gauge(share) : '',
      ...covers(node.volumes),
      el('h4', {}, 'Ses voisins'),
      near.length ? el('ul', { className: 'culture-near' }, ...near.slice(0, NEAR_SHOWN).map(row)) : el('p', { className: 'note' }, 'Aucun autre nom sur ces volumes.'),
      near.length > NEAR_SHOWN ? el('details', {}, el('summary', {}, `Voir ${countOf(near.length - NEAR_SHOWN, 'autre nom', 'autres noms')}`), el('ul', { className: 'culture-near' }, ...near.slice(NEAR_SHOWN).map(row))) : '',
      near.length ? el('h4', {}, 'Un chemin') : '',
      near.length ? nameField(`De ${node.nom} à`, (text) => searchNames(volumes(), text, 6, state.sans).filter(({ id }) => id !== node.id), lead) : '',
      far ? el('p', {}, 'Le nom le plus loin d\'ici : ', el('button', { type: 'button', className: 'link', onclick: () => lead(far.id) }, `${far.nom}, voir le chemin`)) : '',
      el('h4', {}, 'Ailleurs'),
      el('ul', { className: 'culture-ways' },
        kind ? el('li', {}, el('a', { href: nameHref(kind, node.nom) }, 'Sa page dans l\'Index')) : '',
        el('li', {}, el('a', { href: '#/', onclick: () => onSearch(node.nom) }, 'Ses volumes dans la Collection')),
        node.volumes.some((volume) => isOnShelf(volume) && hrefOf(volume)) ? el('li', {}, el('a', { href: '#/', onclick: () => onMap(node.nom) }, 'Ses îles dans l\'Archipel')) : ''),
    ];
  }

  function aboutAll() {
    const most = [...graph.nodes].filter(({ type }) => type !== 'editeur').sort((a, b) => b.voisins.length - a.voisins.length || b.nombre - a.nombre).slice(0, 7);
    return [
      el('h3', {}, 'Par où entrer'),
      el('p', { className: 'note' }, 'Touchez un nom pour le mettre au centre, un trait pour voir les volumes en commun. Les plus entourés :'),
      el('ul', { className: 'culture-near' }, ...most.map(({ id, nombre }) => el('li', {}, badge(id), jump(id), el('span', { className: 'culture-shared note' }, countOf(nombre, 'volume'))))),
    ];
  }

  /** Ce que la carte dit d'abord : les noms qui passent d'un rayon à l'autre, même non dessinés ; sinon, les deux qui se croisent le plus. */
  function opening() {
    const name = ({ id, nom }) => el('button', { type: 'button', className: 'link', onclick: () => goTo(id) }, nom);
    const names = allNames(volumes());
    const waiting = state.mode === 'tout' ? mostAwaited(names) : null;
    const wait = waiting ? [' Rien de lu encore de «\u00a0', name(waiting), `\u00a0» : ${countOf(waiting.aLire, 'volume')} à lire.`] : [];
    const across = bridges(names);
    if (across.length) return el('p', { className: 'story-more' }, ...across.flatMap((node, index) => [index ? ' ' : '', '«\u00a0', name(node), `\u00a0» relie ${joined(node.rayons)}.`]), ...wait);
    const pair = strongestLink(volumes());
    const crossing = pair ? ['«\u00a0', name(pair.a), '\u00a0» et «\u00a0', name(pair.b), `\u00a0» se croisent le plus : ${countOf(pair.nombre, 'volume')} en commun.`] : [];
    return crossing.length || wait.length ? el('p', { className: 'story-more' }, ...crossing, ...wait) : '';
  }

  render();
  // La place réelle n'est connue qu'une fois dans la page : le nombre de noms suit la largeur (téléphone tourné, fenêtre réduite).
  let was = JSON.stringify(capacity());
  let first = true;
  new ResizeObserver(() => {
    if (!root.isConnected || !root.clientWidth) return;
    if (first && state.grand) {
      first = false;
      setLarge(true, { sync: false }); // le Colophon s'est redessiné sous le plein écran
      return;
    }
    first = false;
    const now = JSON.stringify(capacity());
    if (now === was) return;
    was = now;
    render({ still: true });
  }).observe(root);
  return root;
}
