// Numéros d'autorité (S132) : la même personne sous deux écritures, deux personnes sous un même nom.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyEdit } from '../js/item-edit.js';
import { keyOf, nameHref, namePage, namesIndex } from '../js/names.js';
import { compareToSources } from '../js/recheck.js';
import { contributionsOf, othersText } from '../js/roles.js';
import { validateItem } from '../js/schema.js';
import { contributors, heightCm } from '../js/sources/unimarc.js';
import { essai } from './outils/collection.mjs';

/** Lit les champs 700 à 702 d'un échantillon réel, sans DOMParser (absent de Node) : même forme que ce que rend le navigateur. */
function recordOf(file, at = 0) {
  const xml = readFileSync(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8').split(/<(?:mxc:)?record[ >]/)[at + 1];
  const node = (localName, attributes, textContent, children) => ({ localName, tagName: localName, textContent, children, getAttribute: (name) => attributes[name] ?? null, getElementsByTagNameNS: (_, name) => children.filter((child) => child.localName === name), getElementsByTagName: (name) => children.filter((child) => child.localName === name.replace('mxc:', '')), querySelectorAll: () => children });
  const fields = [...xml.matchAll(/<(?:mxc:)?datafield tag="(\d+)"[^>]*>([\s\S]*?)<\/(?:mxc:)?datafield>/g)].map(([, tag, body]) => node('datafield', { tag }, '', [...body.matchAll(/<(?:mxc:)?subfield code="(.)">([^<]*)</g)].map(([, code, text]) => node('subfield', { code }, text, []))));
  return node('record', {}, '', fields);
}
const base = essai().items.find(({ meta }) => meta.titre === 'Neuromancien');
const book = (id, titre, ...contributions) => ({ ...base, id, meta: { ...base.meta, titre, serie: undefined, auteurs: contributions.filter(({ role }) => role === 'auteur').map(({ nom }) => nom), contributions } });
const by = (nom, autorite, role = 'auteur') => ({ nom, role, ...(autorite ? { autorite } : {}) });
const page = (items, nom, token) => namePage(items, 'personne', keyOf('personne', nom), token);
const titles = (found) => found.volumes.map(({ item }) => item.meta.titre).sort();
const A = '0000000120958660';
const B = '0000000109332405';

test('Notices réelles : la BnF donne son numéro et l\'ISNI, le Sudoc son numéro IdRef', () => {
  assert.deepEqual(contributors(recordOf('bnf-isbn.xml'), 'livre', 'bnf')[0], { nom: 'Émile Zola', role: 'auteur', autorite: { isni: A, bnf: '11929720' } });
  assert.deepEqual(contributors(recordOf('sudoc-226127214.xml'), 'bd', 'idref').map(({ autorite }) => autorite.idref), ['077354184', '130706795', '198585306']);
});

test('Le même numéro réunit deux écritures, sans rien corriger dans les fiches', () => {
  const items = [book('a', 'Un', by('Fiodor Dostoïevski', { bnf: '11900001' })), book('b', 'Deux', by('Fédor Dostoievsky', { bnf: '11900001' })), book('c', 'Trois', by('Fiodor Dostoïevski'))];
  const found = page(items, 'Fédor Dostoievsky');
  assert.deepEqual(titles(found), ['Deux', 'Trois', 'Un']);
  assert.equal(found.nom, 'Fiodor Dostoïevski');
  assert.deepEqual(found.ecritures.length, 2);
});

test('Deux numéros du même catalogue séparent deux homonymes ; un volume sans numéro n\'est attribué à personne', () => {
  const items = [book('a', 'Romancier', by('Jean Martin', { isni: A })), book('b', 'Géographe', by('Jean Martin', { isni: B })), book('c', 'Inconnu', by('Jean Martin'))];
  const one = page(items, 'Jean Martin', `isni:${A}`);
  assert.deepEqual([titles(one), titles(page(items, 'Jean Martin', `isni:${B}`)), titles(page(items, 'Jean Martin'))], [['Romancier'], ['Géographe'], ['Inconnu']]);
  assert.deepEqual([one.jumeaux.length, one.homonymes.length], [0, 2]);
  assert.ok(nameHref('personne', 'Jean Martin', { isni: A }).endsWith(`id=isni%3A${A}`));
});

test('Un numéro BnF et un numéro IdRef sous le même nom ne se contredisent pas', () => {
  const items = [book('a', 'Un', by('Jean Bonnefoy', { bnf: '11900002' }, 'traducteur')), book('b', 'Deux', by('Jean Bonnefoy', { idref: '130706795' }, 'traducteur'))];
  assert.deepEqual(titles(page(items, 'Jean Bonnefoy')), ['Deux', 'Un']);
});

test('Une adresse de la 1.110.0, sans numéro, ou un numéro disparu mènent encore à la page', () => {
  const items = [book('a', 'Un', by('Jean Martin', { isni: A }))];
  assert.deepEqual([page(items, 'Jean Martin').volumes.length, page(items, 'Jean Martin', 'isni:9999999999999999').volumes.length], [1, 1]);
});

test('Corriger les autres contributeurs garde le numéro du nom resté, et n\'en invente aucun', () => {
  const item = book('a', 'Un', by('Emma Jean'), by('Jean Bonnefoy', { bnf: '11900002' }, 'traducteur'));
  const next = applyEdit(item, { autres: `${othersText(item)} ; Gérard Klein (préfacier)` }, '2026-12-28');
  assert.deepEqual(contributionsOf(next).map(({ autorite }) => autorite), [undefined, { bnf: '11900002' }, undefined]);
  assert.deepEqual([validateItem(next), validateItem({ ...item, meta: { ...item.meta, contributions: [{ nom: 'X', role: 'auteur', autorite: 'x' }] } }).length], [[], 1]);
});

test('3 000 volumes numérotés : l\'index reste sous la seconde', () => {
  const items = Array.from({ length: 3000 }, (_, at) => book(`v${at}`, `V${at}`, by(`Prénom${at % 900} Nom${at % 700}`, { bnf: String(11000000 + at % 1200) }), by(`Trad Uctrice${at % 200}`, { idref: String(100000000 + at % 200) }, 'traducteur')));
  const start = performance.now();
  namesIndex(items);
  assert.ok(performance.now() - start < 1000);
});

test('Hauteur réelle du livre : lue en centimètres, valeurs impossibles écartées', () => {
  assert.deepEqual(['30 cm', '24 x 32 cm', '18,5 cm', '180 cm', '1 disque', null].map(heightCm), [30, 24, 18.5, null, null, null]);
});

test('Comparer aux sources apprend la hauteur avec les rôles, pour la même édition seulement', () => {
  const { contributions, ...meta } = base.meta;
  const old = { ...base, ids: { ...base.ids, isbn: '9782290308202' }, meta, sources: [{ nom: 'bnf', date: '2026-12-28', champs: ['titre', 'auteurs'] }] };
  const learn = (isbn) => compareToSources(old, { bnf: [{ source: 'bnf', confidence: 0.9, fields: { meta: { titre: 'Neuromancien', auteurs: ['William Gibson'], contributions, hauteur: 17 }, ids: { isbn } } }] }, '2026-12-28').item;
  assert.equal(learn('9782290308202').meta.hauteur, 17);
  assert.equal(learn('9782846262286').meta.hauteur, undefined);
  assert.deepEqual(validateItem(learn('9782290308202')), []);
});
