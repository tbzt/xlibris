// S147 : la Collation et « Ajouter » sur téléphone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('css/tools-phone.css');
const upkeep = read('js/ui/upkeep.js');
const scan = read('js/ui/scan.js');

test('la feuille des deux écrans est chargée et gardée hors ligne', () => {
  assert.match(read('index.html'), /css\/tools-phone\.css/);
  assert.match(read('sw.js'), /'css\/tools-phone\.css'/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b(?!\w*")/i); // couleurs : variables de thème seulement
});

test('« Enregistrer » est abrégé à l\'œil, jamais pour un lecteur d\'écran', () => {
  assert.match(upkeep, /'Enregistrer', el\('span', \{ className: 'label-more' \}, ' et suivant'\)/);
  assert.match(css, /\.label-more \{[^}]*clip-path/);
  assert.doesNotMatch(css, /\.label-more \{[^}]*display: none/);
});

test('le jour d\'arrivée n\'est posé qu\'une fois, quel que soit l\'écran', () => {
  assert.doesNotMatch(scan, /MODE_LABELS|scan-modes/); // S188 : un seul parcours, plus de mode
  assert.match(scan, /phone \? '' : arrival\.node/);
  assert.match(scan, /phone \? arrival\.node : ''/);
});

test('ce qu\'une bibliothèque en consultation cache reste caché', () => {
  for (const name of ['arrival-choice', 'order-entry']) assert.match(css, new RegExp(`\\.${name}:not\\(\\[hidden\\]\\) \\{ display: flex`));
});
