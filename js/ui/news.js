// « Nouveautés » (S180) : ce qui vient de paraître de vos auteurs et de vos séries, avec trois réponses ; dessous, qui est suivi.

import { localDay } from '../day.js';
import { coverUrl } from '../sources/bnf.js';
import { imageAt } from '../sources/common.js';
import { addItems, canEditLibrary, getItems, getLibrary, getWatch, saveWatch, subscribe } from '../store.js';
import { hasEnded, isMuted, isPocket, pending, wishFromNews } from '../watch.js';
import { dueNow, followed, getNewsRun, lookNow, onNews } from '../watch-run.js';
import { countOf } from '../words.js';
import { TYPE_LABELS } from '../schema.js';
import { el } from './dom.js';
import { offerUndo, offerUndoAdd } from './undo.js';
import { formatDay } from './view-helpers.js';

const GROUPS = [['tome', 'La suite de vos séries'], ['livre', 'De vos auteurices'], ['poche', 'Désormais en poche']];
const covers = new Map(); // ark → adresse, ou null ; pendant la visite

const write = (patch) => saveWatch(getLibrary().id, patch);
const answer = (one, reponse) => write({ annonces: { [one.id]: { reponse } } });
const refusals = (one, text, reponse) => () => {
  answer(one, reponse);
  offerUndo(text, () => answer(one, null));
};

function cover(one) {
  const image = el('img', { className: 'strip-cover', alt: '', decoding: 'async' });
  const blank = el('span', { className: 'strip-cover beyond-blank', 'aria-hidden': 'true' });
  const url = one.ark && covers.get(one.ark);
  if (url) { image.src = url; return image; }
  if (one.ark && !covers.has(one.ark)) imageAt(coverUrl(one.ark)).then((found) => { covers.set(one.ark, found); if (found) { image.src = found; blank.replaceWith(image); } });
  return blank;
}

function row(one) {
  const wish = () => {
    const ids = addItems([wishFromNews(one, localDay(), covers.get(one.ark) ?? null)]);
    answer(one, 'souhait');
    offerUndoAdd(`« ${one.titre} » ajouté en wishlist.`, ids, () => answer(one, null));
  };
  const said = `« ${one.titre} »`;
  const act = (label, onclick, className = '') => el('button', { type: 'button', className, 'aria-label': `${label} : ${one.titre}`, onclick }, label);
  const series = one.serie && one.serie !== one.titre ? one.serie : '';
  const wished = one.genre === 'poche' && getItems().some(({ possession, meta }) => possession === 'wishlist' && meta.titre === one.titre);
  return el('li', { className: 'beyond-row news-row' }, cover(one), el('div', {},
    el('h3', {}, one.titre, one.sousTitre ? ` : ${one.sousTitre}` : ''),
    el('p', {}, [[series, one.tome && `tome ${one.tome}`].filter(Boolean).join(', '), one.auteurs.join(', ')].filter(Boolean).join(' · ')),
    el('p', { className: 'note' }, [one.type !== 'livre' && TYPE_LABELS[one.type], one.editeur, one.collection !== one.editeur && one.collection, one.annee, one.type === 'livre' && isPocket(one) && 'poche'].filter(Boolean).join(', '),
      one.grand ? '. Pas encore en poche, comme les vôtres.' : '', wished ? '. Il est dans votre wishlist.' : ''),
    canEditLibrary() ? el('div', { className: 'actions' }, wished ? '' : act('Ajouter en wishlist', wish), act('Je l\'ai déjà', refusals(one, `${said} : noté comme déjà chez vous.`, 'deja'), 'link'), act('Écarter', refusals(one, `${said} écarté.`, 'non'), 'link')) : '',
    one.ark ? el('p', {}, el('a', { href: `https://catalogue.bnf.fr/${one.ark}`, target: '_blank', rel: 'noopener noreferrer' }, 'Voir la notice de la BnF')) : ''));
}

/** Qui est suivi, quand on l'a demandé, et de quoi le faire taire. */
function who(open) {
  const watch = getWatch();
  const year = new Date().getFullYear();
  const line = ({ cle, nom }) => {
    const muted = isMuted(watch, cle);
    const seen = watch?.suivis?.[cle];
    const ended = hasEnded(watch, cle, year);
    const toggle = () => write({ muets: { [cle]: !muted } });
    return el('li', {}, el('span', {}, nom), el('span', { className: 'note' }, muted ? 'plus suivi' : ended ? `finie en ${seen.fin}, d'après Wikidata` : seen ? `vu le ${formatDay(seen.le)}` : 'pas encore demandé'),
      ended || !canEditLibrary() ? '' : el('button', { type: 'button', className: 'link', 'aria-label': `${muted ? 'Suivre de nouveau' : 'Ne plus suivre'} : ${nom}`, onclick: toggle }, muted ? 'Suivre de nouveau' : 'Ne plus suivre'));
  };
  const list = followed().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const part = (sorte, title) => { const some = list.filter((one) => one.sorte === sorte); return some.length ? [el('h3', {}, title), el('ul', { className: 'news-who' }, ...some.map(line))] : []; };
  return el('details', { id: 'news-who', open }, el('summary', {}, `Qui est suivi : ${countOf(list.length, 'nom')}`), ...part('auteur', 'Auteurices'), ...part('serie', 'Séries dessinées'));
}

export function renderNews(root) {
  function render() {
    const open = root.querySelector('#news-who')?.open ?? false;
    const focused = root.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') ?? document.activeElement.id : null;
    const watch = getWatch();
    if (watch === undefined) { root.replaceChildren(el('div', { className: 'range-page news-page' }, el('h1', {}, 'Nouveautés'), el('p', {}, 'Lecture de vos annonces…'))); return; }
    const list = pending(watch, getItems());
    const run = getNewsRun();
    const left = dueNow().length;
    const status = run.running ? `Recherche à la BnF : ${run.nom || 'début'} (${run.faits + 1} sur ${run.wanted})…`
      : run.refused ? 'La BnF demande d\'attendre : la suite à la prochaine ouverture.'
        : run.error ? `La BnF n'a pas répondu (${run.error}). La suite à la prochaine ouverture.`
          : left ? `${countOf(left, 'nom reste', 'noms restent')} à demander ; quelques-uns le sont à chaque ouverture.` : 'Vos auteurices et vos séries ont toutes été demandées ce mois-ci.';
    const none = followed().length ? 'Rien de nouveau pour l\'instant.' : `Personne à suivre encore : il faut au moins un livre, une BD ou un comics avec son auteurice.`;
    root.replaceChildren(el('div', { className: 'range-page news-page' },
      el('h1', {}, 'Nouveautés'),
      el('p', { role: 'status', id: 'news-status' }, status),
      canEditLibrary() && left && !run.running ? el('button', { type: 'button', id: 'news-now', onclick: lookNow, disabled: !navigator.onLine }, 'Tout demander maintenant') : '',
      ...(list.length ? GROUPS.flatMap(([genre, title]) => { const some = list.filter((one) => one.genre === genre); return some.length ? [el('section', {}, el('h2', {}, title), el('ul', { className: 'drift-list beyond-list' }, ...some.map(row)))] : []; }) : [el('p', {}, none)]),
      who(open),
      el('p', { className: 'note' }, 'D\'après le catalogue de la BnF, où un livre entre autour de sa parution. Les rééditions sont écartées, sauf un passage en poche. Les jeux de rôle n\'y sont presque pas : ils ne sont pas suivis.')));
    if (focused) [...root.querySelectorAll('button')].find((button) => (button.getAttribute('aria-label') ?? button.id) === focused)?.focus();
  }
  render();
  const stops = [subscribe(render), onNews(render)];
  return () => { for (const stop of stops) stop(); };
}
