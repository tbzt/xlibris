// S161 : typographie — une échelle courte par style, aucun corps en chiffres hors d'elle ; ni inclinaison, ni pli, ni losange.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const files = readdirSync('css').filter((name) => name.endsWith('.css') && name !== 'fonts.css');
const read = (name) => readFileSync(`css/${name}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)/g, 'url()');

/** Déclarations d'une feuille : { path: sélecteurs ouverts, name, value }. */
function* declarations(text) {
  const path = [];
  for (const [, body, mark] of text.matchAll(/([^{};]*)([{};])/g)) {
    if (mark === '{') path.push(body.trim());
    else {
      const [, name, value] = body.trim().match(/^([\w-]+)\s*:\s*([\s\S]*)$/) ?? [];
      if (name) yield { path: [...path], name, value };
      if (mark === '}') path.pop();
    }
  }
}

// Lettres des objets : elles suivent la taille du dos, de la plaque ou de la carte, pas celle de l'interface.
const OBJECT = /\.(spine|spine-title|spine-artist|spine-volume|plate|tile-plate|cart-spine|culture-node|culture-face|isle-name|isle-cell|ex-sample|frame-empty|stamp|stamp-word)(?![\w-])/;

/** Le corps d'une déclaration font : ce qui précède la barre d'interligne. calc() (ajustement à la largeur) est mis de côté. */
function sizeOf(name, value) {
  let depth = 0;
  let size = value;
  if (name !== 'font-size') {
    for (let index = 0; index < value.length; index += 1) {
      if (value[index] === '(') depth += 1;
      if (value[index] === ')') depth -= 1;
      if (value[index] === '/' && !depth) { size = value.slice(0, index); break; }
    }
  }
  let start = size.indexOf('calc(');
  while (start >= 0) {
    let end = start + 5;
    for (let open = 1; open; end += 1) open += size[end] === '(' ? 1 : size[end] === ')' ? -1 : 0;
    size = size.slice(0, start) + size.slice(end);
    start = size.indexOf('calc(');
  }
  return size;
}

test('Aucun corps écrit en chiffres : tous viennent de l\'échelle', () => {
  const strays = [];
  let checked = 0;
  for (const file of files) {
    for (const { path, name, value } of declarations(read(file))) {
      if (!['font', 'font-size', '--label'].includes(name) || path.includes('@media print') || OBJECT.test(path.at(-1))) continue;
      checked += 1;
      if (/[\d.](rem|em|px|pt)\b/.test(sizeOf(name, value))) strays.push(`${file} ${path.at(-1)} : ${value}`);
    }
  }
  assert.ok(checked > 500, String(checked));
  assert.deepEqual(strays, []);
});

test('Chaque style a une échelle courte, croissante, et tous les crans qu\'il emploie', () => {
  const scales = { base: {}, cabinet: {}, rayonnage: {} };
  for (const [style, file] of [['base', 'base.css'], ['cabinet', 'cabinet.css'], ['rayonnage', 'rayonnage.css']]) {
    for (const { name, value } of declarations(read(file))) if (/^--t-/.test(name)) scales[style][name] = parseFloat(value);
  }
  for (const [style, scale] of Object.entries(scales)) {
    const steps = Object.values(scale);
    assert.ok(steps.length >= 9 && steps.length <= 11, `${style} : ${steps.length}`);
    assert.deepEqual(steps, steps.toSorted((a, b) => a - b), style);
  }
  for (const file of files) {
    for (const { path, value } of declarations(read(file))) {
      for (const [, step] of value.matchAll(/var\((--t-\w+)\)/g)) {
        assert.ok(step in scales[/data-style="cabinet"/.test(path.join(' ')) ? 'cabinet' : 'base'], `${file} ${path.at(-1)} ${step}`);
      }
    }
  }
});

test('Ni papier incliné, ni pli ombré, ni losange', () => {
  for (const name of ['rayonnage.css', 'record-phone.css', 'classique.css']) {
    const text = read(name);
    assert.doesNotMatch(text, /◆/, name);
    for (const { path, name: property, value } of declarations(text)) {
      if (property === 'rotate' && !/proof-caret/.test(path.at(-1))) assert.equal(parseFloat(value) % 90, 0, `${name} ${path.at(-1)}`); // l'accent du correcteur est un signe
      assert.ok(!(property.startsWith('--fold') && /transparent/.test(value)), name);
    }
  }
});

test('Rayonnage : la largeur d\'un dos ne borne pas un groupe de volumes', () => {
  const limits = [...declarations(read('rayonnage.css'))].filter(({ path, name, value }) => name === 'max-width' && parseFloat(value) && /\.shelf-continuous \[data-in\]/.test(path.at(-1)));
  assert.ok(limits.length);
  for (const { path } of limits) assert.match(path.at(-1), /:not\(\.bay\)/);
});
