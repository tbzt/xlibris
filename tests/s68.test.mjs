// S68 : styles Classique, Bibliothèque et Cabinet.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { AMBIANCES, SALLES, SPINE_INK, STYLE_LABELS, contrast, facesOf, heroOf, intoSalles, onTable, salleOf, themeOf, toCloth } from '../js/style.js';
import { CATEGORIES } from '../js/catalog.js';
import { repeatsRayon } from '../js/folding.js';

const css = async (name) => readFile(new URL(`../css/${name}.css`, import.meta.url), 'utf8');
const book = (id, extra = {}) => ({ id, type: 'livre', possession: 'possede', meta: { titre: id, couvertureUrl: 'x', ...extra.meta }, dates: { ajout: extra.ajout ?? '2026-01-01' }, lecture: { statut: extra.statut ?? null } });

test('Styles : chacun garde sa propre ambiance, le Classique garde ses trois thèmes', () => {
  const settings = { style: 'classique', theme: 'acajou', rayonnageAmbiance: 'rayonnage', cabinetAmbiance: 'cabinet-clair' };
  assert.equal(themeOf(settings), 'acajou');
  assert.equal(themeOf({ ...settings, style: 'cabinet' }), 'cabinet-clair');
  assert.equal(themeOf({ ...settings, style: 'rayonnage' }), 'rayonnage');
  assert.deepEqual(Object.keys(AMBIANCES), Object.keys(STYLE_LABELS));
  assert.deepEqual(Object.keys(AMBIANCES.classique.labels), ['velin', 'acajou', 'nuit']);
});

test('Salles : toutes les catégories en ont une ; les BD sortent des Livres, dans l\'ordre du parcours', () => {
  for (const type of Object.keys(CATEGORIES)) assert.ok(SALLES[salleOf(type)], type);
  const groups = [{ name: 'Romans', rayon: 'Livres', items: [{ type: 'livre' }] }, { name: 'Mangas', rayon: 'Livres', items: [{ type: 'manga' }] },
    { name: 'Films', rayon: 'Films', items: [{ type: 'film' }] }, { name: 'Jeux de rôle', rayon: 'Ludothèque', items: [{ type: 'jdr' }] }];
  const salles = intoSalles(groups);
  assert.deepEqual(salles.map(({ rayon }) => rayon), ['Livres', 'Bandes dessinées', 'Jeux de rôle', 'Films']);
  assert.equal(groups[1].rayon, 'Livres', 'le rangement reçu n\'est pas modifié');
  assert.ok(repeatsRayon([salles[1]]), 'seule catégorie d\'une salle : pas de second titre');
});

test('Grande couverture : lecture en cours, sinon dernier arrivé ; jamais sans image ni en wishlist', () => {
  const items = [book('a', { ajout: '2026-03-01' }), book('b', { statut: 'en_cours' }), book('c', { ajout: '2026-05-01', meta: { couvertureUrl: null } })];
  assert.equal(heroOf(items).id, 'b');
  assert.equal(heroOf([items[0], items[2]]).id, 'a');
  assert.equal(heroOf([{ ...items[0], possession: 'wishlist' }]), null);
});

test('Sur la table : couvertures en cours et haut de la pile, comptes entiers', () => {
  const pile = Array.from({ length: 8 }, (_, index) => book(`p${index}`, { statut: 'pile', ajout: `2026-02-0${index + 1}` }));
  const table = onTable([...pile, book('c', { statut: 'en_cours' }), { ...book('w', { statut: 'pile' }), possession: 'wishlist' }]);
  assert.deepEqual(table.pile.map(({ id }) => id), ['p7', 'p6', 'p5', 'p4', 'p3']);
  assert.deepEqual([table.covers.length, table.current, table.waiting], [1, 1, 8]);
});

test('Volumes de face : le premier d\'une série, jamais deux de suite, jamais sans couverture', () => {
  const serie = (id, tome) => book(id, { meta: { serie: 'S', tome } });
  const items = [serie('s1', '1'), serie('s2', '2'), serie('s3', '3'), book('x', { meta: { couvertureUrl: null } }), ...'abcdefgh'.split('').map((id) => book(id))];
  const faces = facesOf(items);
  assert.ok(faces.has('s1') && !faces.has('s2') && !faces.has('x'));
  items.forEach((item, index) => assert.ok(!(faces.has(item.id) && faces.has(items[index + 1]?.id)), item.id));
  assert.ok(faces.size >= 3 && faces.size <= 4);
});

test('Toile des dos : plus vive que le cuir, titre lisible', () => {
  for (const leather of ['#6B2737', '#2F4A3A', '#23344F', '#7E5F27', '#474C55', '#101010', '#4B2C45']) {
    const cloth = toCloth(leather);
    assert.ok(contrast(cloth, SPINE_INK) >= 4.5, `${leather} → ${cloth}`);
  }
  assert.equal(toCloth('var(--leather-2)'), 'var(--leather-2)');
});

test('Contrastes des salles et des cadres : 4,5:1 au moins dans chaque ambiance', async () => {
  const themes = await css('themes');
  const read = (selector) => Object.fromEntries([...(themes.split(`${selector} {`)[1]?.split('}')[0] ?? '').matchAll(/(--[\w-]+): (#[\dA-Fa-f]{6})/g)].map(([, name, value]) => [name, value]));
  for (const [base, names] of [[':root[data-theme^="cabinet"]', ['cabinet', 'cabinet-clair', 'cabinet-nuit']], [':root[data-theme^="rayonnage"]', ['rayonnage', 'rayonnage-nuit']]]) {
    for (const name of names) {
      const t = { ...read(base), ...read(`:root[data-theme="${name}"]`) };
      const pairs = [['--ink', '--bg'], ['--muted', '--bg'], ['--ink', '--card'], ['--muted', '--card'], ['--accent', '--bg'], ['--chrome-ink', '--chrome'], ['--chrome-muted', '--chrome'],
        ...(t['--livres'] ? [...Object.keys(SALLES), 'neutre'].flatMap((salle) => [[`--${salle}-ink`, `--${salle}`], [`--${salle}-soft`, `--${salle}`]]).concat([['--signal-ink', '--signal'], ['--scan-ink', '--scan'], ['--scan-soft', '--scan'], ['--scan-ink', '--scan-field'], ['--scan-soft', '--scan-field']])
          : [['--case-ink', '--case'], ['--case-soft', '--case'], ['--case-soft', '--niche'], ['--niche', '--tag']])];
      for (const [ink, ground] of pairs) assert.ok(contrast(t[ink], t[ground]) >= 4.5, `${name} : ${ink} sur ${ground} = ${contrast(t[ink], t[ground]).toFixed(2)}`);
    }
  }
  for (const [, cloth] of themes.split('[data-style="rayonnage"]) {')[1].split('}')[0].matchAll(/--leather-\d: (#[\dA-F]{6})/g)) assert.ok(contrast(cloth, SPINE_INK) >= 4.5, cloth);
});

test('Styles : aucune règle ne sort de son style, aucune couleur hors de themes.css', async () => {
  for (const style of ['cabinet', 'rayonnage', 'classique']) {
    const text = (await css(style)).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(text, /#[\da-f]{3,8}\b(?!["\w-])(?=[;\s,)])/i);
    const stack = []; // sélecteurs ouverts : le premier qui n'est pas une condition (@media…) doit nommer le style
    for (const [, head, mark] of text.matchAll(/([^{};]*)([{};])/g)) {
      if (mark === '}') stack.pop();
      if (mark !== '{') continue;
      const selector = head.trim();
      if (!selector.startsWith('@') && stack.every((open) => open.startsWith('@'))) assert.match(selector, new RegExp(`data-style="${style}"`), selector);
      stack.push(selector);
    }
    assert.equal(stack.length, 0, style);
  }
});
