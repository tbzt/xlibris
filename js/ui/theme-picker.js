import { getSettings, saveSettings } from '../store.js';
import { el } from './dom.js';

const THEME_LABELS = { velin: 'Vélin', acajou: 'Acajou', nuit: 'Nuit' };

/** Applique le thème enregistré à la page et au sélecteur. */
export function applyTheme() {
  const { theme } = getSettings();
  document.documentElement.dataset.theme = theme;
  for (const button of document.querySelectorAll('[data-pick-theme]')) {
    button.setAttribute('aria-pressed', String(button.dataset.pickTheme === theme));
  }
  // Barre d'état du téléphone (application installée) : couleur de fond du thème, lue dans css/themes.css.
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && background) meta.content = background;
}

/** Choix du thème (Réglages, S20) : pastille de couleur et nom de chaque thème. */
export function mountThemePicker(root) {
  root.append(...Object.entries(THEME_LABELS).map(([theme, label]) => el('button', {
    type: 'button',
    className: 'theme-option',
    'data-pick-theme': theme,
    onclick: () => saveSettings({ ...getSettings(), theme }), // le store appelle applyTheme via app.js
  }, label)));
  applyTheme();
}
