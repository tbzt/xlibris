// La vitrine des trophées (S107, docs/proposition-ressenti-2.md § 2.3) : « #/trophees ». Seuls les trophées obtenus y sont :
// ni médaille grisée, ni nombre de trophées restants. Chaque médaille dit ce qu'elle reconnaît, depuis quand si la date est
// réelle, et une jauge vers le palier suivant (texte lisible sans couleur) ; rien au dernier palier.
//
// Première ouverture : les médailles déjà acquises se découvrent une à une, une seule fois, en moins de quatre secondes ;
// un toucher montre tout ; animations réduites : tout d'un coup.

import { isMagazine } from '../issues.js';
import { MOTIFS } from '../exlibris.js';
import { FAMILIES, LEVEL_NAMES, MEDAL_MOTIFS, TROPHIES, cleanTrophies, nextStep, progress, stepText } from '../trophies.js';
import { getItems, getLibrary, getLibraryReader, getSeriesTotals, getTrophies, getUser, saveTrophies, subscribe } from '../store.js';
import { el } from './dom.js';
import { emptyPlace } from './empty.js';
import { draw } from './plate.js';
import { formatDay } from './view-helpers.js';

const CEREMONY = 3600; // ms, au plus, pour toutes les médailles
const STEP_MAX = 420;
const RINGS = [46, 41.5, 37]; // un filet par palier

/** La médaille : un disque cerné d'un filet par palier, le motif gravé au centre. */
function medal(id, niveau) {
  const shapes = [
    { tag: 'circle', attrs: { cx: 50, cy: 50, r: 47.5, class: 'medal-ground' } },
    ...RINGS.slice(0, niveau).map((r) => ({ tag: 'circle', attrs: { cx: 50, cy: 50, r, class: 'medal-ring' } })),
    { tag: 'path', attrs: { d: MOTIFS[MEDAL_MOTIFS[id]][1], class: 'medal-motif', transform: 'translate(26 26) scale(2)' } },
  ];
  return draw('0 0 100 100', `medal is-level-${niveau}`, shapes);
}

const ORDINAL = ['', 'premier', 'deuxième', 'troisième'];

export function renderTrophies(root) {
  let revealed = false; // cérémonie jouée (ou sautée) dans cette visite

  function card({ id, nom, kind }, { niveau, date }, values, kinds) {
    const step = kinds.includes(kind) ? nextStep(id, values[id] ?? 0, niveau) : null;
    return el('li', { className: 'trophy', 'data-id': id },
      medal(id, niveau),
      el('div', { className: 'trophy-text' },
        el('h3', {}, nom),
        el('p', { className: 'trophy-level' }, LEVEL_NAMES[niveau]),
        el('p', {}, stepText(id, niveau)),
        date ? el('p', { className: 'note' }, `Depuis le ${formatDay(date)}`) : '',
        step ? el('div', { className: 'trophy-gauge' },
          el('progress', { max: step.cible, value: step.valeur, 'aria-hidden': 'true' }),
          el('p', {}, `${step.valeur} sur ${step.cible} pour le ${ORDINAL[step.palier]} palier`)) : ''));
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
  return subscribe(() => {
    if (root.querySelector('.is-unveiling')) return; // cérémonie en cours
    render();
  });
}
