// S172 : le texte lu ou collé (docs/brief-magazines.md § 5).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createBackup, parseBackup } from '../js/backup.js';
import { friendVolume } from '../js/circle.js';
import { SALLES } from '../js/style.js';
import {
  cleanRead, cropOf, findCodes, isValidIssn, linesOf, passesFor, photoSources, pressLine, scoreOf, splitAuthors, spreadOf, stretched, strokeOf, sureLines, turnZone, valueFor, zoneBetween,
} from '../js/page-text.js';
import { addInk, extreme, mean, printed } from '../js/page-ink.js';
import { buildIssue } from '../js/periodicals.js';
import { validateItem } from '../js/schema.js';
import { filterItems, normalize, searchItems, searchTexts } from '../js/search.js';
import { anthologyVolume, buildShowcase, publicVolume } from '../js/showcase.js';
import { TEXTS_MAX, TEXT_MAX, excerpt, textsOf, tidy, withText, withoutText } from '../js/texts.js';

const DAY = '2026-12-31';
let count = 0;
const mag = (nom, numero, ...textes) => {
  const item = { id: `m${count += 1}`, ...buildIssue({ nom, numero }, DAY), dates: { ajout: `${DAY}T10:00:00.000Z` } };
  return textes.reduce((next, texte, index) => withText(next, { id: `t${index}`, texte, origine: 'ocr' }, DAY), item);
};
const noise = mag('New Noise', '73', 'SOMMAIRE\nCONVERGE 012\nSEPUL-\ntura 076\nCœur de pirate 080');
const max = mag('J\'aime lire Max', '246', 'Le club des poneys\nTralaland, page 12');
const plain = mag('New Noise', '74');
const book = { id: 'l1', type: 'livre', possession: 'possede', supports: ['papier'], ids: {}, sources: [], meta: { titre: 'Sepultura, une histoire' } };
const all = [noise, max, plain, book];
const hits = (query, more = {}) => searchTexts(all, { query, ...more }).map(({ item }) => item.id);

test('Un mot du sommaire trouve le numéro, avec l\'extrait, à part des titres', () => {
  assert.deepEqual(hits('sepultura'), [noise.id]);
  assert.deepEqual(searchItems(all, { query: 'sepultura' }).map(({ id }) => id), ['l1'], 'la recherche ordinaire ne lit pas les textes');
  assert.deepEqual(filterItems(all, { query: 'poney' }), [], 'Vérifier non plus');
  const [{ extrait }] = searchTexts(all, { query: 'Sepultura' });
  assert.equal(extrait.mot, 'SEPULtura', 'mot coupé en fin de ligne, réuni');
  assert.match(extrait.avant, /CONVERGE 012 $/);
  assert.match(extrait.apres, /^ 076/);
  assert.deepEqual([hits('poney'), hits('poneys'), hits('Tralaland')], [[max.id], [max.id], [max.id]]);
});

test('Plusieurs mots, exclusion, nombre, filtre', () => {
  assert.deepEqual(hits('new noise sepultura'), [noise.id]);
  assert.deepEqual(hits('new noise poney'), []);
  assert.deepEqual(hits('noise 76'), [], 'un nombre ne se cherche pas dans les textes');
  assert.deepEqual(hits('73 sepultura'), [noise.id]);
  assert.deepEqual(hits('sepultura -converge'), []);
  assert.deepEqual(hits('sepultura', { possession: 'wishlist' }), []);
  assert.deepEqual([hits(''), hits('ma'), hits('noise')], [[], [], []], 'rien pour un titre déjà trouvé');
  assert.deepEqual(hits('rate'), [], 'un mot court se cherche au début des mots');
});

test('L\'extrait suit le texte écrit, ligatures et accents compris', () => {
  const entry = { texte: `${'œuvre été '.repeat(12)}Cœur de pirate ${'à suivre '.repeat(20)}` };
  const found = excerpt(entry, 'coeur', normalize);
  assert.equal(found.mot, 'Cœur');
  assert.ok(found.avant.startsWith('…') && found.apres.endsWith('…'));
  assert.ok(entry.texte.includes(found.avant.slice(1) + found.mot));
  assert.equal(excerpt(entry, 'absent', normalize), null);
});

test('Garder, corriger, effacer : rien n\'est coupé sans le dire', () => {
  const first = withText(plain, { id: 'a', texte: ' Un \r\n\r\n\r\n\r\n deux ', origine: 'colle', url: 'https://exemple.fr/73' }, DAY);
  assert.deepEqual(textsOf(first), [{ id: 'a', texte: 'Un\n\ndeux', date: DAY, origine: 'colle', url: 'https://exemple.fr/73' }]);
  const fixed = withText(first, { id: 'a', texte: 'Trois', origine: 'saisi' }, '2027-01-02');
  assert.deepEqual(fixed.textes.a, { texte: 'Trois', date: DAY, origine: 'colle' }, 'une correction garde la date et l\'origine');
  assert.ok(!('textes' in withoutText(fixed, 'a')));
  assert.ok(!('textes' in plain), 'la fiche de départ ne change pas');
  assert.throws(() => withText(plain, { texte: '  ' }, DAY), /vide/);
  assert.throws(() => withText(plain, { texte: 'a'.repeat(TEXT_MAX + 12) }, DAY), /trop long de 12/);
  assert.throws(() => withText(plain, { texte: 'a', url: 'javascript:alert(1)' }, DAY), /Adresse/);
  const full = Array.from({ length: TEXTS_MAX }).reduce((item, _, index) => withText(item, { id: `n${index}`, texte: 'x' }, DAY), plain);
  assert.throws(() => withText(full, { texte: 'encore' }, DAY), /déjà 5 textes/);
  assert.equal(tidy('a\u00adb  c'), 'ab c');
});

test('validateItem accepte des textes bien formés, refuse les autres ; la sauvegarde les rend', () => {
  assert.deepEqual(validateItem(noise), []);
  const good = { texte: 'a', date: DAY, origine: 'ocr' };
  const bad = [[good], { a: { ...good, texte: '' } }, { a: { ...good, texte: 'a'.repeat(TEXT_MAX + 1) } }, { a: { ...good, origine: 'ia' } }, { a: { ...good, date: 'hier' } }, { a: { ...good, url: 'ftp://x' } }, { 'a.b': good }, 'texte'];
  for (const textes of bad) assert.deepEqual(validateItem({ ...plain, textes }), ['textes invalides'], JSON.stringify(textes).slice(0, 60));
  const six = Object.fromEntries(Array.from({ length: 6 }, (_, index) => [`t${index}`, good]));
  assert.deepEqual(validateItem({ ...plain, textes: six }), [], 'deux appareils ont pu en réunir plus de cinq');
  assert.deepEqual(parseBackup(createBackup([noise], {})).items[0].textes, noise.textes);
});

test('Jamais publiés : ni vitrine, ni florilège, ni cercle', () => {
  const wished = { ...noise, possession: 'wishlist' };
  const given = [publicVolume(wished, { prix: true, liens: true }), anthologyVolume(noise, 'un mot'), buildShowcase([wished], { titre: 'Envies' }, DAY),
    friendVolume(noise, { salles: Object.keys(SALLES), envies: true }), friendVolume(wished, { salles: Object.keys(SALLES), envies: true })];
  for (const copy of given) {
    assert.ok(copy);
    assert.doesNotMatch(JSON.stringify(copy), /textes|converge|tura/i);
  }
});

test('Ni le gardien, ni les goûts, ni les suggestions, ni l\'univers ne lisent les textes', async () => {
  for (const file of ['guardian', 'culture', 'next-read', 'deduce', 'genre', 'drift', 'trophies', 'insights', 'showcase', 'circle', 'store/circle']) {
    assert.doesNotMatch(await readFile(new URL(`../js/${file}.js`, import.meta.url), 'utf8'), /\btextes\b\s*[?.:}]|texts\.js/, file);
  }
});

test('La zone : tracée dans tous les sens, suivie quand la photo tourne', () => {
  const zone = zoneBetween({ x: 0.75, y: 0.5 }, { x: 0.25, y: -1 });
  assert.deepEqual(zone, { x: 0.25, y: 0, l: 0.5, h: 0.5 });
  assert.equal(zoneBetween({ x: 0.5, y: 0.5 }, { x: 0.51, y: 0.9 }), null, 'un simple toucher');
  assert.deepEqual(turnZone(zone), { x: 0.5, y: 0.25, l: 0.5, h: 0.5 });
  assert.deepEqual([1, 2, 3, 4].reduce((next) => turnZone(next), zone), zone);
  assert.equal(turnZone(null), null);
  assert.deepEqual(cropOf(null, 4000, 6000), { sx: 0, sy: 0, sw: 4000, sh: 6000, width: 1600, height: 2400 });
  assert.deepEqual(cropOf(zone, 1000, 800), { sx: 250, sy: 0, sw: 500, sh: 400, width: 500, height: 400 }, 'une zone n\'est jamais réduite pour rien');
});

test('Les passages : gris, puis les deux canaux les plus contrastés ; le texte toujours sombre sur clair', () => {
  const counts = (pairs) => { const list = new Array(256).fill(0); for (const [value, n] of pairs) list[value] = n; return list; };
  const dark = spreadOf(counts([[20, 90], [220, 10]])); // texte clair sur fond sombre
  assert.deepEqual(dark, { noir: 20, blanc: 220, sombre: true, ecart: 200 });
  const light = spreadOf(counts([[30, 10], [240, 90]]));
  const sparse = spreadOf(counts([[17, 8], [255, 992]])); // trois lignes sur une page blanche
  assert.deepEqual([sparse.noir, sparse.blanc, sparse.sombre], [17, 255, false], 'l\'encre rare n\'est pas prise pour du bruit');
  const flat = spreadOf(counts([[100, 50], [120, 50]]));
  const passes = passesFor({ gris: light, rouge: flat, vert: light, bleu: dark });
  assert.deepEqual(passes.map(({ canal, inverse }) => [canal, inverse]), [['gris', false], ['vert', false], ['bleu', true]]);
  assert.deepEqual([stretched(20, passes[2]), stretched(220, passes[2]), stretched(30, passes[0]), stretched(255, passes[0])], [255, 0, 0, 255]);
  assert.ok(scoreOf([{ text: 'Sepultura', confidence: 80 }, { text: 'Converge', confidence: 80 }]) > scoreOf([{ text: 'Le', confidence: 96 }]));
  assert.equal(scoreOf([{ text: 'xqzt', confidence: 20 }]), 0);
  assert.equal(cleanRead(' | —\nLe club\n\n~ .\n\nTralaland 12\n'), 'Le club\n\nTralaland 12');
});

test('ISBN et ISSN : retenus seulement si leur clé est juste', () => {
  assert.deepEqual([isValidIssn('0751-6002'), isValidIssn('0243-1327'), isValidIssn('2609-7176'), isValidIssn('0751-6003')], [true, true, true, false]);
  assert.deepEqual(findCodes('Dépôt légal : mai 1998\nISBN 978-2-07-061275-8\nISSN : 0751-6002'), { isbn: ['9782070612758'], issn: ['0751-6002'] });
  assert.deepEqual(findCodes('ISBN 978-2-07-061275-9 ISSN 0751-6003'), { isbn: [], issn: [] });
  assert.deepEqual(findCodes('ISBN : 2-07-061275-9').isbn.length, 1);
  assert.deepEqual(findCodes('Tél. 2-07-061275-9 ; 0751-6002'), { isbn: [], issn: [] }, 'sans leur nom, un hasard');
});

test('La ligne imprimée près du code : titre et numéro, jamais le prix', () => {
  assert.deepEqual(pressLine('M 03868 - 246 - F: 6,50 €'), { titre: '03868', numero: 246 });
  assert.deepEqual(pressLine('bla\nL 15488 – 337 – F : 5,95 € - RD'), { titre: '15488', numero: 337 });
  for (const text of ['03868 246', 'M 0386 - 246 - F', 'Le 12345 - 67 rue', '', null]) assert.equal(pressLine(text), null, String(text));
});

test('Verser une ligne : l\'année seule, les auteurs séparés, la provenance de chaque champ', () => {
  assert.deepEqual(valueFor('annee', 'Dépôt légal : mai 1998'), { valeur: '1998' });
  assert.match(valueFor('annee', 'mai').erreur, /année/);
  assert.deepEqual(valueFor('titre', '  — Neuromancien *'), { valeur: 'Neuromancien' });
  assert.deepEqual(splitAuthors('William Gibson et Bruce Sterling'), ['William Gibson', 'Bruce Sterling']);
  assert.deepEqual(splitAuthors('Colette'), ['Colette']);
  assert.deepEqual(linesOf('a\n\n  b  c \n'), ['a', 'b c']);
  assert.deepEqual(photoSources({ titre: 'Neuromancien', annee: '1998' }, { titre: 'Neuromancien', auteurs: 'Gibson', annee: '1999', editeur: '' }, DAY),
    [{ nom: 'photo', date: DAY, champs: ['titre'] }, { nom: 'manuel', date: DAY, champs: ['annee', 'auteurs'] }]); // S187 : l'auteur tapé aussi
});

test('Le lecteur : adresses épinglées, gardées hors ligne d\'une version à l\'autre', async () => {
  const [ocr, sw] = await Promise.all(['js/ocr.js', 'sw.js'].map((file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8')));
  const kept = sw.match(/const READER_FILES = \[([^\]]+)\]/)[1].match(/'[^']+'/g).map((name) => name.slice(1, -2));
  for (const name of kept) assert.ok(ocr.includes(name), name);
  assert.equal(kept.length, 3);
  assert.doesNotMatch(sw.match(/const READER = '([^']+)'/)[1], /^bibliotheque-/);
});

test('L\'encre seule : un trait pâle dans l\'ombre ressort, ni le bord de l\'ombre ni un aplat', () => {
  const [w, h, r] = [120, 60, 6];
  const channel = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let value = x < 40 ? 100 : 220; // l'ombre s'arrête à 40
      if (y >= 14 && y < 17) value *= 0.7; // un trait pâle, à cheval sur l'ombre
      if (x >= 80 && y >= 30) value = 40; // une image
      channel[y * w + x] = value;
    }
  }
  const ink = new Uint8Array(w * h);
  addInk(ink, channel, w, h, r);
  addInk(ink, new Uint8Array(w * h).fill(200), w, h, r); // un canal où rien ne se voit n'efface rien
  const grey = printed(ink, w, h, r);
  const at = (x, y) => grey[y * w + x];
  assert.ok(at(20, 15) < 60 && at(70, 15) < 60, 'le trait, dans l\'ombre et dehors');
  for (const [x, y] of [[20, 45], [39, 45], [40, 45], [60, 45], [100, 45]]) assert.ok(at(x, y) > 200, `papier en ${x}, ${y}`);
});

test('Fenêtres : le calcul rapide rend le même résultat que le calcul naïf', () => {
  const [w, h, r] = [23, 17, 3];
  const source = Uint8Array.from({ length: w * h }, (_, i) => (i * 7919) % 251);
  const around = (x, y) => { const list = []; for (let b = y - r; b <= y + r; b += 1) for (let a = x - r; a <= x + r; a += 1) if (a >= 0 && b >= 0 && a < w && b < h) list.push(source[b * w + a]); return list; };
  const naive = (rule) => Uint8Array.from({ length: w * h }, (_, i) => rule(around(i % w, Math.floor(i / w))));
  assert.deepEqual(extreme(source, w, h, r, true), naive((list) => Math.max(...list)));
  assert.deepEqual(extreme(source, w, h, r, false), naive((list) => Math.min(...list)));
  const smooth = mean(source, w, h, r);
  naive((list) => list.reduce((sum, value) => sum + value, 0) / list.length).forEach((value, i) => assert.ok(Math.abs(value - smooth[i]) <= 1));
  assert.deepEqual([strokeOf(1666, 1), strokeOf(3000, 0.6), strokeOf(200, 1)], [9, 10, 3]);
});

test('Les miettes d\'une image tombent, une ligne sûre garde ses petits mots', () => {
  const line = (...words) => words.map(([text, confidence]) => ({ text, confidence }));
  assert.equal(sureLines([
    line(['ve', 91]), line(['| NA', 30], ['“', 12]), line(['ReraSCé', 22]), line(['2R', 80]),
    line(['Critique', 93], ['-', 90], ['La', 88], ['Lisière', 90], ['~{', 9]), line(['L\'an', 92], ['V', 41]), line(['0751-6002', 88]),
  ]), 'Critique - La Lisière\nL\'an V\n0751-6002');
  assert.equal(sureLines([]), '');
});
