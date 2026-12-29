// Prendre (S154, Rayonnage) : le volume quitte le rayon par le dos, se tourne et devient la couverture de la fiche ; il y revient de même.
// Une seule valeur, 0 rangé, 1 en main (gesture.js) : on peut le reposer avant qu'il soit arrivé, ou le tirer du bout du doigt.
// Rien ici n'est nécessaire pour ouvrir une fiche : un clic, Entrée et Échap font la même chose.

import { spineTitle } from '../spine.js';
import { calm, clamp, lerp, spring } from './gesture.js';
import { el } from './dom.js';
import { gather, regroup } from './gather.js';
import { lineToPage } from './read.js';

const PULL = 190; // px : course du doigt, du rayon à la main
const KEEP = .32; // au-delà, le volume lâché vient ; en deçà, il rentre
const START = 14; // px vers soi avant de tirer
const DEPTH = 1500; // px : profondeur de champ à mi-chemin ; nulle aux deux bouts, où la boîte recouvre exactement le dos et la couverture
const TURN_AT = .32; // part du chemin faite de dos, avant de se tourner

const root = document.documentElement;
const centre = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

/** Ce qu'il faut garder d'un dos pour en repartir après que la page a changé. */
export function lift(marker) {
  if (marker.matches('.notice')) return { line: marker }; // S156 : une ligne du Catalogue ne se soulève pas, elle s'ouvre
  if (marker.matches('.tile')) return { tile: marker }; // S157 : au Cabinet, tout le mur se recompose
  const rect = marker.getBoundingClientRect();
  const node = marker.cloneNode(true);
  for (const name of ['data-id', 'aria-expanded', 'aria-controls', 'aria-label', 'id']) node.removeAttribute(name);
  node.classList.remove('is-aimed', 'is-near', 'is-pressed');
  node.tabIndex = -1;
  return { node, face: marker.classList.contains('spine-face'), at: centre(rect), width: marker.offsetWidth, height: marker.offsetHeight };
}

/**
 * Le plat du volume. Une photo ou une image arrive après la fiche : en attendant, la toile du dos et le titre, jamais un plat vide
 * (on ne voyait alors que le dos s'amincir). onReady : l'image est là, ses vraies proportions aussi.
 */
function frontOf(cover, from, onReady) {
  const front = el('div', { className: 'take-front' });
  const copy = () => {
    const node = cover.cloneNode(true);
    node.className = `${cover.className.replace('is-turning', '')} take-cover`;
    node.loading = 'eager';
    return node;
  };
  if (cover.tagName !== 'IMG' || (cover.complete && cover.naturalWidth)) {
    front.append(copy());
    return front;
  }
  const cloth = from.node.style.getPropertyValue('--leather') || 'var(--leather-4)';
  front.style.background = cloth;
  front.style.color = from.node.style.getPropertyValue('--spine-ink') || 'var(--spine-ink)';
  front.append(el('span', { className: 'take-title' }, titleBy(cover)));
  cover.style.backgroundColor = cloth; // posé avant son image, le volume garde sa toile
  cover.addEventListener('load', () => {
    cover.style.backgroundColor = '';
    if (!front.isConnected) return;
    const image = copy();
    front.append(image);
    image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 });
    onReady();
  }, { once: true });
  return front;
}
const titleBy = (cover) => cover.closest('.record')?.querySelector('h2')?.textContent ?? '';

/** Le volume dessiné entre le dos (from) et la couverture : { pose(p), shift(x), end() } ; shift l'écarte de côté (leaf.js). */
export function volume(from, cover) {
  let width; let height; let scale; let to; let at = 0;
  const tilt = parseFloat(getComputedStyle(cover).rotate) || 0;
  const back = from.face ? '' : el('div', { className: 'take-spine' }, from.node);
  const box = el('div', { className: 'take-box' }, el('div', { className: 'take-back' }), el('div', { className: 'take-edge' }), back);
  const fit = () => {
    width = cover.offsetWidth;
    height = cover.offsetHeight;
    scale = from.height / height;
    to = centre(cover.getBoundingClientRect());
    Object.assign(from.node.style, { width: `${from.width}px`, height: `${from.height}px`, scale: String(1 / scale) });
    Object.assign(box.style, { width: `${width}px`, height: `${height}px` });
    box.style.setProperty('--thick', `${from.face ? 14 : from.width / scale}px`);
    box.style.setProperty('--half', `${width / 2}px`);
  };
  const pose = (p) => {
    at = p;
    const out = clamp(p / .3); // d'abord il s'avance, ensuite il vient
    const go = clamp((p - .12) / .88, 0, 1.04);
    const near = clamp((go - TURN_AT) / (1 - TURN_AT));
    const turned = near * near * (3 - 2 * near); // de dos sur le premier tiers du chemin, puis il se tourne franchement
    const [x, y] = [lerp(from.at.x, to.x, go), lerp(from.at.y - 18 * out * (1 - go), to.y, go)];
    const depth = DEPTH / Math.max(.001, 4 * turned * (1 - turned));
    box.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${tilt * go}deg) scale(${lerp(scale, 1, go)}) perspective(${depth}px) rotateY(${from.face ? 0 : lerp(90, 0, turned)}deg)`;
  };
  fit();
  box.append(frontOf(cover, from, () => { if (cover.isConnected) { fit(); pose(at); } }));
  const layer = el('div', { className: 'take-layer', 'aria-hidden': 'true', inert: true }, box);
  document.body.append(layer);
  return { pose, shift: (x) => { layer.style.transform = `translateX(${x}px)`; }, end: () => layer.remove() };
}

/** La prise en main d'une fiche : ouvrir, tirer, reposer, passer au voisin. record : la fiche (« .record »). */
export function createTaking(record) {
  let held = null; // { id, box, closing, after }
  const passing = new Set(); // volumes d'un passage au voisin
  const paint = (p) => {
    record.style.opacity = String(clamp((p - .08) / .5));
    held?.box?.pose(p); // une ligne règle elle-même la venue de la page
  };
  const hand = spring(0, paint);

  function clean() {
    hand.stop();
    held?.box?.end();
    held = null;
    root.classList.remove('is-taking');
    record.classList.remove('is-taken');
    record.style.opacity = '';
    record.inert = false;
  }
  function clearPassing() {
    for (const one of [...passing]) one();
  }
  const arrived = () => {
    const cover = held?.line || held?.tile ? null : record.querySelector('.record-cover');
    const { boxShadow } = cover ? getComputedStyle(cover) : {};
    clean();
    if (cover && !calm()) cover.animate([{ boxShadow: '0 0 0 transparent' }, { boxShadow }], { duration: 160, easing: 'ease-out' });
  };
  /** La fiche vient d'être dessinée (id) ; from : lift(dos), ou null si le volume n'est pas là (prêté). */
  function begin(id, from, p) {
    record.style.transform = '';
    const cover = record.querySelector('.record-cover');
    held = { id, box: from?.line ? lineToPage(from.line, record) : from?.tile ? gather(from.tile, record) : from && cover ? volume(from, cover) : null, line: Boolean(from?.line), tile: Boolean(from?.tile), closing: false, after: null };
    root.classList.add('is-taking');
    record.classList.toggle('is-taken', Boolean(held.box) && !held.line);
    hand.set(p);
  }
  function keep() {
    held.closing = false;
    record.inert = false;
    hand.go(1, arrived);
  }
  function putBack(after) {
    held.closing = true;
    held.after = after;
    record.inert = true;
    hand.go(0, () => { clean(); after(); });
  }
  return {
    /** Volume en train de rentrer : le reprendre plutôt que de rouvrir sa fiche. */
    isClosing: (id) => Boolean(held?.closing) && held.id === id,
    isBusy: () => Boolean(held),
    /** Va tout de suite au bout de ce qui est commencé (autre volume, autre écran). */
    finish() {
      clearPassing();
      if (!held) return;
      const { closing, after } = held;
      clean();
      if (closing) after();
    },
    open(id, marker, draw) {
      const from = marker.classList.contains('spine-ghost') ? null : lift(marker);
      draw();
      if (from?.node) from.at = centre(marker.getBoundingClientRect()); // la barre de défilement a pu disparaître
      begin(id, from, 0);
      keep();
    },
    reopen: keep,
    /** Suit le doigt ; release(cancelled) décide. */
    pull(id, marker, draw) {
      this.open(id, marker, draw);
      hand.set(0);
      return (dy) => hand.set(clamp(dy / PULL));
    },
    release(cancelled, after) {
      if (!held) return false;
      const kept = !cancelled && hand.state.x > KEEP;
      if (kept) keep();
      else putBack(after);
      return kept;
    },
    /** after() ferme vraiment la fiche, une fois le volume rentré. */
    close(id, marker, after) {
      if (held?.closing) return;
      if (!held) {
        clearPassing();
        begin(id, marker.classList.contains('spine-ghost') ? null : lift(marker), 1);
      }
      putBack(after);
    },
    /** D'un volume au voisin, fiche ouverte : l'un rentre dans la bande du haut, l'autre en sort. draw() dessine la nouvelle fiche. */
    pass(fromId, toId, draw) {
      this.finish();
      if (record.querySelector('.scene, .record-room')) { regroup(record, draw); return true; } // Cabinet (S157)
      const find = (id) => record.querySelector(`.record-shelf [data-id="${CSS.escape(id)}"]`);
      const next = find(toId);
      const cover = record.querySelector('.record-cover');
      const usable = next && cover && !calm() && !next.classList.contains('spine-ghost');
      const from = usable ? lift(next) : null;
      const old = usable ? { node: cover.cloneNode(true), rect: cover.getBoundingClientRect(), width: cover.offsetWidth, height: cover.offsetHeight, rotate: getComputedStyle(cover).rotate } : null;
      draw();
      const fresh = record.querySelector('.record-cover');
      if (!from || !fresh) return false;
      const fly = (box, start, to, done) => {
        const move = spring(start, box.pose);
        const end = () => { move.stop(); box.end(); passing.delete(end); done?.(); };
        passing.add(end);
        box.pose(start);
        move.go(to, end);
      };
      record.classList.add('is-taken');
      fly(volume(from, fresh), 0, 1, () => record.classList.remove('is-taken'));
      const place = find(fromId);
      if (place && !place.classList.contains('spine-ghost')) {
        // L'ancienne couverture n'est plus dans la page : une copie, à sa place, en donne la mesure
        Object.assign(old.node.style, { position: 'fixed', margin: '0', visibility: 'hidden', width: `${old.width}px`, height: `${old.height}px`, left: `${old.rect.left + (old.rect.width - old.width) / 2}px`, top: `${old.rect.top + (old.rect.height - old.height) / 2}px`, rotate: old.rotate });
        document.body.append(old.node);
        const back = volume(lift(place), old.node);
        old.node.remove();
        place.classList.add('is-out');
        fly(back, 1, 0, () => place.classList.remove('is-out'));
      }
      return true;
    },
  };
}

/** Ce que dit l'étiquette sous le dos désigné : le titre entier, son auteur. */
function sayOf(item) {
  const by = item.meta.auteurs?.[0];
  return [el('strong', {}, spineTitle(item), item.meta.tome ? `, ${item.meta.tome}` : ''), by ? ` ${by}` : ''];
}

/**
 * Longer et tirer (content : la vue). enabled() : étagère du Rayonnage, hors sélection. itemOf(id) ; onPull(id, marker) → suit(dy) ;
 * onRelease(annulé). Au doigt : de côté on longe, puis on tire vers soi sans lever ; vers le bas d'emblée, la page défile.
 */
export function shelfGestures(content, { enabled, itemOf, onPull, onRelease }) {
  const label = el('p', { className: 'spine-say', 'aria-hidden': 'true', hidden: true });
  document.body.append(label);
  let aimed = null;
  let press = null; // { id: pointeur, x, y, marker, follow, sweeping }
  const quiet = () => {
    content.querySelectorAll('.is-aimed, .is-near').forEach((node) => node.classList.remove('is-aimed', 'is-near'));
    aimed = null;
    label.hidden = true;
  };
  function aim(marker, above = false) {
    if (marker === aimed) return;
    quiet();
    const item = marker && itemOf(marker.dataset.id);
    if (!item) return;
    aimed = marker;
    const row = [...marker.closest('ul').querySelectorAll('.spine')];
    const at = row.indexOf(marker);
    marker.classList.add('is-aimed');
    for (const near of [row[at - 1], row[at + 1]]) if (near && near.offsetParent && Math.abs(near.getBoundingClientRect().bottom - marker.getBoundingClientRect().bottom) < 24) near.classList.add('is-near');
    label.replaceChildren(...sayOf(item));
    label.hidden = false;
    const rect = marker.getBoundingClientRect();
    label.style.left = `${clamp(rect.left + rect.width / 2 - label.offsetWidth / 2, 8, Math.max(8, root.clientWidth - label.offsetWidth - 8))}px`;
    label.style.top = `${above ? Math.max(8, rect.top - label.offsetHeight - 16) : rect.bottom + 5}px`;
  }
  const spineAt = (target) => (target instanceof Element ? target.closest('.shelf .spine[data-id]') : null);
  const onOver = (event) => { if (event.pointerType !== 'touch' && !press && enabled()) aim(spineAt(event.target)); };
  const onLeave = (event) => { if (!press && event.pointerType !== 'touch') quiet(); };
  const onDown = (event) => {
    const marker = event.button === 0 && enabled() ? spineAt(event.target) : null;
    if (event.pointerType === 'touch') quiet();
    press = marker ? { id: event.pointerId, x: event.clientX, y: event.clientY, marker, follow: null, sweeping: event.pointerType !== 'touch' } : null;
  };
  const onMove = (event) => {
    if (press?.id !== event.pointerId) return;
    if (press.follow) { press.follow(event.clientY - press.y); return; }
    const touch = event.pointerType === 'touch';
    const [dx, dy] = [event.clientX - press.x, event.clientY - press.y];
    if (!press.sweeping) {
      if (Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dx) <= Math.abs(dy)) { press = null; return; } // la page défile
      press.sweeping = true;
      press.y = event.clientY;
    }
    if (touch || Math.abs(dx) > 6) {
      const row = press.marker.closest('.shelf');
      // Le doigt descend en tirant : on vise à la hauteur où il a longé
      const under = dy < START ? spineAt(document.elementFromPoint(event.clientX, clamp(event.clientY, press.y - 40, press.y))) : null;
      if (under && under.closest('.shelf') === row) press.marker = under;
      aim(press.marker, touch);
    }
    if (dy < 0) press.y = event.clientY;
    if (event.clientY - press.y > START && enabled() && !calm()) {
      const { marker } = press;
      quiet();
      press.y = event.clientY;
      press.follow = onPull(marker.dataset.id, marker);
    }
  };
  const onUp = (event) => {
    if (press?.id !== event.pointerId) return;
    const { follow } = press;
    press = null;
    if (!follow) { if (event.type === 'pointercancel') quiet(); return; }
    const swallow = (click) => { click.stopPropagation(); click.preventDefault(); };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, true));
    onRelease(event.type === 'pointercancel');
  };
  const onFocus = (event) => { const marker = spineAt(event.target); if (marker?.matches(':focus-visible') && enabled()) aim(marker); };
  const onDrag = (event) => { if (spineAt(event.target)) event.preventDefault(); }; // l'image d'un volume de face
  content.addEventListener('pointerover', onOver);
  content.addEventListener('pointerleave', onLeave);
  content.addEventListener('pointerdown', onDown);
  content.addEventListener('focusin', onFocus);
  content.addEventListener('focusout', quiet);
  content.addEventListener('dragstart', onDrag);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('scroll', quiet, { passive: true });
  return {
    quiet,
    end() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('scroll', quiet);
      label.remove();
    },
  };
}
