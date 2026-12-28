// S137 : le catalogue du Classique, les marques de l'Entretien, la vue propre à un style.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { detailsOf, headOf, leavesOf, letterOf, whereabouts } from '../js/notice.js';
import { toLeather } from '../js/cover-color.js';
import { markOf } from '../js/question.js';
import { DARK_INK, SPINE_INK, contrast, spineCloth, viewOf, withView } from '../js/style.js';

const book = (titre, auteur, extra = {}) => ({ id: titre, type: 'livre', possession: 'possede', meta: { titre, auteurs: auteur ? [auteur] : [], editeur: 'Éd', annee: 2000, ...extra.meta }, ids: {}, ...extra.item });

test('Catalogue : rangé au nom de famille, particule comprise ; sans auteur, au titre sans son article', () => {
  assert.deepEqual(headOf(book('Terremer', 'Ursula K. Le Guin')), { prenom: 'Ursula K.', famille: 'Le Guin' });
  assert.equal(letterOf(book('La Zone', null)), 'Z');
  assert.equal(letterOf(book('1984', null)), '#');
  assert.equal(letterOf(book('x', 'Émile Zola')), 'Z');
  assert.equal(letterOf(book('x', 'Élise É')), 'E');
  assert.equal(headOf({ ...book('Kid A', 'Pink Floyd'), type: 'album' }).famille, 'Pink Floyd');
});

test('Feuillets : tous les volumes une fois, lettre annoncée une fois, auteur répété seulement en tête de feuillet', () => {
  const items = Array.from({ length: 50 }, (_, index) => book(`T${index}`, index < 30 ? 'Ann Abel' : 'Zoé Zed', { meta: { couvertureUrl: index % 2 ? 'x' : null } }));
  const leaves = leavesOf(items);
  const notices = leaves.flatMap((leaf) => leaf.notices);
  assert.equal(new Set(notices.map(({ item }) => item.id)).size, 50);
  assert.deepEqual(notices.map(({ rang }) => rang), Array.from({ length: 50 }, (_, index) => index + 1));
  assert.deepEqual(notices.filter(({ lettre }) => lettre).map(({ lettre }) => lettre), ['A', 'Z']);
  for (const leaf of leaves) assert.ok(leaf.notices[0].tete, 'la première notice d\'un feuillet nomme son auteur');
  assert.ok(leaves.every(({ notices: { length } }) => length >= 9), 'pas de feuillet presque vide');
  assert.equal(leavesOf([book('Seul', 'A B')])[0].planche, null, 'sans couverture, pas de planche');
});

test('Notice : tome, traducteur, éditeur, année ; où est le volume', () => {
  const item = book('N', 'W G', { meta: { tome: '2', contributions: [{ nom: 'Jean Bonnefoy', role: 'traducteur' }] }, item: { prets: [{ a: 'Julien', depuis: '2026-01-01', rendu: null }] } });
  assert.deepEqual(detailsOf(item), ['t.\u00a02', 'trad. Jean Bonnefoy', 'Éd', '2000']);
  assert.equal(whereabouts(item), 'Chez Julien');
  assert.equal(whereabouts({ ...item, prets: [], lecture: { statut: 'pile' } }), 'À lire');
  assert.equal(whereabouts({ ...item, prets: [], lecture: { statut: 'lu' } }), '');
});

test('Marques : le désaccord cite ses deux valeurs, le manque son champ, une valeur trouvée sa source', () => {
  const conflict = book('C', 'W G', { meta: { annee: 1988 }, item: { sources: [{ nom: 'bnf', champs: ['annee'] }], preuves: { annee: [{ source: 'bnf', valeur: 1988 }, { source: 'sudoc', valeur: 1992 }] } } });
  const mark = markOf({ item: conflict, lignes: [{ sorte: 'desaccord', conflict: { field: 'annee' } }] }, (name) => ({ bnf: 'BnF', sudoc: 'Sudoc' }[name]));
  assert.deepEqual(mark, { signet: 'année\u00a0?', marge: '1988 ou 1992\u00a0?', detail: 'BnF et Sudoc diffèrent', field: 'annee', faux: true });
  const empty = book('D', null);
  assert.deepEqual([markOf({ item: empty, champs: ['auteurs'] }).signet, markOf({ item: empty, champs: ['auteurs'] }).faux], ['auteur', false]);
  const found = markOf({ item: empty, lignes: [{ sorte: 'trouve', field: 'genre', value: 'Roman', sources: ['bnf'] }] });
  assert.deepEqual([found.marge, found.detail, found.faux], ['Roman', 'genre, d\'après bnf', false]);
  assert.equal(markOf({ item: empty, versions: true }).signet, '2 versions');
  assert.ok(markOf({ item: empty }).signet, 'pile « À chercher » : le volume seul suffit');
});

test('Vues : chaque style a la sienne, en changer une ne touche pas les autres', () => {
  const settings = { vue: 'mur', vueRayonnage: 'etagere', vueClassique: 'catalogue' };
  assert.deepEqual(['cabinet', 'rayonnage', 'classique'].map((style) => viewOf({ ...settings, style })), ['mur', 'etagere', 'catalogue']);
  const moved = withView({ ...settings, style: 'rayonnage' }, 'liste');
  assert.deepEqual([moved.vue, moved.vueRayonnage, moved.vueClassique], ['mur', 'liste', 'catalogue']);
});

test('Contrastes des nouvelles surfaces : 4,5:1 au moins', async () => {
  const themes = await readFile(new URL('../css/themes.css', import.meta.url), 'utf8');
  const read = (selector) => Object.fromEntries([...(themes.split(`${selector} {`)[1]?.split('}')[0] ?? '').matchAll(/(--[\w-]+): (#[\dA-Fa-f]{6})/g)].map(([, name, value]) => [name, value]));
  const velin = Object.fromEntries([...themes.split(':root[data-theme="velin"]')[1].split('}')[0].matchAll(/(--[\w-]+): (#[\dA-Fa-f]{6})/g)].map(([, name, value]) => [name, value]));
  const check = (name, t, pairs) => { for (const [ink, ground] of pairs) assert.ok(contrast(t[ink], t[ground]) >= 4.5, `${name} : ${ink} sur ${ground} = ${contrast(t[ink], t[ground]).toFixed(2)}`); };
  for (const [name, t] of [['velin', velin], ['acajou', read(':root[data-theme="acajou"]')], ['nuit', read(':root[data-theme="nuit"]')]]) check(name, t, [['--ink', '--desk'], ['--desk-soft', '--desk'], ['--mark', '--bg'], ['--mark', '--card'], ['--mark', '--mark-ground'], ['--muted', '--bg'], ['--ink', '--thumb']]);
  const base = read(':root[data-theme^="rayonnage"]');
  for (const name of ['rayonnage', 'rayonnage-nuit']) check(name, { ...base, ...read(`:root[data-theme="${name}"]`) }, [['--ink', '--loan'], ['--muted', '--loan'], ['--wood-ink', '--wood'], ['--signet-ink', '--signet'], ['--case-ink', '--case'], ['--niche', '--tag']]);
});

test('Dos du Rayonnage : une couverture claire donne une toile claire, et tout titre se lit', async () => {
  const item = book('x', 'A B');
  const inkOf = ({ clair }) => (clair ? DARK_INK : SPINE_INK);
  let light = 0;
  for (let hue = 0; hue < 360; hue += 5) for (const tone of [.08, .5, .95]) for (const saturation of [0, .3, .9]) {
    const rgb = [0, 8, 4].map((n) => { const k = (n + hue / 30) % 12; return 255 * (tone - saturation * Math.min(tone, 1 - tone) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); });
    const dos = spineCloth(item, toLeather(rgb));
    assert.ok(contrast(dos.cloth, inkOf(dos)) >= 4.5, `${hue} ${tone} ${saturation} : ${dos.cloth}`);
    if (tone < .1) assert.equal(inkOf(dos), SPINE_INK, 'une couverture noire reste sombre');
    if (inkOf(dos) === DARK_INK) light += 1;
  }
  assert.ok(light > 100);
  const themes = await readFile(new URL('../css/themes.css', import.meta.url), 'utf8');
  for (let index = 0; index < 12; index += 1) assert.ok(contrast(themes.match(new RegExp(`--cloth-${index}: (#\\w{6})`))[1], index < 5 ? DARK_INK : SPINE_INK) >= 4.5, `--cloth-${index}`);
});
