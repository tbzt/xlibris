// S180 : la veille des auteurs et des séries.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createBackup, parseBackup } from '../js/backup.js';
import { validateItem } from '../js/schema.js';
import { parseNews } from '../js/sources/bnf.js';
import { endFromSparql } from '../js/sources/wikidata.js';
import { announcements, checked, cleanWatch, due, isPocket, mergeWatch, newWorks, pending, subjects, wishFromNews } from '../js/watch.js';
import { installXml } from './outils/xml.mjs';

installXml();
const D = '2026-12-31';
const sample = (name) => parseNews(readFileSync(new URL(`../docs/samples/${name}`, import.meta.url), 'utf8'));
let last = 0;
const item = (type, meta, more = {}) => ({ id: `v${last += 1}`, type, possession: 'possede', supports: ['papier'], ids: {}, meta, lecture: { statut: null }, sources: [{ nom: 'manuel', date: D, champs: Object.keys(meta) }], ...more });
const A = 'Andrzej Sapkowski';
const witcher = (tome, titre, more = {}) => item('livre', { titre, serie: 'Sorceleur', tome: String(tome), auteurs: [A], editeur: 'Milady', hauteur: 18, langue: 'fr', ...more });
const shelf = () => ['Le Dernier vœu', 'L\'Épée de la providence', 'Le Sang des elfes', 'Le Temps du mépris', 'Le Baptême du feu', 'La Tour de l\'hirondelle', 'La Dame du lac'].map((titre, index) => witcher(index + 1, titre)); // la série entière
const news = (records, older, items, sujet = subjects(items)[0]) => announcements(newWorks(records, sujet, items), older, sujet, items, { since: 2025, date: D });
const record = (titre, more = {}, type = 'livre') => ({ type, meta: { titre, auteurs: ['Ada Morel'], langue: 'fr', annee: 2026, ...more }, ids: { isbn: '9782070360024' } });
const morel = (titre, more = {}, rest = {}) => item('livre', { titre, auteurs: ['Ada Morel'], ...more }, rest);

test('Notices réelles : l\'inédit sans numéro s\'annonce, les rééditions non', () => {
  const found = Object.values(news(sample('bnf-veille-auteur.xml'), [...sample('bnf-veille-avant.xml'), record('La saison des orages', { auteurs: [A], annee: 2015, hauteur: 18 })], shelf()));
  assert.deepEqual(found.map(({ genre, titre, serie, annee, grand }) => [genre, titre, serie, annee, grand]), [
    ['poche', 'La Route d\'où l\'on ne revient pas et autres récits', undefined, 2026, undefined], // en 22 puis 20 cm jusque-là, en 18 cm cette année
    ['livre', 'La croisée des corbeaux', 'Le sorceleur', 2025, true]]);
  assert.match(found[1].ark, /^ark:/);
});

test('Une série dessinée : le tome qui suit le vôtre', () => {
  const items = [9, 8].map((n) => item('comics', { titre: 'Monstress', serie: 'Monstress', tome: String(n), auteurs: ['Marjorie Liu'], editeur: 'Delcourt' }));
  const sujet = subjects(items).find(({ sorte }) => sorte === 'serie');
  const found = Object.values(news(sample('bnf-veille-serie.xml'), [], items, sujet));
  assert.deepEqual(found.map(({ genre, titre, tome, type }) => [genre, titre, tome, type]), [['tome', 'Les dieux cachés', '10', 'comics']]);
  assert.deepEqual(subjects(items, new Map([[sujet.serie, { total: 9 }]])).filter(({ sorte }) => sorte === 'serie'), [], 'finie, selon vous');
});

test('Une notice provisoire, sans rôle d\'auteur, compte aussi', () => {
  assert.ok(sample('bnf-veille-auteur.xml').some(({ meta }) => meta.annee === 2026 && meta.auteurs.includes(A)));
  assert.ok(sample('bnf-veille-auteur.xml').every(({ meta }) => !/Witcher\)/.test(meta.titre)), 'un coffret n\'annonce rien');
});

test('Un tome qui porte le nom de sa série : son sous-titre dit si c\'est une réédition', () => {
  const xml = `<r><record id="ark:/12148/cb1"><datafield tag="100"><subfield code="a">20260526d2026    m  y0frey50      ba</subfield></datafield><datafield tag="101"><subfield code="a">fre</subfield></datafield>
    <datafield tag="200"><subfield code="a">Valbrume</subfield><subfield code="e">le gouffre</subfield><subfield code="h">tome 4</subfield></datafield><datafield tag="702"><subfield code="a">Morel</subfield><subfield code="b">Ada</subfield></datafield><datafield tag="702"><subfield code="a">MOREL</subfield><subfield code="b">ADA</subfield></datafield></record></r>`;
  const [found] = parseNews(xml);
  assert.deepEqual([found.meta.titre, found.meta.serie, found.meta.tome, found.meta.auteurs], ['Le gouffre', 'Valbrume', '4', ['Ada Morel']]);
  const items = [morel('Brume', { serie: 'Valbrume', tome: '3' })];
  assert.equal(Object.values(news([found], [], items))[0].genre, 'tome');
  assert.deepEqual(news([found], [record('Le Gouffre', { annee: 2012 })], items), {});
});

test('Wikidata : l\'année où une série s\'est arrêtée', () => {
  const answer = JSON.parse(readFileSync(new URL('../docs/samples/wikidata-serie-finie.json', import.meta.url), 'utf8'));
  assert.equal(endFromSparql(answer, 'Preacher'), 2000);
  assert.equal(endFromSparql(answer, 'Autre'), null);
});

test('Le poche : seulement le premier, et si vous achetez en poche ou le souhaitez', () => {
  const pocket = record('Le Phare', { hauteur: 18, collection: 'Folio' });
  const before = [record('Le Phare', { hauteur: 22, annee: 2023 })];
  const read = (items, older = before) => Object.values(news([pocket], older, items)).map(({ genre }) => genre);
  assert.deepEqual(read([morel('Brume', { hauteur: 18 })]), ['poche']);
  assert.deepEqual(read([morel('Brume', { hauteur: 22 })]), []);
  assert.deepEqual(read([morel('Brume', { hauteur: 22 }), morel('Le Phare', {}, { possession: 'wishlist' })]), ['poche']);
  assert.deepEqual(read([morel('Brume', { hauteur: 18 })], [...before, record('Le Phare', { hauteur: 18, annee: 2024 })]), [], 'déjà en poche avant');
  assert.deepEqual(read([morel('Le Phare', { hauteur: 22 })]), [], 'vous l\'avez');
  assert.deepEqual([isPocket({ editeur: 'Pocket' }), isPocket({ collection: 'Nouveaux Millénaires', editeur: 'J\'ai lu', hauteur: 20 }), isPocket({})], [true, false, null]);
});

test('Homonyme, autre langue, intégrale : rien', () => {
  const items = [morel('Brume', { contributions: [{ nom: 'Ada Morel', role: 'auteur', autorite: { bnf: '11111111' } }] })];
  const other = record('Traité', { contributions: [{ nom: 'Ada Morel', role: 'auteur', autorite: { bnf: '22222222' } }] });
  assert.deepEqual(news([other, record('The Lighthouse', { langue: 'en' }), record('Brume : l\'intégrale'), record('Autre', { auteurs: ['Ivo Lenz'] })], [], items), {});
});

test('Un mois entre deux questions ; muet ou finie, plus rien', () => {
  const list = subjects([morel('Brume'), item('bd', { titre: 'Récif', serie: 'Récif', tome: '1', auteurs: ['Ivo Lenz'] })]);
  assert.deepEqual(list.map(({ cle }) => cle).sort(), ['auteur~ada-morel', 'auteur~ivo-lenz', 'serie~bd~recif']);
  const watch = { suivis: { 'auteur~ada-morel': { le: '2026-12-10' }, 'serie~bd~recif': { le: '2026-01-01', fin: 2012 } } };
  assert.deepEqual(due(list, watch, D).map(({ nom }) => nom), ['Ivo Lenz']);
  assert.deepEqual(due(list, { muets: { 'auteur~ivo-lenz': true } }, D).length, 2);
  assert.equal(due(list, { suivis: { 'serie~bd~recif': { le: '2026-01-01', fin: 2025 } } }, D).length, 3, 'finie depuis peu : la traduction peut suivre');
});

test('Une réponse reste ; ajouté depuis, le livre ne s\'annonce plus ; la wishlist en garde la provenance', () => {
  const items = [morel('Brume')];
  const [sujet] = subjects(items);
  const found = news([record('Le Phare', { hauteur: 22 })], [], items);
  let watch = mergeWatch({}, checked(null, sujet, found, D));
  assert.equal(pending(watch, items).length, 1);
  const wish = { id: 'w', ...wishFromNews(pending(watch, items)[0], D) };
  assert.deepEqual(validateItem(wish), []);
  assert.equal(wish.sources[0].nom, 'bnf');
  assert.deepEqual(pending(watch, [...items, wish]), []);
  const [id] = Object.keys(found);
  watch = mergeWatch(watch, { annonces: { [id]: { reponse: 'non' } } });
  assert.equal(checked(watch, sujet, found, D).annonces, undefined);
  assert.deepEqual(pending(watch, items), []);
  assert.equal(pending(mergeWatch(watch, { annonces: { [id]: { reponse: null } } }), items).length, 1, 'annulé');
  assert.deepEqual(parseBackup(createBackup(items, {}, {}, null, { veille: watch })).veille, cleanWatch(watch));
});
