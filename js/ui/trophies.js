// La vitrine des trophées (S107, docs/proposition-ressenti-2.md § 2.3) : « #/trophees ». Seuls les trophées obtenus y sont :
// ni médaille grisée, ni nombre de trophées restants. Chaque médaille dit ce qu'elle reconnaît, depuis quand si la date est
// réelle, et une jauge vers le palier suivant (texte lisible sans couleur) ; rien au dernier palier.
//
// Première ouverture : les médailles déjà acquises se découvrent une à une, une seule fois, en moins de quatre secondes ;
// un toucher montre tout ; animations réduites : tout d'un coup.

import { isMagazine } from '../issues.js';
import { createColorLookup, describeItem, spineTitle } from '../spine.js';
import { toCloth } from '../style.js';
import { FAMILIES, LEVEL_NAMES, METALS, TROPHIES, cleanTrophies, countedBy, nextStep, progress, stepText } from '../trophies.js';
import { getItems, getLibrary, getLibraryReader, getSeriesTotals, getTrophies, getUser, saveTrophies, subscribe } from '../store.js';
import { volumeHref } from '../volume-link.js';
import { countOf } from '../words.js';
import { coverImage, plate } from './cover.js';
import { el } from './dom.js';
import { emptyPlace } from './empty.js';
import { medal, stepSentence } from './medal.js';
import { formatDay } from './view-helpers.js';

const CEREMONY = 3600; // ms, au plus, pour toutes les médailles
const STEP_MAX = 420;
const SHOWN = 12; // volumes ou groupes montrés d'abord
const FACES = 4; // couvertures par groupe

let open = null; // trophée déplié : gardé pendant la visite, pour le retrouver au retour d'une fiche

export function renderTrophies(root) {
  open = new URLSearchParams(location.hash.split('?')[1] ?? '').get('id') ?? open;
  let revealed = false; // cérémonie jouée (ou sautée) dans cette visite

  function card({ id, nom, kind }, { niveau, date }, values, kinds) {
    const step = kinds.includes(kind) ? nextStep(id, values[id] ?? 0, niveau) : null;
    const shown = open === id;
    return el('li', { className: `trophy${shown ? ' is-open' : ''}`, 'data-id': id },
      el('div', { className: 'trophy-head' }, medal(id, niveau),
      el('div', { className: 'trophy-text' },
        el('h3', {}, nom),
        el('p', { className: 'trophy-level' }, `${METALS[niveau]}, ${LEVEL_NAMES[niveau].toLowerCase()}`),
        el('p', {}, stepText(id, niveau)),
        date ? el('p', { className: 'note' }, `Depuis le ${formatDay(date)}`) : '',
        step ? el('div', { className: 'trophy-gauge' },
          el('progress', { max: step.cible, value: step.valeur, 'aria-hidden': 'true' }),
          el('p', {}, stepSentence(step))) : '',
        el('button', { type: 'button', className: 'link trophy-open', 'aria-expanded': String(shown), 'aria-label': `${nom} : ${shown ? 'replier' : 'voir ce qui compte'}`, onclick: () => {
          open = shown ? null : id;
          render();
          const card = root.querySelector(`[data-id="${id}"]`);
          card?.querySelector('.trophy-open').focus({ preventScroll: true });
          card?.scrollIntoView({ block: 'nearest' });
        } }, shown ? 'Replier' : 'Voir ce qui compte'))),
      shown ? counted(id) : '');
  }

  /** Les volumes qui font avancer ce trophée, sous leur série, leur genre ou leur auteurice quand c'est cela qui compte. */
  function counted(id) {
    const items = getItems();
    const colorOf = createColorLookup(items);
    const { groupes, volumes } = countedBy(id, items, getSeriesTotals());
    const face = (item) => el('li', {}, el('a', { href: volumeHref(item.id), title: item.meta.titre, 'aria-label': describeItem(item) },
      coverImage(item, { className: 'strip-cover', loading: 'lazy' }) ?? plate('strip-cover', toCloth(colorOf(item)), spineTitle(item), item.meta.tome)));
    const group = ({ nom, items: list }) => el('li', {},
      el('p', {}, el('strong', {}, nom), ` ${countOf(list.length, 'volume')}`),
      el('ul', { className: 'trophy-faces' }, ...list.slice(0, FACES).map(face)));
    const [all, draw, className] = groupes ? [groupes, group, 'trophy-groups'] : [volumes, face, 'trophy-faces'];
    const list = el('ul', { className }, ...all.slice(0, SHOWN).map(draw));
    const more = all.length > SHOWN ? el('button', { type: 'button', className: 'link', onclick: () => {
      list.append(...all.slice(SHOWN).map(draw));
      list.children[SHOWN].querySelector('a')?.focus();
      more.remove();
    } }, `Tout montrer (${all.length.toLocaleString('fr')})`) : '';
    return el('div', { className: 'trophy-counted' }, all.length ? list : el('p', { className: 'note' }, 'Plus rien ne compte pour ce trophée dans la bibliothèque affichée ; il reste à vous.'), more);
  }

  function ceremony(saved) {
    const cards = [...root.querySelectorAll('.trophy')];
    const finish = () => {
      root.querySelector('.trophies-page')?.classList.remove('is-unveiling');
      cards.forEach((node) => node.classList.remove('is-veiled'));
      root.removeEventListener('pointerdown', finish);
      root.removeEventListener('keydown', finish);
      if (!revealed) {
        revealed = true;
        saveTrophies({ obtenus: saved.obtenus, ceremonie: true });
      }
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || cards.length < 2) {
      finish();
      return;
    }
    root.querySelector('.trophies-page').classList.add('is-unveiling');
    cards.forEach((node) => node.classList.add('is-veiled'));
    const step = Math.min(STEP_MAX, CEREMONY / cards.length);
    cards.forEach((node, index) => setTimeout(() => node.classList.remove('is-veiled'), 250 + index * step));
    setTimeout(finish, 250 + cards.length * step + 300);
    root.addEventListener('pointerdown', finish); // un toucher montre tout
    root.addEventListener('keydown', finish);
  }

  function render() {
    const stored = getTrophies();
    const saved = cleanTrophies(stored);
    const kinds = [
      ...(getLibrary()?.proprietaire === getUser()?.uid ? ['collection'] : []),
      ...(getLibraryReader().id === '' ? ['personnel'] : []),
    ];
    const values = progress(getItems(), getSeriesTotals());
    const won = TROPHIES.filter(({ id }) => saved.obtenus[id]);
    const total = won.length;
    root.replaceChildren(el('div', { className: 'trophies-page' },
      el('h1', { tabIndex: -1 }, 'Trophées'),
      stored === undefined ? el('p', {}, 'Lecture…')
        : total ? el('p', { className: 'trophies-total' }, total > 1 ? `${total} trophées` : 'Un trophée')
          : emptyPlace('Aucun trophée pour l\'instant.', { label: 'Trophées', same: true }),
      ...FAMILIES.map((famille) => {
        const here = won.filter((trophy) => trophy.famille === famille);
        return here.length ? el('section', { className: 'trophy-family', 'aria-label': famille },
          el('h2', {}, famille),
          el('ul', { className: 'trophy-list' }, ...here.map((trophy) => card(trophy, saved.obtenus[trophy.id], values, kinds)))) : '';
      }),
      total && getItems().some(isMagazine) ? el('p', { className: 'note' }, 'Quatre magazines comptent pour un volume, sur l\'étagère comme dans les lectures.') : '',
      total && !kinds.includes('collection') ? el('p', { className: 'note' }, 'Ici, seules vos lectures et vos prêts font avancer les trophées : la collection compte dans vos propres bibliothèques.') : ''));
    if (total && stored && !saved.ceremonie && !revealed) ceremony(saved);
  }

  render();
  if (open && location.hash.includes('id=')) requestAnimationFrame(() => root.querySelector(`[data-id="${CSS.escape(open)}"]`)?.scrollIntoView({ block: 'center' }));
  return subscribe(() => {
    if (root.querySelector('.is-unveiling')) return; // cérémonie en cours
    render();
  });
}
