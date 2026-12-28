// S115, S116 : « Chez vous », le menu en haut à gauche. Aucun écran ne devient inaccessible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyEdit } from '../js/item-edit.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js');
const page = read('js/ui/home-menu.js');
const settings = read('js/ui/settings.js');
const html = read('index.html');

test('chaque écran a un chemin : la barre, le menu, ou une raison dite ici', () => {
  const routes = [...app.slice(app.indexOf('const routes'), app.indexOf('};', app.indexOf('const routes'))).matchAll(/^ {2}'(#\/[a-z-]*)'/gm)].map(([, route]) => route);
  assert.ok(routes.length > 12);
  const elsewhere = { '#/sources': 'Réglages, Avancé' };
  assert.match(settings, /href="#\/sources"/);
  for (const route of routes) {
    assert.ok(html.includes(`href="${route}"`) || page.includes(`'${route}'`) || page.includes(`${route}?ouvrir=`) || elsewhere[route], route);
  }
});

test('S116 : le menu est en haut à gauche, avant la barre ; trois onglets, la Collation est dans le menu (S140)', () => {
  const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
  assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(([, href]) => href), ['#/', '#/scanner', '#/bilan']);
  assert.ok(html.indexOf('id="menu"') > 0 && html.indexOf('id="menu"') < html.indexOf('<nav'));
  assert.match(read('js/ui/collection.js'), /mountMenuButton\(menuButton\)/); // téléphone : l'en-tête y est masqué
});

test('S116 : une description reprise d\'une source, puis retouchée, le dit ; une note à soi reste sans origine', () => {
  const base = { id: 'a', type: 'jdr', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: 'Brume' }, manuel: { notes: 'Texte du site.' }, sources: [{ nom: 'philibert', date: '2026-01-01', champs: ['titre', 'notes'] }] };
  const manual = (item) => item.sources.find(({ nom }) => nom === 'manuel');
  assert.deepEqual(manual(applyEdit(base, { notes: 'Texte du site. Relié.' }, '2026-12-25')).champs, ['notes']);
  assert.equal(manual(applyEdit(base, { notes: 'Texte du site.' }, '2026-12-25')), undefined);
  assert.equal(manual(applyEdit({ ...base, manuel: {}, sources: [] }, { notes: 'À moi' }, '2026-12-25')), undefined);
});

test('chaque lien « ouvrir=… » nomme un réglage qui existe, une seule fois', () => {
  const openable = [...settings.match(/const OPENABLE = \[([^\]]*)\]/)[1].matchAll(/'([a-z]+)'/g)].map(([, id]) => id);
  for (const id of openable) assert.equal(settings.split(`id="${id}"`).length, 2, id);
  const lines = [...page.slice(page.indexOf('const SETTINGS'), page.indexOf('];', page.indexOf('const SETTINGS'))).matchAll(/^ {2}\['([a-z]+)'/gm)].map(([, id]) => id);
  assert.equal(lines.length, 5);
  const linked = ['js/ui/collection.js', 'js/ui/home-menu.js', 'js/ui/inventory.js', 'js/ui/range.js', 'js/ui/record.js'].flatMap((path) => [...read(path).matchAll(/ouvrir=([a-z]+)/g)].map(([, id]) => id));
  for (const id of [...lines, ...linked]) assert.ok(openable.includes(id), id);
});
