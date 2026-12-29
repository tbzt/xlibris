// La loupe du Catalogue (S156, Classique) : la tranche du livre, au bord de la page. Un trait par volume, long comme sa notice ; sous la main,
// les lignes voisines grossissent. Lâcher y mène. En s'écartant du bord, on va plus lentement : une ligne après l'autre.
// Au clavier, c'est une réglette : flèches, Page, Début, Fin, ou les premières lettres d'un nom ; Entrée y mène, Échap referme.

import { spineTitle } from '../spine.js';
import { clamp, spring } from './gesture.js';
import { el } from './dom.js';

const FROM = 60; // volumes : en deçà, le catalogue se parcourt des yeux
const REACH = 7; // lignes lisibles de part et d'autre
const STEP = 15; // px par volume, en s'écartant du bord
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr').replaceAll('œ', 'oe').replaceAll('æ', 'ae');

/** Première entrée dont le nom ou le titre commence par ce qui est tapé ; -1 si aucune. entries : [{ nom, titre }]. */
export function findTyped(entries, typed) {
  const start = plain(typed);
  const by = (field) => entries.findIndex((entry) => plain(entry[field] ?? '').startsWith(start));
  const name = by('nom');
  return name >= 0 ? name : by('titre');
}

/** Corps d'une ligne à cette distance du milieu : 1 au milieu, puis une cloche. */
export const lensScale = (distance) => .5 + .5 * Math.exp(-((distance / 2.6) ** 2));

/**
 * view : la vue ; entries : [{ id, nom, titre, rayon }], dans l'ordre du catalogue. La tranche ne compte que les catégories dépliées.
 * goTo(id) : la main a lâché sur ce volume. Retourne l'élément, ou null pour un petit catalogue.
 */
export function foreEdge(view, entries, { goTo }) {
  if (entries.length < FROM) return null;
  const input = el('input', { type: 'range', min: 0, step: 1, value: 0, id: 'fore-edge' });
  const ticks = el('span', { className: 'edge-ticks' });
  const here = el('span', { className: 'edge-here' });
  const rail = el('div', { className: 'fore-edge' }, el('label', { className: 'visually-hidden', htmlFor: 'fore-edge' }, 'Parcourir le catalogue'), input, ticks, here);
  const heading = el('p', { className: 'lens-rayon' });
  // Les mêmes éléments du début à la fin, dont seul le texte change : en recréer ferait réexaminer toute la page (sélecteurs :has())
  const lines = Array.from({ length: REACH * 2 + 3 }, () => {
    const [name, comma, title] = [document.createTextNode(' '), document.createTextNode(''), document.createTextNode(' ')];
    const line = el('p', {}, el('span', { className: 'notice-head' }, name), comma, el('cite', {}, title));
    line.write = (entry) => { name.data = entry.nom; comma.data = entry.nom ? ', ' : ''; title.data = entry.titre; };
    return line;
  });
  const rayonName = heading.appendChild(document.createTextNode(''));
  const lens = el('div', { className: 'lens', 'aria-hidden': 'true', hidden: true }, heading, ...lines);
  const node = el('div', { className: 'loupe' }, rail, lens);
  let shown = entries;
  let typed = '';
  let typing = 0;
  let waiting = 0;
  let press = null; // { id: pointeur, y } : le doigt ou la souris tient la tranche

  const at = () => Math.round(clamp(glide.state.to, 0, shown.length - 1));
  function paint(x) {
    const middle = Math.round(x);
    const places = lines.map((_, index) => middle + index - REACH - 1);
    const fresh = [];
    let y = 0;
    const tops = new Map();
    const heights = places.map((n) => 30 * lensScale(n - x));
    // Cumul des hauteurs, ramené au point visé : la ligne lue reste sous la main
    places.forEach((n, index) => { tops.set(n, y); y += heights[index]; });
    const low = Math.floor(x);
    const centre = (n) => tops.get(n) + heights[places.indexOf(n)] / 2;
    const aimed = centre(low) + (centre(low + 1) - centre(low)) * (x - low);
    places.forEach((n, index) => {
      const entry = shown[n];
      const line = lines[index];
      line.style.visibility = entry ? '' : 'hidden';
      if (!entry) return;
      if (line.entry !== entry) {
        line.entry = entry;
        line.write(entry);
        fresh.push(line);
      }
      line.lastChild.style.fontWeight = n === middle ? '600' : '';
      line.style.opacity = String(clamp((REACH + .5 - Math.abs(n - x)) / 2));
    });
    // Tout est écrit avant d'être mesuré : une seule mise en page par image. Un titre long rapetisse plutôt que d'être coupé
    if (fresh.length) {
      const room = lens.clientWidth - 32;
      const widths = fresh.map((line) => line.offsetWidth);
      fresh.forEach((line, index) => { line.fit = room / widths[index]; });
    }
    // La ligne visée reste la plus grande : si elle rapetisse, ses voisines aussi
    const most = lines[places.indexOf(middle)].fit ?? 1;
    places.forEach((n, index) => { lines[index].style.transform = `translateY(${tops.get(n) - aimed}px) scale(${Math.min(lensScale(n - x), lines[index].fit ?? 1, most)})`; });
    const rayon = shown[clamp(middle, 0, shown.length - 1)]?.rayon ?? '';
    if (rayonName.data !== rayon) rayonName.data = rayon;
    const box = rail.getBoundingClientRect();
    const half = lens.offsetHeight / 2;
    const spot = box.top + ((x + .5) / shown.length) * box.height;
    lens.style.top = `${clamp(spot, box.top + half, Math.max(box.top + half, box.bottom - half))}px`;
    here.style.setProperty('--at', (x + .5) / shown.length);
  }
  const glide = spring(0, paint, { force: 420, damping: 40 });
  function say() {
    input.value = at();
    const entry = shown[at()];
    input.setAttribute('aria-valuetext', [entry?.nom, entry?.titre].filter(Boolean).join(', '));
  }
  function aim(target, { held = false } = {}) {
    const place = clamp(held ? target : Math.round(target), 0, shown.length - 1); // une ligne entière : celle qu'on lit est celle où l'on va
    if (lens.hidden) {
      lens.hidden = false;
      node.dataset.open = '';
      glide.set(place);
    } else if (held) glide.set(place);
    else glide.go(place);
    say();
  }
  function shut() {
    clearTimeout(waiting);
    glide.stop(); // fermée, elle ne calcule plus rien
    lens.hidden = true;
    delete node.dataset.open;
    press = null;
    follow();
  }
  const arrive = () => {
    const entry = shown[at()];
    shut();
    if (entry) goTo(entry.id);
  };
  const under = (event) => {
    const box = rail.getBoundingClientRect();
    return ((event.clientY - box.top) / box.height) * shown.length - .5;
  };

  rail.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse' || press || event.buttons) return;
    clearTimeout(waiting);
    waiting = setTimeout(() => aim(under(event)), 90); // en route vers l'ascenseur, on ne fait que passer
  });
  rail.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    event.preventDefault(); // la réglette ne prend pas le pointeur
    clearTimeout(waiting);
    rail.setPointerCapture(event.pointerId);
    press = { id: event.pointerId, y: event.clientY };
    aim(under(event));
  });
  rail.addEventListener('pointermove', (event) => {
    if (press ? press.id !== event.pointerId : event.pointerType !== 'mouse' || lens.hidden) return;
    const away = press ? rail.getBoundingClientRect().left - event.clientX : 0;
    if (away > 28) {
      aim(glide.state.to + (event.clientY - press.y) / STEP, { held: true });
    } else if (!press || press.y !== event.clientY) aim(under(event));
    if (press) press.y = event.clientY;
  });
  rail.addEventListener('pointerup', (event) => { if (press?.id === event.pointerId) arrive(); });
  rail.addEventListener('pointercancel', shut);
  rail.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse' && !press && document.activeElement !== input) shut(); });
  rail.addEventListener('contextmenu', (event) => event.preventDefault());

  input.addEventListener('focus', () => { if (!press) aim(reading()); });
  input.addEventListener('blur', shut);
  input.addEventListener('input', () => aim(Number(input.value))); // lecteur d'écran
  input.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const to = { ArrowDown: at() + 1, ArrowRight: at() + 1, ArrowUp: at() - 1, ArrowLeft: at() - 1, PageDown: at() + 10, PageUp: at() - 10, Home: 0, End: shown.length - 1 }[event.key];
    if (to !== undefined) aim(to);
    else if (event.key === 'Enter') arrive();
    else if (event.key === 'Escape' && !lens.hidden) shut();
    else if (event.key.length === 1 && (event.key !== ' ' || typed)) {
      clearTimeout(typing);
      typing = setTimeout(() => { typed = ''; }, 900);
      typed += event.key;
      const found = findTyped(shown, typed);
      if (found >= 0) aim(found);
    } else return;
    event.preventDefault();
    event.stopPropagation(); // ni raccourci de l'application, ni fermeture d'autre chose
  });

  /** Numéro du volume qu'on a sous les yeux, au milieu de l'écran. */
  function reading() {
    const middle = window.innerHeight / 2;
    let best = 0;
    for (const leaf of view.querySelectorAll('.catalogue:not(.is-folded) .leaf')) {
      const box = leaf.getBoundingClientRect();
      if (!box.height) continue;
      if (box.top > middle) break;
      const ids = leaf.querySelectorAll('.notice');
      const first = order.get(ids[0]?.dataset.id);
      if (first !== undefined) best = first + Math.floor(clamp((middle - box.top) / box.height, 0, .999) * ids.length);
    }
    return best;
  }
  let order = new Map();
  let frame = 0;
  function follow() {
    if (frame || !lens.hidden) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!node.isConnected) { window.removeEventListener('scroll', follow); return; }
      if (lens.hidden) here.style.setProperty('--at', (reading() + .5) / shown.length);
    });
  }
  /** Catégorie repliée ou dépliée : la tranche ne garde que ce qu'on peut atteindre. */
  function refresh() {
    const open = new Set([...view.querySelectorAll('.notice')].filter((one) => !one.closest('.is-folded')).map((one) => one.dataset.id));
    shown = entries.filter(({ id }) => open.has(id));
    order = new Map(shown.map(({ id }, index) => [id, index]));
    node.hidden = shown.length < 2;
    input.max = Math.max(0, shown.length - 1);
    // Un trait par volume, long comme son titre ; un blanc entre deux catégories
    const path = shown.map(({ titre, rayon }, n) => (n && shown[n - 1].rayon !== rayon ? '' : `M0 ${n}h${clamp(titre.length / 36, .22)}v.6H0z`)).join('');
    ticks.innerHTML = `<svg viewBox="0 0 1 ${Math.max(1, shown.length)}" preserveAspectRatio="none" aria-hidden="true"><path d="${path}"/></svg>`;
    follow();
  }
  window.addEventListener('scroll', follow, { passive: true });
  new MutationObserver((changes) => { if (changes.some(({ target }) => target.matches('.catalogue, .rayon'))) refresh(); }).observe(view, { subtree: true, attributes: true, attributeFilter: ['class'] });
  refresh();
  return node;
}

/** Ce que la loupe montre d'une notice. */
export const lensEntry = ({ item, nom }, rayon) => ({ id: item.id, nom: nom ?? '', titre: [spineTitle(item), item.meta.tome && `t.\u00a0${item.meta.tome}`].filter(Boolean).join(', '), rayon });
