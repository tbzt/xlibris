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
}

export function mountThemePicker(root) {
  root.append(...Object.entries(THEME_LABELS).map(([theme, label]) => el('button', {
    type: 'button',
    className: 'theme-dot',
    title: label,
    'aria-label': `Thème ${label.toLowerCase()}`,
    'data-pick-theme': theme,
    onclick: async () => {
      await saveSettings({ ...getSettings(), theme });
      applyTheme();
    },
  })));
}
