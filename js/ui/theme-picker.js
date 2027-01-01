import { AMBIANCES, STYLE_LABELS, themeOf } from '../style.js';
import { getSettings, saveSettings } from '../store.js';
import { el } from './dom.js';

let mounted = null; // sélecteur des Réglages, quand il est affiché

/** Applique le style et l'ambiance enregistrés à la page et au sélecteur. */
export function applyTheme() {
  const settings = getSettings();
  const root = document.documentElement;
  const theme = themeOf(settings);
  root.dataset.style = settings.style;
  root.dataset.theme = theme;
  if (mounted?.isConnected) fill(mounted, settings);
  // Barre d'état du téléphone (application installée) : couleur du haut de la page, lue dans css/themes.css.
  const styles = getComputedStyle(root);
  const color = (styles.getPropertyValue('--chrome').trim() || styles.getPropertyValue('--bg').trim());
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && color) meta.content = color;
}

/** Les boutons restent en place (le focus aussi) ; seules les ambiances changent avec le style. */
function fill(root, settings) {
  for (const button of root.querySelectorAll('[data-pick-style]')) button.setAttribute('aria-pressed', String(button.dataset.pickStyle === settings.style));
  const list = root.querySelector('#ambiance-choices');
  if (list.dataset.style !== settings.style) {
    const { setting, labels } = AMBIANCES[settings.style];
    list.dataset.style = settings.style;
    list.replaceChildren(...Object.entries(labels).map(([theme, label]) => el('button', {
      type: 'button', className: 'theme-option', 'data-pick-theme': theme, onclick: () => saveSettings({ ...getSettings(), [setting]: theme, clarte: 'choisie' }), // le store appelle applyTheme via app.js
    }, label)));
  }
  root.querySelector('#follow-device').checked = settings.clarte === 'appareil';
  for (const button of list.children) button.setAttribute('aria-pressed', String(button.dataset.pickTheme === themeOf(settings)));
}

/** Petit dessin de chaque style : on choisit une allure, pas un mot. Décoratif, le nom est écrit. */
const preview = () => el('span', { className: 'style-preview', 'aria-hidden': 'true' }, ...Array.from({ length: 5 }, () => el('i')));

/** Choix du style, puis de son ambiance (Réglages, S20 ; styles, S68). */
export function mountThemePicker(root) {
  root.replaceChildren(
    el('div', { className: 'style-choices', role: 'group', 'aria-label': 'Style' }, ...Object.entries(STYLE_LABELS).map(([style, label]) => el('button', {
      type: 'button', className: 'style-option', 'data-pick-style': style, onclick: () => saveSettings({ ...getSettings(), style }),
    }, preview(), label))),
    el('div', { id: 'ambiance-choices', className: 'choices segmented', role: 'group', 'aria-label': 'Ambiance' }),
    el('div', { className: 'checks' }, el('div', { className: 'check' },
      el('input', { type: 'checkbox', id: 'follow-device', onchange: ({ target }) => saveSettings({ ...getSettings(), clarte: target.checked ? 'appareil' : 'choisie' }) }),
      el('label', { htmlFor: 'follow-device' }, 'Suivre le clair et le sombre de l\'appareil'))));
  mounted = root;
  applyTheme();
}
