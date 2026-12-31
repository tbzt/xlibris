// Le gardien chez lui, sur « Chez vous » (docs/brief-gardien.md § 5 et 6) : toujours là, il réagit au toucher ; ce qu'il porte se dit en
// toutes lettres. La première rencontre finit par le baptême, qu'on peut remettre : rien ne le rappellera ensuite.

import { weighed } from '../issues.js';
import { localDay } from '../day.js';
import { TASTE_NAMES } from '../exlibris-ideas.js';
import { isOnShelf } from '../finds.js';
import { TEMPERAMENTS, cleanGuardian, cleanName, rooms, shownPearls, shownTraits, stageOf, temperament, withName } from '../guardian.js';
import { PROFILE_NAME_MAX } from '../profile.js';
import { getGuardian, getItems, getSettings, saveGuardian, subscribe } from '../store.js';
import { SALLES } from '../style.js';
import { capitalize, countOf } from '../words.js';
import { bound, el } from './dom.js';
import { guardianFigure, objectText, satelliteText } from './guardian-figure.js';
import { growsHere } from './guardian-watch.js';
import { formatDay } from './view-helpers.js';

const ROUND = 72000; // ms : --veille, dans css/guardian.css
const WAKING = 500; // ms : en plein sursaut, les lunes au plus haut ; son tour de veille repart de là sans à-coup
const GREETING = 1400; // ms : la durée du sursaut, plus son petit retard d'une lune à l'autre

/** Ce qu'il porte : [{ quoi, pour, date }]. */
const worn = ({ coiffe, objet, ailes }) => [
  coiffe && { quoi: `${satelliteText(coiffe.motif)} sur son orbite`, pour: `pour ${TASTE_NAMES[coiffe.motif]}`, date: coiffe.date },
  objet && { quoi: `${objectText(objet.motif)} dans son médaillon`, pour: `pour le rayon « ${SALLES[objet.motif]} »`, date: objet.date },
  ailes && { quoi: `des ailes de papier et ${satelliteText(ailes.motif)}`, pour: `pour ${TASTE_NAMES[ailes.motif]}`, date: ailes.date },
].filter(Boolean);

/** Ses perles, chacune avec son goût et son jour. */
const pearlsNode = (perles) => el('li', {}, el('strong', {}, countOf(perles.length, 'perle')), ` au fil de son signet, ${perles.length > 1 ? 'pour des goûts qui durent' : 'pour un goût qui dure'}`,
  el('ul', { className: 'guardian-pearls' }, ...perles.map(({ motif, date }) => el('li', { className: 'note' }, `${capitalize(TASTE_NAMES[motif])}${date ? `, depuis le ${formatDay(date)}` : ''}`))));

const UNFINISHED = {
  lunes: 'Deux petites lunes se sont levées au-dessus de vos livres.',
  silhouette: 'Sous les deux lunes, une silhouette se dessine.',
};

/** Remplit node et suit ses changements ; rend de quoi arrêter. Caché tant qu'on ne sait rien de lui. */
export function mountGuardian(node) {
  let naming = false;
  let message = '';
  let shown = '';

  function nameForm({ nom, met }) {
    const input = el('input', { id: 'guardian-name', name: 'nom', maxLength: PROFILE_NAME_MAX, autocomplete: 'off', value: nom });
    const form = el('form', { className: 'guardian-form' },
      el('div', { className: 'field' }, el('label', { htmlFor: 'guardian-name' }, nom ? 'Son nom' : 'Comment l\'appelez-vous\u00a0?'), input),
      el('div', { className: 'actions' }, el('button', { className: 'primary' }, nom ? 'Enregistrer' : 'Le baptiser'),
        el('button', { type: 'button', onclick: () => finish(met ? null : nom, '') }, met ? 'Fermer' : 'Plus tard')));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const given = cleanName(input.value);
      if (given || nom) finish(given, given === nom ? '' : given ? `Il s'appelle désormais ${given}.` : 'Il est de nouveau le gardien.');
      else {
        node.querySelector('[role="status"]').textContent = 'Écrivez un nom, ou remettez à plus tard.';
        input.focus();
      }
    });
    return form;
  }
  /** nom null : rien à enregistrer. */
  function finish(nom, text) {
    naming = false;
    message = text;
    shown = '';
    if (nom !== null) saveGuardian(withName(getGuardian(), nom, localDay())); // redessine par subscribe
    render();
    node.querySelector('h2').focus();
  }

  function render() {
    const stored = getGuardian();
    const here = growsHere();
    const shelf = here ? getItems().filter(isOnShelf) : [];
    const clean = cleanGuardian(stored);
    // Ailleurs que dans sa bibliothèque, il garde ce qu'il a ; pas encore rencontré, il attend qu'on y revienne.
    node.hidden = stored === undefined || (here ? !shelf.length && !clean.suivi : !clean.rencontre);
    if (node.hidden) { shown = ''; return; }
    const stage = stageOf(clean, weighed(shelf));
    const traits = shownTraits(clean);
    const list = worn(traits);
    const perles = shownPearls(clean);
    const whole = stage === 'entier';
    const met = Boolean(clean.rencontre);
    const mood = here && whole ? temperament(getItems()).id : null;
    const ranked = rooms(shelf);
    const key = JSON.stringify([stage, traits, perles, clean.nom, met, naming, message, mood, ranked, getSettings().style]);
    if (key === shown) return;
    shown = key;

    const typed = node.querySelector('#guardian-name'); // un volume arrivé d'ailleurs n'efface pas le nom en cours
    const kept = typed && { value: typed.value, focused: typed === document.activeElement, start: typed.selectionStart, end: typed.selectionEnd };
    const figure = el('div', { className: 'guardian-place' });
    figure.append(guardianFigure({ stage, traits, perles: perles.length, rooms: ranked, style: getSettings().style }));
    let calming = 0;
    let waking = 0;
    const wake = () => figure.getAnimations({ subtree: true }).filter(({ effect }) => effect.getTiming().duration === ROUND).forEach((play) => { play.currentTime = 0; });
    figure.addEventListener('pointerdown', () => { // pour le plaisir : rien n'en dépend, rien ne s'y gagne
      figure.classList.add('is-greeted');
      clearTimeout(calming);
      clearTimeout(waking);
      waking = setTimeout(wake, WAKING);
      calming = setTimeout(() => figure.classList.remove('is-greeted'), GREETING);
    });
    const form = whole && (naming || !met);
    const temper = mood && (TEMPERAMENTS[mood] ? `D'après vos lectures, il est plutôt ${TEMPERAMENTS[mood].nom}.` : 'Il est curieux de tout.');
    node.replaceChildren(figure, el('div', { className: 'guardian-side' },
      el('h2', { id: 'guardian-title', tabIndex: -1 }, !whole ? 'Quelque chose veille' : met ? clean.nom || 'Le gardien' : 'Quelqu\'un veille sur vos livres'),
      whole ? '' : el('p', {}, UNFINISHED[stage]),
      whole && !met ? el('p', {}, 'Votre ex-libris dit à qui sont ces livres. Lui veille sur ce qu\'ils contiennent.') : '',
      list.length ? el('ul', { className: 'guardian-traits' }, ...list.map(({ quoi, pour, date }) => el('li', {}, el('strong', {}, capitalize(quoi)), bound(`, ${pour}`),
        met ? el('span', { className: 'note' }, date ? `depuis le ${formatDay(date)}` : 'déjà là à votre rencontre') : '')), ...(perles.length ? [pearlsNode(perles)] : [])) : '',
      temper ? el('p', {}, temper) : '',
      form ? nameForm({ nom: clean.nom, met }) : '',
      whole && !form ? el('div', { className: 'actions' }, el('button', { type: 'button', onclick: () => {
        naming = true;
        message = '';
        render();
        node.querySelector('#guardian-name').focus();
      } }, clean.nom ? 'Changer son nom' : 'Le baptiser')) : '',
      el('p', { className: 'note', role: 'status' }, message)));
    const input = node.querySelector('#guardian-name');
    if (kept && input) {
      input.value = kept.value;
      if (kept.focused) { input.focus({ preventScroll: true }); input.setSelectionRange(kept.start, kept.end); }
    }
  }
  render();
  return subscribe(render);
}
