// Démarrage et navigation par fragment d'URL (compatible GitHub Pages).

import { renderSettings } from './ui/settings.js';
import { renderShelf } from './ui/shelf.js';
import { applyTheme, mountThemePicker } from './ui/theme-picker.js';

const routes = {
  '#/': { title: 'Collection', render: renderShelf },
  '#/reglages': { title: 'Réglages', render: renderSettings },
};

const view = document.getElementById('view');

function navigate({ moveFocus = true } = {}) {
  const hash = Object.hasOwn(routes, location.hash) ? location.hash : '#/';
  const route = routes[hash];
  document.title = `${route.title} — Bibliothèque`;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.getAttribute('href') === hash) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  view.onkeydown = null; // raccourcis posés par la vue précédente
  route.render(view);
  if (moveFocus) {
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

window.addEventListener('hashchange', () => navigate());
mountThemePicker(document.getElementById('themes'));
applyTheme();
navigate({ moveFocus: false });
