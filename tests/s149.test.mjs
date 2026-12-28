// S149 : Colophon, Séries, Florilèges, Récit de l'année et Gammes sur téléphone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('css/pages-phone.css');

test('la feuille est chargée en dernier, et gardée hors ligne', () => {
  const page = read('index.html');
  assert.ok(page.indexOf('css/pages-phone.css') > page.indexOf('css/tools-wide.css'));
  assert.match(read('sw.js'), /'css\/pages-phone\.css'/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b(?!\w*")/i); // couleurs : variables de thème seulement
});

test('tout tient dans la règle du téléphone', () => {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  assert.match(body, /^@media \(max-width: 40rem\) \{/);
  assert.equal(body.match(/@media/g).length, 1);
});

test('le titre du Colophon, porté par ses onglets, reste lu', () => {
  assert.match(css, /& > h1 \{[^}]*clip-path/);
  assert.doesNotMatch(css, /& > h1 \{[^}]*display: none/);
});

test('une série longue passe à la ligne au lieu d\'être coupée', () => {
  assert.match(css, /\.series-shelves \.series-strip \{ flex-wrap: wrap; overflow: visible; \}/);
  assert.match(read('js/ui/series-album.js'), /> LONG && 'is-long'/);
});

test('les florilèges suivent les deux largeurs, et cessent d\'écouter en partant', () => {
  const code = read('js/ui/anthologies.js');
  assert.match(code, /const screens = \[wideScreen, phoneScreen\]/);
  assert.match(code, /for \(const screen of screens\) screen\.removeEventListener\('change', recompose\)/);
});
