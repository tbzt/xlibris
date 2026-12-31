// Menu rapide d'un dos ou d'une couverture (S23) : clic droit ou touche Menu (Maj+F10) sur ordinateur.
// Appui maintenu (S28, collection.js) : le volume est coché et ce menu s'ouvre aussi ; choisir une entrée n'agit que
// sur ce volume, toucher d'autres volumes les ajoute à la sélection.
// Statut de lecture (annulable), PDF, fiche. Flèches pour se déplacer, Échap pour fermer.

import { titleWithTome } from '../issues.js';
import { localDay } from '../day.js';
import { statusChoicesFor } from '../catalog.js';
import { setReadingStatus } from '../reading.js';
import { canEditLibrary, getItems, getLibraryReader, saveItem, saveReading } from '../store.js';
import { giveBackBorrowed, isAtHome } from '../borrow.js';
import { campaignMembers, isAwaited, receiveOrder } from '../orders.js';
import { createLayer } from './back-stack.js';
import { el } from './dom.js';
import { offerUndo } from './undo.js';

const today = () => localDay();
const MARGIN = 8; // px, écart minimal au bord de l'écran

let open = null; // { menu, anchor, cleanup }
// S45 : Retour (geste du téléphone) ferme le menu, comme Échap.
const menuLayer = createLayer(() => closeQuickMenu({ restoreFocus: true }));

export function closeQuickMenu({ restoreFocus = false } = {}) {
  if (!open) return;
  const { menu, anchor, cleanup } = open;
  open = null;
  menuLayer.sync(false);
  cleanup();
  menu.remove();
  if (restoreFocus) focusAnchor(anchor);
}

/** Rend le focus au dos ; l'étagère a pu être redessinée (statut changé) : on le retrouve par son identifiant. */
function focusAnchor(anchor) {
  const { id } = anchor.dataset;
  const target = anchor.isConnected ? anchor : document.querySelector(`.spine[data-id="${CSS.escape(id)}"], .tile[data-id="${CSS.escape(id)}"]`);
  target?.focus();
}

/**
 * Ouvre le menu près de anchor. onOpenRecord(id) ouvre la fiche ; onChoose() est appelé avant toute entrée choisie ;
 * hint : ligne d'aide sous les entrées (appui maintenu : « touchez d'autres volumes… », S28).
 */
export function openQuickMenu(anchor, item, { onOpenRecord, onChoose = () => {}, hint = '' }) {
  closeQuickMenu();
  const { meta, pdf, lecture } = item;
  const current = lecture?.statut ?? null;
  const done = (action) => () => {
    closeQuickMenu();
    onChoose();
    action();
    focusAnchor(anchor);
  };
  const entries = [];
  // Commande (S57) : arrivée d'un geste, annulable ; pour plusieurs objets à la fois, la fiche.
  if (isAwaited(item) && canEditLibrary()) {
    entries.push(el('button', {
      type: 'button',
      role: 'menuitem',
      onclick: done(() => {
        saveItem(receiveOrder(item, today(), { alone: campaignMembers(getItems(), item).length < 2 }));
        offerUndo(`${meta.titre} : arrivé, dans la bibliothèque.`, () => saveItem(item));
      }),
    }, 'C\'est arrivé'));
  }
  const statuses = statusChoicesFor(item); // S27 : à lire, à voir, à jouer ; rien pour la musique
  if (statuses) {
    for (const [value, label] of Object.entries(statuses)) {
      entries.push(el('button', {
        type: 'button',
        role: 'menuitemradio',
        'aria-checked': String(current === value),
        onclick: done(() => {
          const reader = getLibraryReader(); // S61
          const next = setReadingStatus(item, current === value ? null : value, today());
          saveReading(next);
          offerUndo(current === value ? `${meta.titre} : statut « ${label} » retiré.` : `${meta.titre} : ${label.toLowerCase()}${['lu', 'abandonne'].includes(value) && !next.lecture.fin ? ', sans date' : ''}${reader.id ? ` (${reader.nom})` : ''}.`, () => saveReading(item));
        }),
      }, label));
    }
  }
  // Emprunt chez soi (S29) : rendu d'un geste, annulable.
  if (isAtHome(item) && canEditLibrary()) {
    entries.push(el('button', {
      type: 'button',
      role: 'menuitem',
      onclick: done(() => {
        saveItem(giveBackBorrowed(item, today()));
        offerUndo(`${meta.titre} : rendu à « ${item.emprunt.lieu} ».`, () => saveItem(item));
      }),
    }, 'Rendu à la médiathèque'));
  }
  if (pdf?.lien) {
    entries.push(el('a', { role: 'menuitem', href: pdf.lien, target: '_blank', rel: 'noopener noreferrer', onclick: () => { closeQuickMenu(); onChoose(); } }, 'Ouvrir le PDF'));
  }
  entries.push(el('button', { type: 'button', role: 'menuitem', onclick: done(() => onOpenRecord(item.id)) }, 'Ouvrir la fiche'));

  const title = titleWithTome(meta, item.type);
  const menu = el('div', { className: 'quick-menu', role: 'menu', 'aria-label': title },
    el('p', { className: 'quick-menu-title', 'aria-hidden': 'true' }, title),
    ...entries,
    hint ? el('p', { className: 'quick-menu-hint' }, hint) : '');
  document.body.append(menu);
  place(menu, anchor);

  const onKey = (event) => {
    const index = entries.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      closeQuickMenu({ restoreFocus: true });
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      entries[(index + step + entries.length) % entries.length].focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      entries[event.key === 'Home' ? 0 : entries.length - 1].focus();
    } else if (event.key === 'Tab') {
      closeQuickMenu();
    }
  };
  const onOutside = (event) => {
    if (!menu.contains(event.target)) closeQuickMenu();
  };
  const onScroll = () => closeQuickMenu();
  menu.addEventListener('keydown', onKey);
  // Différé : le geste qui ouvre le menu ne doit pas le refermer aussitôt.
  const timer = setTimeout(() => document.addEventListener('pointerdown', onOutside, true));
  window.addEventListener('scroll', onScroll, { passive: true, once: true });
  window.addEventListener('resize', onScroll, { once: true });
  open = {
    menu,
    anchor,
    cleanup: () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', onOutside, true);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    },
  };
  menuLayer.sync(true);
  (entries.find((entry) => entry.getAttribute('aria-checked') === 'true') ?? entries[0]).focus();
}

/** Au-dessus du dos s'il y a la place, sinon en dessous ; toujours dans l'écran. */
function place(menu, anchor) {
  const rect = anchor.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = menu;
  const left = Math.min(Math.max(MARGIN, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - MARGIN);
  const above = rect.top - height - MARGIN;
  const top = above >= MARGIN ? above : Math.min(rect.bottom + MARGIN, window.innerHeight - height - MARGIN);
  Object.assign(menu.style, { left: `${Math.round(left)}px`, top: `${Math.round(Math.max(MARGIN, top))}px` });
}
