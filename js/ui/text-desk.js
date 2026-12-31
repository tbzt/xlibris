// Ajouter du texte (S172) : un seul geste, deux entrées. Coller (un sommaire copié d'un site, un texte lu par Google Lens), ou photographier
// une page, l'entourer, la lire sur l'appareil et corriger. Rien n'entre dans la fiche sans « Garder ce texte » ; la photo est alors effacée.
// Pour un livre introuvable, la même table sert à verser des lignes de la page de titre dans la fiche en cours (fiche).

import { localDay } from '../day.js';
import { closeReader, openPhoto, readPage, turned } from '../ocr.js';
import { dropPhotos, keepPhoto, notePhoto, photosFor } from '../page-photos.js';
import { DEFAULT_LAYOUT, LAYOUTS, linesOf, turnZone, valueFor, zoneBetween } from '../page-text.js';
import { getItem, getLibrary, getUser, saveItem } from '../store.js';
import { TEXT_MAX, withText } from '../texts.js';
import { countOf } from '../words.js';
import { createLayer } from './back-stack.js';
import { el } from './dom.js';
import { createSheet } from './sheet.js';
import { offerUndo } from './undo.js';

const ADVICE_KEY = 'bibliotheque.conseilPhoto'; // vu une fois, une première page gardée : il ne revient plus
const STAGE_SIDE = 1400; // px : l'aperçu ; la lecture, elle, prend la photo entière
const SAVE_MS = 400;

const advised = () => { try { return localStorage.getItem(ADVICE_KEY) === 'vu'; } catch { return true; } };
const noteAdvice = () => { try { localStorage.setItem(ADVICE_KEY, 'vu'); } catch { /* sans stockage, le conseil revient */ } };

/** Où en est la relecture pour cet objet : les photos prises et pas encore gardées. */
export const waitingPhotos = ({ volume, entree }) => photosFor({ compte: getUser()?.uid, bibliotheque: getLibrary()?.id, ...(volume ? { volume } : { entree }) });

/**
 * Ouvre la table. volume : la fiche à compléter ; nom : son titre ; texte : { id, texte, url } à corriger.
 * entree et fiche : { cibles: [[champ, libellé]], verser(champ, ligne) → erreur ou rien, proposer(texte) → [{ label, faire }] }, pour un
 * objet du Scanner pas encore ajouté ; rien n'est alors gardé que ce qui est versé. onChange(volume) : la fiche a changé. onClose().
 */
export async function openTextDesk({ volume = null, entree = null, nom, texte: edited = null, fiche = null, onChange = () => {}, onClose = () => {} }) {
  if (document.querySelector('.text-desk')) return; // une seule table à la fois
  const title = fiche ? 'Lire une page' : edited ? 'Corriger le texte' : 'Ajouter du texte';
  let photos = [];
  let shown = null; // la photo sur la table
  let token = 0; // une lecture en cours pour une photo quittée ne s'affiche plus
  let flush = () => {}; // écrit tout de suite la saisie en attente
  const problem = el('p', { className: 'add-problem', role: 'alert', hidden: true });
  const say = (text = '') => { problem.textContent = text; problem.hidden = !text; };
  const attempt = async (action) => { say(); try { await action(); } catch (error) { say(error.message); } };

  const place = el('div', { className: 'desk' });
  const layer = createLayer(() => sheet.node.close()); // Retour ferme la table, pas l'écran
  const sheet = createSheet(title, { onClose: () => {
    token += 1;
    flush();
    layer.sync(false);
    closeReader();
    sheet.node.remove();
    onClose();
  } });
  sheet.node.classList.add('text-desk');
  sheet.body.append(el('p', { className: 'note desk-name' }, nom), place, problem);

  /** Le texte rejoint la fiche telle qu'elle est maintenant, même modifiée entre-temps. */
  function keep({ id, texte, origine, url }) {
    const before = getItem(volume);
    if (!before) throw new Error('Ce volume n\'est plus dans la bibliothèque.');
    const next = withText(before, { id, texte, origine, url }, localDay());
    saveItem(next);
    offerUndo(id ? 'Texte corrigé.' : 'Texte gardé.', () => { saveItem(before); onChange(before); });
    onChange(next);
  }

  const counter = (area) => {
    const node = el('p', { className: 'note desk-count' });
    const count = () => {
      const { length } = area.value.trim();
      node.textContent = length > TEXT_MAX * 0.8 ? `${length.toLocaleString('fr')} caractères sur ${TEXT_MAX.toLocaleString('fr')}` : '';
      node.classList.toggle('is-over', length > TEXT_MAX);
    };
    area.addEventListener('input', count);
    count();
    return { node, count };
  };

  const photoInput = el('input', { type: 'file', id: 'desk-photo', accept: 'image/*', multiple: true, className: 'visually-hidden' });
  photoInput.addEventListener('change', () => attempt(async () => {
    const files = [...photoInput.files];
    photoInput.value = '';
    let first = null;
    for (const file of files) {
      (await openPhoto(file)).close(); // illisible : dit tout de suite, pas à la relecture
      const kept = await keepPhoto({ compte: getUser()?.uid, bibliotheque: getLibrary()?.id, ...(volume ? { volume } : { entree }), nom, image: file });
      photos.push(kept);
      first ??= kept;
    }
    if (first) await showPhoto(first);
  }));

  function showStart() {
    token += 1;
    shown = null;
    flush = () => {};
    const waiting = photos.length ? el('div', { className: 'desk-waiting' },
      el('p', {}, `${countOf(photos.length, 'photo')} à relire, sur cet appareil seulement.`),
      el('button', { type: 'button', className: edited ? '' : 'primary', onclick: () => attempt(() => showPhoto(photos[0])) }, 'Reprendre la relecture')) : '';
    const take = el('section', {},
      el('h3', {}, 'Photographier une page'),
      el('p', { className: 'note' }, 'La lecture se fait sur cet appareil : aucune photo n\'est envoyée. La première fois, le lecteur se télécharge (environ 5 Mo).'),
      advised() ? '' : el('p', { className: 'note' }, 'Le plus important est la netteté : page à plat, bien éclairée, téléphone immobile. Une photo par page.'),
      photoInput, el('label', { htmlFor: 'desk-photo', className: 'button' }, photos.length ? 'Prendre une autre photo' : 'Prendre ou choisir une photo'));
    if (fiche) { place.replaceChildren(waiting, take); return; }
    const area = el('textarea', { id: 'desk-text', rows: edited ? 14 : 6, value: edited?.texte ?? '' });
    const url = el('input', { id: 'desk-url', type: 'url', inputMode: 'url', autocomplete: 'off', placeholder: 'https://…', value: edited?.url ?? '' });
    const { node: count } = counter(area);
    let pasted = false;
    area.addEventListener('paste', () => { pasted = true; });
    const paste = el('form', { className: 'desk-paste', onsubmit: (event) => {
      event.preventDefault();
      attempt(() => { keep({ id: edited?.id, texte: area.value, origine: pasted ? 'colle' : 'saisi', url: url.value }); sheet.toggle(false); });
    } },
    edited ? '' : el('h3', {}, 'Coller un texte'),
    el('label', { htmlFor: 'desk-text' }, edited ? 'Texte' : 'Sommaire copié d\'un site, ou texte lu par Google Lens'), area, count,
    el('label', { htmlFor: 'desk-url' }, 'Adresse de la page (facultatif)'), url,
    el('div', { className: 'scan-actions' }, el('button', { className: photos.length && !edited ? '' : 'primary' }, 'Garder ce texte')));
    place.replaceChildren(...(edited ? [paste] : [waiting, paste, take]));
  }

  async function showPhoto(photo) {
    flush();
    const mine = token += 1;
    shown = photo;
    say();
    place.replaceChildren(el('p', { className: 'note', role: 'status' }, 'Ouverture de la photo…'));
    const bitmap = await openPhoto(photo.image);
    if (mine !== token) { bitmap.close(); return; }

    let timer = 0;
    let pending = {};
    /** Garde le réglage et le texte au fil de la saisie : fermer l'application ne perd rien. */
    const note = (patch, soon = true) => {
      Object.assign(photo, patch);
      Object.assign(pending, patch);
      clearTimeout(timer);
      if (soon) timer = setTimeout(flush, SAVE_MS);
      else flush();
    };
    flush = () => {
      clearTimeout(timer);
      if (!Object.keys(pending).length) return;
      const patch = pending;
      pending = {};
      notePhoto(photo.id, patch).catch(() => say('Ce texte n\'a pas pu être mis de côté sur cet appareil : gardez-le avant de fermer.'));
    };

    // La photo, et la zone que l'on y entoure du doigt ou de la souris
    const stage = el('div', { className: 'desk-stage' });
    const frame = el('div', { className: 'desk-zone', hidden: true });
    const showZone = () => {
      const { zone } = photo;
      frame.hidden = !zone;
      whole.disabled = !zone;
      if (zone) for (const [name, value] of Object.entries({ left: zone.x, top: zone.y, width: zone.l, height: zone.h })) frame.style[name] = `${value * 100}%`;
      for (const radio of layouts.querySelectorAll('input')) radio.checked = radio.value === (photo.disposition ?? DEFAULT_LAYOUT);
      read.textContent = `${zone ? 'Lire cette zone' : 'Lire toute la page'}${area.value.trim() ? ', à la suite' : ''}`;
    };
    const draw = () => {
      const canvas = turned(bitmap, photo.tours, STAGE_SIDE);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'La page photographiée');
      stage.style.setProperty('--ratio', canvas.width / canvas.height);
      stage.replaceChildren(canvas, frame);
    };
    let from = null;
    const pointAt = (event) => {
      const box = stage.getBoundingClientRect();
      return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
    };
    stage.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      from = { at: pointAt(event), zone: photo.zone };
      stage.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    stage.addEventListener('pointermove', (event) => {
      if (!from) return;
      photo.zone = zoneBetween(from.at, pointAt(event)) ?? from.zone;
      showZone();
    });
    const release = (keepIt) => () => {
      if (!from) return;
      if (!keepIt) photo.zone = from.zone;
      from = null;
      note({ zone: photo.zone });
      showZone();
    };
    stage.addEventListener('pointerup', release(true));
    stage.addEventListener('pointercancel', release(false));

    const turn = el('button', { type: 'button', onclick: () => {
      note({ tours: (photo.tours + 1) % 4, zone: turnZone(photo.zone) });
      draw();
      showZone();
    } }, 'Tourner');
    const whole = el('button', { type: 'button', onclick: () => { note({ zone: null }); showZone(); } }, 'Toute la page');
    const layouts = el('fieldset', { className: 'desk-layouts' }, el('legend', {}, 'Ce que l\'on y voit'), ...Object.entries(LAYOUTS).map(([value, { label }]) => {
      const radio = el('input', { type: 'radio', name: 'desk-layout', id: `desk-layout-${value}`, value });
      radio.addEventListener('change', () => { note({ disposition: value }); showZone(); });
      return el('div', { className: 'radio' }, radio, el('label', { htmlFor: radio.id }, label));
    }));

    const status = el('p', { className: 'note', role: 'status' });
    const area = el('textarea', { id: 'desk-text', rows: 10, value: photo.texte ?? '' });
    const { node: count, count: recount } = counter(area);
    const found = el('div', { className: 'desk-found' });
    const result = el('div', { className: 'desk-text' }, el('label', { htmlFor: 'desk-text' }, 'Texte lu, à corriger'), area, count, found);
    const showResult = () => {
      result.hidden = !area.value.trim() && photo.texte === undefined;
      finish.hidden = result.hidden;
      if (fiche) showLines(found, area.value);
    };
    area.addEventListener('input', () => { note({ texte: area.value }); showZone(); if (fiche) showLines(found, area.value); });

    const read = el('button', { type: 'button', className: 'primary', onclick: () => attempt(async () => {
      read.disabled = true;
      try {
        const answer = await readPage(bitmap, { tours: photo.tours, zone: photo.zone, disposition: photo.disposition ?? undefined, onStep: (text) => { if (mine === token) status.textContent = text; } });
        if (mine !== token) return;
        if (!answer.texte) {
          status.textContent = 'Rien de lisible ici. Entourez seulement le texte, ou tournez la photo.';
          return;
        }
        area.value = [area.value.trim(), answer.texte].filter(Boolean).join('\n\n');
        recount();
        note({ texte: area.value }, false);
        const seconds = Math.max(1, Math.round(answer.duree / 1000));
        status.textContent = `Lu en ${countOf(seconds, 'seconde')}, confiance ${answer.confiance} %.${answer.confiance < 70 ? ' À relire de près : une photo bien nette, ou une seule colonne entourée, se lit mieux.' : ''}`;
        showResult();
      } finally {
        read.disabled = false;
        if (mine === token) { if (/^(Lecture|Ouverture|Chargement)/.test(status.textContent)) status.textContent = ''; showZone(); }
      }
    }) });

    /** La photo a servi, ou est abandonnée : elle est effacée, et la suivante vient. */
    const done = async () => {
      token += 1;
      pending = {};
      clearTimeout(timer);
      flush = () => {};
      await dropPhotos([photo.id]);
      photos = photos.filter(({ id }) => id !== photo.id);
      bitmap.close();
      if (photos.length) await showPhoto(photos[0]);
      else sheet.toggle(false);
    };
    const finish = el('button', { type: 'button', className: 'primary', onclick: () => attempt(async () => {
      if (!fiche) {
        keep({ texte: area.value, origine: 'ocr' });
        noteAdvice();
      }
      await done();
    }) }, fiche ? 'Terminé, effacer la photo' : 'Garder ce texte');

    const rank = photos.findIndex(({ id }) => id === photo.id);
    place.replaceChildren(
      photos.length > 1 ? el('p', { className: 'desk-rank' }, `Photo ${rank + 1} sur ${photos.length}`,
        el('button', { type: 'button', className: 'link', onclick: () => attempt(() => showPhoto(photos[(rank + 1) % photos.length])) }, 'Passer à la suivante')) : '',
      el('p', { className: 'desk-help' }, 'Lisez toute la page, ou entourez une partie en glissant sur la photo.'),
      stage, el('div', { className: 'desk-tools' }, turn, whole), layouts, read, status, result, finish,
      el('div', { className: 'card-exits' },
        el('button', { type: 'button', className: 'link', onclick: () => sheet.toggle(false) }, 'Plus tard'),
        el('button', { type: 'button', className: 'link', onclick: () => attempt(done) }, 'Effacer cette photo')));
    draw();
    showResult();
    showZone();
    sheet.body.scrollTop = 0;
  }

  /** Les lignes lues, à verser dans la fiche : on en touche une ou plusieurs, puis on dit ce qu'elles sont. */
  const picked = new Set();
  function showLines(root, text) {
    const lines = linesOf(text);
    for (const line of picked) if (!lines.includes(line)) picked.delete(line);
    const answer = el('p', { className: 'note', role: 'status' });
    const targets = el('div', { className: 'desk-targets', role: 'group', 'aria-label': 'Mettre dans' }, ...fiche.cibles.map(([name, label]) => el('button', { type: 'button', disabled: !picked.size, onclick: () => {
      const chosen = lines.filter((line, index) => picked.has(line) && lines.indexOf(line) === index).join(' ');
      const { valeur, erreur } = valueFor(name, chosen);
      answer.textContent = erreur ?? fiche.verser(name, valeur) ?? `${label} : ${valeur}`;
      if (erreur) return;
      picked.clear();
      for (const button of list.querySelectorAll('button')) button.setAttribute('aria-pressed', 'false');
      for (const button of targets.children) button.disabled = true;
    } }, label)));
    const list = el('ul', { className: 'desk-lines' }, ...lines.map((line) => {
      const button = el('button', { type: 'button', 'aria-pressed': String(picked.has(line)), onclick: () => {
        if (picked.has(line)) picked.delete(line);
        else picked.add(line);
        button.setAttribute('aria-pressed', String(picked.has(line)));
        for (const target of targets.children) target.disabled = !picked.size;
      } }, line);
      return el('li', {}, button);
    }));
    const sure = fiche.proposer(text).map(({ label, faire }) => el('button', { type: 'button', onclick: () => { answer.textContent = faire(() => sheet.toggle(false)) ?? ''; } }, label));
    root.replaceChildren(...(lines.length ? [
      sure.length ? el('div', { className: 'desk-sure' }, ...sure) : '',
      el('p', {}, 'Touchez une ligne, puis dites où la mettre.'), list, targets, answer] : []));
  }

  document.body.append(sheet.node);
  sheet.toggle(true);
  layer.sync(true);
  await attempt(async () => {
    if (!edited) photos = await waitingPhotos({ volume, entree }).catch(() => []); // sans base locale, coller reste possible
    if (photos.length) await showPhoto(photos[0]);
    else showStart();
  });
}
