// S170 : le magazine et son titre (docs/brief-magazines.md § 3).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createBackup, parseBackup } from '../js/backup.js';
import { headingOf } from '../js/companions.js';
import { codeOf, missingFields, toComplete, toSearch, toSharpen } from '../js/completion.js';
import { diagnose } from '../js/diagnosis.js';
import { findDuplicates } from '../js/duplicates.js';
import { tastes } from '../js/exlibris-ideas.js';
import { candidates } from '../js/expeditions.js';
import { dueTraits, temperament } from '../js/guardian.js';
import { yearStory, readingTops, topValues } from '../js/insights.js';
import { cleanIssue, issueNumber, isPeriod, nextIssue, parseIssue, parsePeriod, periodText, titleWithTome, weighed } from '../js/issues.js';
import { applyEdit } from '../js/item-edit.js';
import { suggestNext } from '../js/next-read.js';
import { sortItems } from '../js/order.js';
import { buildIssue, knownPeriodicals, nameAsWritten, parseNumbering, periodicalId, periodicalRecord, periodicalsOf, rankPeriodicals, resolveTitle, suggestedIssue } from '../js/periodicals.js';
import { yearStats } from '../js/reading.js';
import { validateItem } from '../js/schema.js';
import { filterItems, searchItems } from '../js/search.js';
import { albumLine, missingTomes, reservedPlaces, seriesAlbum, seriesDocId, seriesHoldings, tomeNumber } from '../js/series.js';
import { familyOf } from '../js/spine.js';
import { progress } from '../js/trophies.js';
import { sameWork, verdictByTitle } from '../js/verify.js';
import { proposedEditions } from '../js/work.js';
import { rayonOfType } from '../js/catalog.js';

const DAY = '2026-12-31';
let count = 0;
const mag = (nom, numero, more = {}) => ({ id: `m${count += 1}`, ...buildIssue({ nom, numero, ...more.saisie }, DAY), dates: { ajout: `2026-12-31T10:00:${String(count % 60).padStart(2, '0')}.000Z` }, ...more.item });
const book = (titre, meta = {}, more = {}) => ({ id: `l${count += 1}`, type: 'livre', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre, ...meta }, lecture: { statut: null }, sources: [], dates: { ajout: '2025-01-01T10:00:00.000Z' }, ...more });
const read = (fin) => ({ lecture: { statut: 'lu', fin } });

/** Notices d'un échantillon réel, sans DOMParser (absent de Node) : la forme que rend le navigateur. */
function recordsOf(file) {
  const xml = readFileSync(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8');
  const node = (attributes, textContent, children) => ({ textContent, getAttribute: (name) => attributes[name] ?? null, getElementsByTagNameNS: (_, name) => (name === 'datafield' || name === 'subfield' ? children : []) });
  return [...xml.matchAll(/<mxc:record [^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/mxc:record>/g)].map(([, id, body]) => node({ id }, '',
    [...body.matchAll(/<mxc:datafield tag="(\d+)"[^>]*>([\s\S]*?)<\/mxc:datafield>/g)].map(([, tag, inner]) => node({ tag }, '',
      [...inner.matchAll(/<mxc:subfield code="(.)">([^<]*)</g)].map(([, code, text]) => node({ code }, text.replace(/&amp;/g, '&'), []))))));
}

test('Numéros : 58, 4000, double, hors-série ; le suivant proposé ; les séries de livres gardent leur borne', () => {
  assert.deepEqual(['58', 'n° 58', '4000', '4001-4002', 'HS 3', '0'].map(issueNumber), [58, 58, 4000, 4001, null, 0]);
  assert.deepEqual(['58', '4001/4002', 'hors-série n° 3', '0', 'Noël'].map(nextIssue), ['59', '4003', 'HS 4', '1', '']);
  assert.equal(cleanIssue('hors série 3'), 'HS 3');
  assert.equal(tomeNumber('4000'), null);
  assert.deepEqual(parseIssue('casus 58'), { nom: 'casus', numero: '58' });
  assert.deepEqual(parseIssue('Casus Belli (2011) n° 13'), { nom: 'Casus Belli (2011)', numero: '13' });
  assert.equal(parseIssue('300'), null);
  assert.deepEqual([parsePeriod('juin 2019'), parsePeriod('janvier-février 2025'), parsePeriod(''), parsePeriod('bientôt')], ['2019-06', '2025-01/2025-02', '', null]);
  assert.equal(periodText('2025-01/2025-02'), 'janvier-février 2025');
  assert.ok(isPeriod('2019-06') && !isPeriod('2019-13') && !isPeriod('juin'));
});

test('Un numéro se construit avec son titre et son numéro seulement ; l\'accroche garde son magazine', () => {
  const item = mag('Casus Belli', 'n° 58');
  assert.deepEqual(validateItem(item), []);
  assert.deepEqual([item.type, item.meta.titre, item.meta.serie, item.meta.tome], ['magazine', 'Casus Belli n° 58', 'Casus Belli', '58']);
  assert.equal(titleWithTome(item.meta, item.type), 'Casus Belli n° 58');
  const hook = mag('Casus Belli', '58', { saisie: { accroche: 'Les voisins diaboliques', parution: '1990-07', prix: 6.9 } });
  assert.equal(titleWithTome(hook.meta, hook.type), 'Les voisins diaboliques, Casus Belli n° 58');
  assert.deepEqual([hook.meta.annee, hook.meta.prixInitial.montant], [1990, 6.9]);
  assert.throws(() => buildIssue({ nom: '', numero: '58' }, DAY), /Quel magazine/);
  assert.throws(() => buildIssue({ nom: 'Spirou', numero: ' ' }, DAY), /Quel numéro/);
  assert.ok(validateItem({ ...item, meta: { ...item.meta, parution: 'juin' } }).length);
  assert.equal(titleWithTome({ titre: 'Tintin', tome: '3' }), 'Tintin, tome 3');
});

test('Dix numéros à la suite sans retaper le titre', () => {
  const items = [];
  let numero = '51';
  for (let index = 0; index < 10; index += 1) { items.push(mag('Casus Belli', numero)); numero = nextIssue(items.at(-1).meta.tome); }
  assert.deepEqual(items.map(({ meta }) => meta.tome), ['51', '52', '53', '54', '55', '56', '57', '58', '59', '60']);
  const [known] = knownPeriodicals(items);
  assert.deepEqual([known.nom, known.volumes.length, suggestedIssue(known.volumes)], ['Casus Belli', 10, '61']);
  assert.deepEqual(resolveTitle('casus 58', '', knownPeriodicals(items)), { nom: 'Casus Belli', numero: '58', fiche: null });
  assert.deepEqual(resolveTitle('Biscoto 12', '', knownPeriodicals(items)), { nom: 'Biscoto', numero: '12', fiche: null });
});

test('Spirou 4000 : trié, trouvé, sans place réservée ni « il manque »', () => {
  const items = [mag('Spirou', '4001-4002'), mag('Spirou', 'HS 3'), mag('Spirou', '4000'), mag('Spirou', '58'), mag('Spirou', '999')];
  assert.deepEqual(sortItems(items).map(({ meta }) => meta.tome), ['58', '999', '4000', '4001-4002', 'HS 3']);
  const tomes = (query) => searchItems(items, { query }).map(({ meta }) => meta.tome);
  assert.deepEqual([tomes('spirou 4000'), tomes('spirou 4002'), tomes('spirou n° 58'), tomes('spirou hs')], [['4000'], ['4001-4002'], ['58'], ['HS 3']]);
  assert.deepEqual(filterItems(items, { query: 'spirou 4000' }).length, 1);
  assert.deepEqual(missingTomes(items), []);
  assert.equal(reservedPlaces([...items, mag('Spirou', '60', { item: { possession: 'wishlist' } })]).size, 0);
  assert.deepEqual(seriesHoldings(items, items)[0].manquants, []);
  const album = seriesAlbum(items, seriesDocId(items[0]), { total: 200 });
  assert.deepEqual([album.slots.length, album.manquants, album.complete, album.horsNumero.length], [4, [], false, 1]);
  assert.equal(albumLine(album), '5 numéros');
  assert.deepEqual(candidates(items).tome, []);
  assert.deepEqual(candidates(items).serie, []);
});

test('Vérifier : le numéro exact, jamais un voisin ni le hors-série', () => {
  const items = [mag('Casus Belli', '58'), mag('Casus Belli', 'HS 13'), mag('Spirou', '4000')];
  const verdict = (text) => verdictByTitle([{ library: { id: 'a', nom: 'A' }, items }], text);
  assert.equal(verdict('casus 58').kind, 'possede');
  assert.equal(verdict('casus 13').kind, 'absent');
  assert.equal(verdict('casus 5').kind, 'absent');
  assert.equal(verdict('casus hs 13').found.length, 1);
  assert.equal(verdict('spirou 4000').kind, 'possede');
  assert.equal(verdict('spirou 4001').kind, 'absent');
  assert.deepEqual(verdict('casus 13').series[0].possedes, [58]);
});

test('Casus Belli 13 (1983) et 13 (2013) coexistent ; le même numéro deux fois est un doublon', () => {
  const ean = '9770243132004';
  const old = mag('Casus Belli', '13', { saisie: { accroche: 'Spécial Cthulhu', ean } });
  const recent = mag('Casus Belli (2011)', '13', { saisie: { accroche: 'Spécial Cthulhu', ean } });
  assert.deepEqual(findDuplicates([old, recent]), []);
  assert.deepEqual(sameWork([old], recent, rayonOfType), []);
  assert.deepEqual(proposedEditions([old, recent], old), []);
  assert.notEqual(seriesDocId(old), seriesDocId(recent));
  assert.deepEqual(diagnose([old, recent]), []);
  assert.equal(findDuplicates([old, mag('Casus Belli', '13')]).length, 1); // l'accroche n'y change rien
  assert.equal(sameWork([old], mag('Casus Belli', 'n° 13'), rayonOfType).length, 1);
  assert.notEqual(familyOf(mag('Spirou', '4000')), familyOf({ ...book('Spirou'), type: 'bd', meta: { titre: 'X', serie: 'Spirou' } }));
});

test('BnF, notices réelles : quatre numérotations de Casus Belli ; les collections après les magazines', () => {
  const casus = rankPeriodicals(recordsOf('bnf-periodique-casus.xml').flatMap(periodicalsOf), 'casus belli');
  assert.deepEqual(casus.slice(0, 4).map(({ nom, premier, dernier, debut, fin }) => [nom, premier, dernier, debut, fin]), [
    ['Casus belli', 1, 122, 1980, 1998], ['Casus belli (2000)', 1, 39, 2000, 2006], ['Casus belli (2010)', 1, 5, 2010, 2011], ['Casus belli (2011)', 1, 50, 2011, 2025]]);
  assert.deepEqual(casus.slice(0, 4).map(({ issn }) => issn), Array(4).fill('0243-1327'));
  assert.deepEqual(casus.slice(0, 4).map(({ editeur }) => editeur), [null, 'Arkana presse', 'Casus Belli Presse', 'Black book éditions']);
  const okapi = rankPeriodicals(recordsOf('bnf-periodique-okapi.xml').flatMap(periodicalsOf), 'okapi');
  assert.deepEqual([okapi[0].nom, okapi[0].issn, okapi[0].periodicite, okapi[0].premier], ['Okapi', '0751-6002', 'Bimensuel', 1]);
  const firstCollection = okapi.findIndex(({ suivi }) => !suivi);
  assert.ok(firstCollection > 0 && okapi.slice(firstCollection).every(({ suivi }) => !suivi)); // après, et pas cachées
  assert.equal(parseNumbering('2017/18'), null);
  assert.equal(nameAsWritten('Casus belli', 'Casus Belli'), 'Casus Belli');
  assert.equal(nameAsWritten('Casus belli (2011)', 'Casus Belli'), 'Casus Belli (2011)');
  assert.equal(nameAsWritten('Casus belli', 'Casus'), 'Casus belli');
  assert.equal(nameAsWritten('Casus belli (2011)', 'casus', [{ nom: 'Casus Belli (2011)' }]), 'Casus Belli (2011)');
  const known = casus.slice(0, 4).map((entry) => periodicalRecord(entry, entry.nom, DAY));
  assert.equal(resolveTitle('casus', '13', knownPeriodicals([], new Map(known.map((fiche) => [periodicalId(fiche.nom), fiche])))).choix.length, 4); // on demande
});

test('Quatre magazines pèsent un volume : ils comptent, sans changer l\'ordre du reste', () => {
  const horror = (index) => book(`Horreur ${index}`, { genre: 'Horreur' }, read(`2026-0${1 + (index % 6)}-10`));
  const books = Array.from({ length: 12 }, (_, index) => horror(index));
  const issues = Array.from({ length: 20 }, (_, index) => mag('Fusées', String(index + 1), { item: read(`2026-11-${String(index + 1).padStart(2, '0')}`) }))
    .map((item) => ({ ...item, meta: { ...item.meta, genre: 'Science-fiction', editeur: 'Presse' } }));
  const all = [...books, ...issues];
  assert.equal(weighed(all), 17);
  assert.equal(temperament(books).id, temperament(all).id);
  assert.equal(tastes(all, { solid: true })[0].motif, tastes(books, { solid: true })[0].motif);
  assert.equal(tastes(all, { solid: true }).find(({ motif }) => motif === 'fusee').nombre, 20); // le nombre dit reste le vrai
  assert.deepEqual([progress(all).catalogue, progress(all).lecteur], [17, 17]);
  assert.deepEqual(dueTraits([...Array.from({ length: 30 }, (_, index) => horror(index)), ...issues]), []); // 35 volumes pesés, sous les 40 du premier satellite
  const stats = yearStats(all, 2026);
  assert.deepEqual([stats.lus, stats.lusParType.magazine], [32, 20]);
  const [headline] = yearStory(stats, readingTops(stats.titresLus), 2026);
  assert.match(headline, /32 lectures.*12 livres et 20 magazines/);
  assert.deepEqual(topValues([['A'], ['B'], ['B']], 5, [1, 0.25, 0.25]), [{ nom: 'A', nombre: 1 }, { nom: 'B', nombre: 2 }]);
});

test('Que lire ensuite : une pile de magazines ne cache pas les livres', () => {
  const pile = { lecture: { statut: 'pile' } };
  const items = [...Array.from({ length: 20 }, (_, index) => mag('Spirou', String(index + 1), { item: { ...pile, dates: { ajout: '2020-01-01T00:00:00.000Z' } } })), book('Un', {}, pile), book('Deux', {}, pile), book('Trois', {}, pile)];
  for (const chance of [0, 0.3, 0.7, 0.99]) assert.ok(suggestNext(items, () => chance, DAY).filter(({ item }) => item.type === 'magazine').length <= 1);
  assert.equal(suggestNext(items.slice(0, 20), () => 0, DAY).length, 3); // faute d'autre chose
});

test('Fiche : ni auteur réclamé ni anomalie ; le titre suit le numéro corrigé', () => {
  const item = mag('Casus Belli', '58');
  assert.ok(!missingFields(item).includes('auteurs'));
  assert.deepEqual(diagnose([item]), []);
  const edited = applyEdit(item, { titre: item.meta.titre, tome: 'n° 59', parution: 'juin 1990', issn: '02431327' }, DAY);
  assert.deepEqual([edited.meta.titre, edited.meta.tome, edited.meta.parution, edited.meta.annee, edited.ids.issn], ['Casus Belli n° 59', '59', '1990-06', 1990, '0243-1327']);
  assert.equal(headingOf(item, 'Magazine').surtitre, 'Magazine');
  assert.equal(headingOf({ ...item, meta: { ...item.meta, titre: 'Les voisins diaboliques' } }, 'Magazine').surtitre, 'Casus Belli · n° 58');
  assert.throws(() => applyEdit(item, { parution: 'bientôt' }, DAY), /Parution illisible/);
});

test('Sauvegarde : les fiches de titre voyagent, une fiche illisible est laissée', () => {
  const fiche = { nom: 'Casus Belli', issn: '0243-1327', editeur: null, periodicite: null, bnfArk: 'ark:/12148/cb34363488r', codes: [], premier: 1, dernier: 122, date: DAY };
  const back = parseBackup(createBackup([mag('Casus Belli', '58')], {}, {}, null, { periodiques: { 'casus-belli': fiche, vide: { nom: '' } } }));
  assert.deepEqual(back.periodiques, { 'casus-belli': fiche });
  assert.equal(back.items.length, 1);
});

test('Le code de presse vaut pour tous les numéros : aucune recherche automatique ne part avec', () => {
  const item = mag('Casus Belli', '59', { saisie: { ean: '9770243132004' } });
  const signed = { ...item, meta: { ...item.meta, auteurs: ['Didier Guiserix'] } };
  assert.equal(codeOf(item), null);
  assert.equal(codeOf(book('X', {}, { ids: { isbn: '9782207500408' } })), '9782207500408');
  for (const one of [item, signed]) assert.deepEqual([toComplete([one]), toSearch([one], DAY), toSharpen([one], DAY)], [[], [], []]);
});
