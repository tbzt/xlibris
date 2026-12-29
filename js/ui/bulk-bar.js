// Les volumes en main (S28 : la sélection ; S159 : hand.js) et les lieux où les poser : à lire, le dernier florilège, chez quelqu'un. Poser
// vide la main. « Autre… » déplie les autres changements, où l'on garde les volumes en main ; au-dessus, le panneau
// de l'action ouverte, où un geste suffit : un statut, une catégorie, une étiquette se touchent et s'appliquent.
// Chaque changement est annulable (bandeau « Annuler », Ctrl+Z).

import { localDay } from '../day.js';
import { createLayer } from './back-stack.js';
import { BULK_ACTIONS, applyBulk, sharedValue, statusWordsFor, tagCoverage } from '../bulk.js';
import { isAtHome } from '../borrow.js';
import { CATEGORIES, RAYON_LABELS, isMusicType } from '../catalog.js';
import { familyMembers, memberNamed } from '../family.js';
import { genreSuggestions, styleSuggestions } from '../genre.js';
import { hasStyles } from '../media.js';
import { canLend, knownBorrowers } from '../item-edit.js';
import { POSSESSION_LABELS } from '../schema.js';
import { knownPlaces, knownTags } from '../search.js';
import { addToAnthology, newAnthology, removeFromAnthology } from '../anthology.js';
import {
  canEditLibrary, deleteAnthology, deleteItems, getAnthologies, getItems, getLibraries, getLibrary, getPhoto, getUser, newAnthologyId, putItems, restoreItems, saveAnthology, saveReadings,
} from '../store.js';
import { el, icon } from './dom.js';
import { departureForm } from './departure-form.js';
import { createHand } from './hand.js';
import { offerUndo } from './undo.js';
import { plural } from './view-helpers.js';

const today = () => localDay();
const now = () => new Date().toISOString();

// Actions de la ligne, dans l'ordre d'usage ; seul le statut (personnel) reste en consultation.
const ACTIONS = [
  ['statut', 'Statut'],
  ['etiquettes', 'Étiquettes'],
  ['genre', 'Genre'],
  ['styles', 'Styles'], // S118
  ['type', 'Catégorie'],
  ['place', 'Emplacement'],
  ['possession', 'Possession'],
  ['delete', 'Supprimer'],
];
const PLACED = { florilege: 'Florilège', pret: 'Prêter' }; // S159 : lieux qui demandent un mot de plus
const READ_ONLY = ['statut']; // personnel : possible dans une bibliothèque en consultation
const SUGGESTIONS = 12; // genres, emplacements proposés d'un geste

/** Option d'un panneau : pressée quand toute la sélection a déjà cette valeur, « mixed » quand une partie l'a. */
const option = (text, { pressed = false, onclick, className = '' }) => el('button', {
  type: 'button', className: `bulk-option ${className}`.trim(), 'aria-pressed': String(pressed), onclick,
}, text);

/**
 * Crée la barre. getSelected() rend les volumes sélectionnés (collection à jour), getVisible() ceux qu'affichent les
 * filtres ; onSelectAll() prend les affichés, onDone(lieu) vide la main, vers ce lieu ou, sans lui, à leur place. hand : createHand.
 * Retourne { node, hand, refresh, reset, placeAt, drop }.
 */
export function createBulkBar({ getSelected, getVisible, onSelectAll, onDone, hand: handOptions }) {
  const hand = createHand(handOptions);
  const count = el('span', { className: 'bulk-count', role: 'status' });
  const selectAll = el('button', { type: 'button', className: 'link bulk-all', onclick: () => onSelectAll() });
  const places = el('div', { className: 'places', role: 'group', 'aria-label': 'Les poser' });
  const actions = el('div', { className: 'bulk-actions', id: 'bulk-actions', role: 'toolbar', 'aria-label': 'Autres changements', hidden: true });
  const panel = el('div', { className: 'bulk-panel', id: 'bulk-panel', role: 'group', hidden: true });
  const status = el('p', { className: 'bulk-status', role: 'status' });
  const node = el('section', { className: 'bulk-bar', 'aria-label': 'En main', hidden: true },
    panel,
    status,
    actions,
    el('div', { className: 'bulk-line' },
      hand.node,
      el('div', { className: 'bulk-say' }, count, selectAll),
      el('button', { type: 'button', className: 'bulk-close', 'aria-label': 'Tout reposer', title: 'Tout reposer (Échap)', onclick: () => onDone() }, icon('close')),
      places));

  let others = false; // « Autre… » déplié
  let latest = null; // florilège proposé d'un geste : le dernier touché
  /** Les lieux : poser y vide la main. Prêter et un autre florilège demandent un nom. */
  function drawPlaces(selected) {
    const editable = canEditLibrary();
    [latest = null] = getAnthologies();
    const words = statusWordsFor(selected);
    const list = !selected.length ? [] : [
      words && ['pile', words.pile],
      latest && ['dernier', `« ${latest.titre} »`, 'florilège'],
      ['florilege', latest ? 'Autre florilège' : 'Florilège'],
      editable && selected.some(canLend) && ['pret', 'Prêter'],
      ['autre', 'Autre…'],
    ].filter(Boolean);
    const focused = document.activeElement?.dataset?.place;
    places.replaceChildren(...list.map(([key, label, kind]) => el('button', {
      type: 'button', className: 'place', 'data-place': key, onclick: () => drop(key),
      ...(key in PLACED ? { 'aria-expanded': String(open === key), 'aria-controls': 'bulk-panel' } : key === 'autre' ? { 'aria-expanded': String(others), 'aria-controls': 'bulk-actions' } : {}),
    }, el('span', {}, label), kind ? el('small', {}, kind) : '')));
    if (focused) places.querySelector(`[data-place="${focused}"]`)?.focus();
  }
  const placed = (key) => onDone(places.querySelector(`[data-place="${key}"]`)?.getBoundingClientRect() ?? null);
  function drop(key) {
    const selected = getSelected();
    if (!selected.length) return;
    if (key === 'pile') {
      run('statut', 'pile');
      if (!status.textContent) placed(key);
    } else if (key === 'dernier') {
      attempt(() => { if (keepIn(latest, selected.map(({ id }) => id))) placed(key); });
    } else if (key === 'autre') {
      others = !others;
      if (!others || open in PLACED) open = null;
      refresh();
    } else toggle(key);
  }
  function attempt(action) {
    try {
      status.textContent = '';
      action();
    } catch (error) {
      status.textContent = error.message;
    }
  }
  /** Ajoute au florilège, annulable ; false s'ils y sont déjà tous. */
  function keepIn(anthology, ids) {
    const inside = ids.filter((id) => anthology.volumes.includes(id)).length;
    if (inside === ids.length) {
      status.textContent = `${ids.length > 1 ? 'Ils sont déjà tous' : 'Il est déjà'} dans « ${anthology.titre} ».`;
      return false;
    }
    saveAnthology(addToAnthology(anthology, ids, now()));
    offerUndo(`${plural(ids.length - inside, 'volume')} ajouté${ids.length - inside > 1 ? 's' : ''} à « ${anthology.titre} ».`, () => saveAnthology(anthology));
    return true;
  }

  let open = null; // action dont le panneau est ouvert
  let goneOpen = false; // S143 : « Ils sont partis » déplié
  const opener = (action) => node.querySelector(`[data-action="${action}"], [data-place="${action}"]`);
  // S45 : Retour referme le panneau ouvert avant de terminer la sélection.
  const panelLayer = createLayer(() => {
    const action = open;
    open = null;
    status.textContent = '';
    refresh();
    opener(action)?.focus({ preventScroll: true });
  });

  // Hauteur de la barre, pour placer le bandeau « Annuler » au-dessus d'elle (CSS --bulk-height).
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--bulk-height', `${node.hidden ? 0 : node.offsetHeight}px`);
  }).observe(node);

  function toggle(action) {
    open = open === action ? null : action;
    status.textContent = '';
    refresh();
    (open ? panel.querySelector('.bulk-option, button, input') : opener(action))?.focus();
  }

  function refresh() {
    const selected = getSelected();
    const visible = getVisible();
    const visibleIds = new Set(visible.map(({ id }) => id));
    const hidden = selected.filter(({ id }) => !visibleIds.has(id)).length;
    count.textContent = !selected.length ? 'Touchez les volumes à prendre' : `${plural(selected.length, 'volume')} en main${hidden ? ` (dont ${hidden} masqué${hidden > 1 ? 's' : ''} par les filtres)` : ''}`;
    const selectedIds = new Set(selected.map(({ id }) => id));
    selectAll.hidden = visible.every(({ id }) => selectedIds.has(id));
    selectAll.textContent = `Tout (${visible.length.toLocaleString('fr')})`;
    selectAll.setAttribute('aria-label', `Tout prendre : ${plural(visible.length, 'volume')} ${visible.length > 1 ? 'affichés' : 'affiché'}`);

    const allowed = canEditLibrary() ? ACTIONS : ACTIONS.filter(([key]) => READ_ONLY.includes(key));
    const usable = allowed.filter(([key]) => key !== 'statut' || statusWordsFor(selected)); // des disques seuls : pas de statut
    if (!selected.length || (open && !(open in PLACED) && !(others && usable.some(([key]) => key === open)))) open = null;
    drawPlaces(selected);
    actions.hidden = !others || !selected.length;
    const focused = document.activeElement?.dataset?.action;
    actions.replaceChildren(...usable.map(([key, label]) => el('button', {
      type: 'button',
      className: `bulk-action${key === 'delete' ? ' danger' : ''}`,
      'data-action': key,
      'aria-expanded': String(open === key),
      'aria-controls': 'bulk-panel',
      onclick: () => toggle(key),
    }, label)));
    if (focused) actions.querySelector(`[data-action="${focused}"]`)?.focus();

    // Le panneau suit la sélection ; une saisie en cours et le focus sont gardés.
    const typed = panel.querySelector('input')?.value ?? '';
    const focusedOption = panel.contains(document.activeElement) ? document.activeElement.textContent : null;
    panel.hidden = !open || !selected.length;
    panelLayer.sync(!panel.hidden);
    panel.setAttribute('aria-label', open ? PLACED[open] ?? ACTIONS.find(([key]) => key === open)[1] : '');
    panel.replaceChildren(...(open && selected.length ? panelFor(open, selected) : []));
    const input = panel.querySelector('input');
    if (input) input.value = typed;
    if (focusedOption != null) {
      [...panel.querySelectorAll('button, input')].find((candidate) => candidate.textContent === focusedOption && candidate.tagName === 'BUTTON')?.focus();
    }
  }

  /** Applique une action ; close : refermer le panneau ensuite (les étiquettes restent ouvertes pour enchaîner). */
  function run(action, value, { close = true } = {}) {
    try {
      change(getSelected(), action, value);
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    if (close && !status.textContent) open = null;
    refresh();
  }

  function change(selected, action, value) {
    const { changed, unchanged } = applyBulk(selected, action, value, today());
    if (!changed.length) {
      status.textContent = selected.length > 1 ? 'Rien à changer : tous les volumes sont déjà ainsi.' : 'Rien à changer.';
      return;
    }
    status.textContent = '';
    const before = changed.map(({ before: item }) => item);
    const after = changed.map(({ after: item }) => item);
    const lent = action === 'lend' ? ` à ${value.a.trim()}` : '';
    const named = ['genre', 'place', 'tagAdd', 'tagRemove', 'styleAdd', 'styleRemove'].includes(action) && value.trim() ? ` « ${value.trim()} »` : '';
    const undated = action === 'statut' ? after.filter(({ lecture }) => ['lu', 'abandonne'].includes(lecture.statut) && !lecture.fin).length
      : action === 'possession' && value === 'possede' ? after.filter(({ manuel }) => !manuel?.dateAchat).length
        : action === 'possession' && value === 'attendu' ? after.filter(({ commande }) => !commande?.commandeLe).length : 0;
    const text = `${action === 'statut' && value ? statusWordsFor(after)?.[value] ?? BULK_ACTIONS.statut : BULK_ACTIONS[action]}${lent}${named} : ${plural(after.length, 'volume')}${unchanged ? ` (${unchanged} ${lent ? `laissé${unchanged > 1 ? 's' : ''}` : 'déjà à jour'})` : ''}${undated ? `, ${undated === after.length ? '' : `${undated} `}sans date${action === 'possession' ? (value === 'attendu' ? ' de commande' : ' d\'achat') : ''}` : ''}.`;
    if (action === 'statut') {
      saveReadings(after); // lecture personnelle : possible aussi en consultation
      offerUndo(text, () => saveReadings(before));
    } else {
      const maj = new Date().toISOString();
      putItems(after.map((item) => ({ ...item, dates: { ...item.dates, maj } })));
      offerUndo(text, () => putItems(before));
    }
  }

  async function remove(selected) {
    const photos = await Promise.all(selected.map(({ id, manuel }) => (manuel?.photoCouverture ? getPhoto(id) : null)));
    deleteItems(selected.map(({ id }) => id));
    onDone();
    offerUndo(`${plural(selected.length, 'volume')} ${selected.length > 1 ? 'supprimés' : 'supprimé'}.`, () => {
      restoreItems(selected, photos);
    });
  }

  /** Champ libre + bouton, pour une valeur qui n'est pas proposée (nouveau genre, nouvelle étiquette…). */
  function freeEntry(label, placeholder, submitText, onSubmit) {
    const input = el('input', { type: 'text', name: 'value', autocomplete: 'off', placeholder, 'aria-label': label });
    return el('form', {
      className: 'bulk-entry',
      onsubmit: (event) => {
        event.preventDefault();
        const value = input.value.trim();
        if (!value) return;
        input.value = '';
        onSubmit(value);
      },
    }, input, el('button', { type: 'submit' }, submitText));
  }

  function panelFor(action, selected) {
    const all = getItems();
    switch (action) {
      case 'statut': {
        const words = statusWordsFor(selected);
        const shared = sharedValue(selected.filter((item) => !isMusicType(item.type)), (item) => item.lecture?.statut);
        const music = selected.filter((item) => isMusicType(item.type)).length;
        return [
          el('div', { className: 'bulk-options' },
            ...Object.entries(words).map(([value, text]) => option(text, { pressed: shared === value, onclick: () => run('statut', value) })),
            option('Sans statut', { pressed: shared === '', className: 'quiet', onclick: () => run('statut', '') })),
          music ? el('p', { className: 'note' }, music > 1 ? `${music} disques, sans statut, sont laissés tels quels.` : 'Un disque, sans statut, est laissé tel quel.') : '',
        ];
      }
      case 'etiquettes': {
        const tags = tagCoverage(selected, knownTags(all));
        return [
          tags.length ? el('div', { className: 'bulk-options' }, ...tags.map(({ tag, count: carried }) => {
            const every = carried === selected.length;
            const button = option(tag, {
              pressed: every ? true : carried ? 'mixed' : false,
              // Tous l'ont : on la retire ; sinon on l'ajoute à tous.
              onclick: () => run(every ? 'tagRemove' : 'tagAdd', tag, { close: false }),
            });
            if (carried && !every) button.append(el('small', {}, ` ${carried}/${selected.length}`));
            return button;
          })) : '',
          freeEntry('Nouvelle étiquette', 'Nouvelle étiquette…', 'Ajouter', (value) => run('tagAdd', value, { close: false })),
          el('p', { className: 'note' }, tags.length ? 'Toucher une étiquette l\'ajoute à tous ; cochée, la toucher la retire de tous.' : 'Plusieurs étiquettes : séparées par des virgules.'),
        ];
      }
      case 'genre': {
        const music = selected.every(({ type }) => isMusicType(type));
        const shared = sharedValue(selected, (item) => item.meta.genre);
        const genres = genreSuggestions(all, music ? 'album' : 'livre').slice(0, SUGGESTIONS);
        return [
          el('div', { className: 'bulk-options' },
            ...genres.map((genre) => option(genre, { pressed: shared === genre, onclick: () => run('genre', genre) })),
            selected.some((item) => item.meta.genre) ? option('Retirer le genre', { className: 'quiet', onclick: () => run('genre', '') }) : ''),
          freeEntry('Autre genre', 'Autre genre…', 'Appliquer', (value) => run('genre', value)),
        ];
      }
      case 'styles': {
        const fit = selected.filter(({ type }) => hasStyles(type));
        if (!fit.length) return [el('p', { className: 'note' }, 'Les styles valent pour les livres, les bandes dessinées, les jeux de rôle et les disques.')];
        const known = [...new Set(fit.map(({ type }) => type))].flatMap((type) => styleSuggestions(all, type).slice(0, SUGGESTIONS));
        const styles = tagCoverage(fit.map(({ meta }) => ({ etiquettes: meta.styles })), [...new Set(known)]);
        const others = selected.length - fit.length;
        return [
          el('div', { className: 'bulk-options' }, ...styles.map(({ tag, count: carried }) => {
            const every = carried === fit.length;
            const button = option(tag, { pressed: every ? true : carried ? 'mixed' : false, onclick: () => run(every ? 'styleRemove' : 'styleAdd', tag, { close: false }) });
            if (carried && !every) button.append(el('small', {}, ` ${carried}/${fit.length}`));
            return button;
          })),
          freeEntry('Autre style', 'Autre style…', 'Ajouter', (value) => run('styleAdd', value, { close: false })),
          el('p', { className: 'note' }, `Toucher un style l'ajoute à tous ; coché, le toucher le retire de tous.${others ? ` ${plural(others, 'volume')} sans styles (film, jeu) : laissé${others > 1 ? 's' : ''} tel${others > 1 ? 's' : ''} quel${others > 1 ? 's' : ''}.` : ''}`),
        ];
      }
      case 'type': {
        const shared = sharedValue(selected, (item) => item.type);
        return [
          el('div', { className: 'bulk-rayons' }, ...Object.entries(RAYON_LABELS).map(([rayon, label]) => el('div', { className: 'bulk-rayon' },
            el('span', { className: 'kicker' }, label),
            el('div', { className: 'bulk-options' }, ...Object.entries(CATEGORIES).filter(([, category]) => category.rayon === rayon)
              .map(([key, category]) => option(category.label, { pressed: shared === key, onclick: () => run('type', key) })))))),
          el('p', { className: 'note' }, 'Un support absent du nouveau rayon est remplacé par celui du rayon.'),
        ];
      }
      case 'place': {
        const shared = sharedValue(selected, (item) => item.manuel?.emplacement);
        const places = knownPlaces(all).slice(0, SUGGESTIONS);
        return [
          places.length || selected.some((item) => item.manuel?.emplacement) ? el('div', { className: 'bulk-options' },
            ...places.map((place) => option(place, { pressed: shared === place, onclick: () => run('place', place) })),
            selected.some((item) => item.manuel?.emplacement) ? option('Retirer l\'emplacement', { className: 'quiet', onclick: () => run('place', '') }) : '') : '',
          freeEntry('Nouvel emplacement', 'Salon, étagère 2…', 'Appliquer', (value) => run('place', value)),
        ];
      }
      case 'possession': {
        const shared = sharedValue(selected, (item) => item.possession);
        const atHome = selected.filter(isAtHome).length; // S29 : emprunts rendus d'un geste
        return [
          el('div', { className: 'bulk-options' }, ...Object.entries(POSSESSION_LABELS)
            .map(([value, text]) => option(text, { pressed: shared === value, onclick: () => run('possession', value) })),
            atHome ? option(`Rendus aujourd'hui (${atHome})`, { className: 'quiet', onclick: () => run('giveBack', '') }) : ''),
          el('p', { className: 'note' }, `${selected.length > 1 ? '« Possédé » et « Attendu » : sans date d\'achat ni de commande, à saisir dans la fiche si vous la connaissez' : 'Passer en « Possédé » note l\'achat du jour ; « Attendu » : commandé ce jour'} ; « Emprunté » : à la médiathèque, à rendre dans trois semaines. Un volume attendu passé en « Possédé » est arrivé.`),
        ];
      }
      case 'florilege': {
        const ids = selected.map(({ id }) => id);
        const known = getAnthologies();
        return [
          known.length ? el('div', { className: 'bulk-options' }, ...known.map((anthology) => {
            const inside = ids.filter((id) => anthology.volumes.includes(id)).length;
            const every = inside === ids.length;
            return option(anthology.titre, {
              pressed: every ? true : inside ? 'mixed' : false,
              onclick: () => attempt(() => {
                if (!every) { if (keepIn(anthology, ids)) placed('florilege'); return; }
                saveAnthology(removeFromAnthology(anthology, ids, now()));
                offerUndo(`Retiré de « ${anthology.titre} ».`, () => saveAnthology(anthology));
                refresh();
              }),
            });
          })) : el('p', { className: 'note' }, 'Un florilège réunit des volumes de tous rayons, dans l\'ordre et avec les mots que vous choisissez.'),
          freeEntry('Nouveau florilège', 'Pour découvrir le jeu de rôle…', 'Créer', (value) => attempt(() => {
            const anthology = { ...newAnthology(getLibrary().id, value, ids, now()), id: newAnthologyId() };
            saveAnthology(anthology);
            offerUndo(`Florilège « ${anthology.titre} » créé, ${plural(ids.length, 'volume')}.`, () => deleteAnthology(anthology.id));
            placed('florilege');
          })),
          known.length ? el('p', {}, el('a', { href: '#/florileges' }, 'Voir les florilèges')) : '',
        ];
      }
      case 'pret': { // S159 : le même prêt pour tous, d'aujourd'hui
        const able = selected.filter(canLend).length;
        const members = familyMembers(getLibraries(), getUser()?.uid);
        const names = [...new Set([...knownBorrowers(all), ...members.map(({ nom, email }) => nom || email)])].slice(0, SUGGESTIONS);
        const give = (a) => {
          run('lend', { a, member: memberNamed(members, a) });
          if (!status.textContent) placed('pret');
        };
        const kept = selected.length - able;
        return [
          names.length ? el('div', { className: 'bulk-options' }, ...names.map((name) => option(name, { onclick: () => give(name) }))) : '',
          freeEntry('Prêter à', 'Prêter à…', 'Prêter', give),
          el('p', { className: 'note' }, `Prêt daté d'aujourd'hui.${kept ? ` ${plural(kept, 'volume')} ${kept > 1 ? 'restent' : 'reste'} : déjà prêté${kept > 1 ? 's' : ''}, numérique${kept > 1 ? 's' : ''} ou pas à vous.` : ''}`),
        ];
      }
      case 'delete':
        return [
          el('p', { className: 'bulk-question' }, `Supprimer ${selected.length > 1 ? `ces ${plural(selected.length, 'volume')}` : 'ce volume'}, avec photo et lecture ? Annulation possible quelques secondes.`),
          el('div', { className: 'bulk-options' },
            el('button', { type: 'button', className: 'danger', onclick: () => remove(selected) }, `Supprimer ${plural(selected.length, 'volume')}`),
            el('button', { type: 'button', onclick: () => toggle('delete') }, 'Garder')),
          // S143 : partis plutôt que supprimés ; seuls des volumes possédés peuvent partir.
          selected.every(({ possession }) => possession === 'possede') ? el('details', { className: 'bulk-gone', open: goneOpen, ontoggle: (event) => { if (event.target.isConnected) goneOpen = event.target.open; } }, el('summary', {}, selected.length > 1 ? 'Ils sont partis (donnés, vendus, perdus)…' : 'Il est parti (donné, vendu, perdu)…'),
            departureForm(selected, { onDone: () => { goneOpen = false; onDone(); }, onCancel: () => { goneOpen = false; toggle('delete'); } })) : '',
        ];
      default:
        return [];
    }
  }

  // Échap : referme le panneau ; sans panneau, la collection referme la sélection.
  node.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    toggle(open);
  });

  return {
    node,
    hand,
    /** Lieu sous le doigt (x, y), marqué ; null ailleurs. */
    placeAt(x, y) {
      const target = document.elementFromPoint(x, y)?.closest('.place') ?? null;
      for (const button of places.children) button.classList.toggle('is-aimed', button === target);
      return target?.dataset.place ?? null;
    },
    drop,
    refresh,
    /** Referme le panneau (sortie de la sélection). */
    reset: () => {
      open = null;
      others = false;
      status.textContent = '';
      panelLayer.sync(false);
    },
  };
}
