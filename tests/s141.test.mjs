// S141 à S143 : l'arrivée, les fils du Récit, les phrases, les départs. Titres et noms inventés.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrivalOf, arrivedOn, entryArrival, isArrival, parseArrival, presentSince, withPossessionDay } from '../js/arrival.js';
import { createBackup, parseBackup } from '../js/backup.js';
import { newDeparture } from '../js/departures.js';
import { applyEdit } from '../js/item-edit.js';
import { phraseOn } from '../js/phrases.js';
import { repeatReading } from '../js/reading.js';
import { validateItem } from '../js/schema.js';
import { THRESHOLDS, buildStory, countsAt, isTellable, spanWords, storySurveyText } from '../js/threads.js';
import { catalogueBurst } from '../js/tide.js';
import { cleanTrophies, mergeTrophies, withLevel } from '../js/trophies.js';

const today = '2034-12-20';
const volume = (id, more = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: `Titre ${id}`, auteurs: [] }, lecture: { statut: null }, dates: { ajout: '2026-12-19T10:00:00.000Z' }, ...more });
const story = (items, more = {}) => buildStory({ items, today, ...more });
const told = (result) => result.racontes.map(({ titre }) => titre);
const factOf = (result, cle) => result.faits.find((fact) => fact.cle === cle);

test('Arrivée : ce qu\'on saisit, ce qui l\'emporte, ce qui n\'en est jamais une', () => {
  assert.deepEqual(['2008', 'mars 2008', '03/2008', '12/03/2008', '1er mai 2008', ''].map((text) => parseArrival(text, today)), ['2008', '2008-03', '2008-03', '2008-03-12', '2008-05-01', null]);
  for (const text of ['vers', '2008-13', '31/02/2008', '2040']) assert.throws(() => parseArrival(text, today));
  assert.ok(isArrival('2008') && !isArrival('2008-02-31') && !isArrival('08'));
  const item = volume('a', { manuel: { arrivee: '2008' }, mains: [{ lien: 'offert', date: '2010-01-02' }] });
  assert.equal(arrivalOf(item).source, 'main');
  assert.equal(arrivalOf({ ...item, manuel: { dateAchat: '2012-01-01' }, commande: { recu: '2013-01-01' } }).date, '2013-01-01');
  assert.equal(arrivalOf(volume('b')), null, 'ni la saisie, ni l\'année d\'édition');
  assert.deepEqual(validateItem(volume('c', { manuel: { arrivee: 'bientôt' } })), ['date d\'arrivée illisible']);
  assert.equal(applyEdit(volume('d'), { arrivee: '2008' }, today).manuel.arrivee, '2008');
});

test('« Vient d\'arriver » : le jour du scan, pour un volume possédé et sans date', () => {
  assert.equal(entryArrival({ arrive: true, ajoute: '2027-03-01T12:00:00.000Z' }), '2027-03-01');
  assert.equal(entryArrival({ ajoute: '2027-03-01T12:00:00.000Z' }), null);
  assert.equal(arrivedOn(volume('a'), '2027-03-01').manuel.arrivee, '2027-03-01');
  assert.equal(arrivedOn(volume('a', { possession: 'wishlist' }), '2027-03-01').manuel, undefined);
  assert.equal(arrivedOn(volume('a', { manuel: { dateAchat: '2020-01-01' } }), '2027-03-01').manuel.arrivee, undefined);
});

test('Borne « depuis au moins » : jamais avant le jour où un souhait est devenu un volume', () => {
  assert.equal(presentSince(volume('a')), '2026-12-28');
  assert.equal(presentSince(volume('a', { dates: { ajout: '2028-01-05T10:00:00.000Z' } })), '2028-01-05');
  assert.equal(presentSince(volume('a', { dates: { ajout: '2028-01-05T10:00:00.000Z', possede: '2030-02-02' } })), '2030-02-02');
  assert.equal(presentSince(volume('a', { possession: 'wishlist' })), null);
  const wish = volume('a', { possession: 'wishlist' });
  assert.equal(withPossessionDay(wish, volume('a'), wish.dates, '2030-01-01').possede, '2030-01-01');
  assert.equal(withPossessionDay(volume('a'), volume('a'), wish.dates, '2030-01-01').possede, undefined);
});

test('Une bibliothèque saisie en un jour, ou sur plusieurs mois, n\'a pas de croissance', () => {
  const items = Array.from({ length: 40 }, (_, i) => volume(`v${i}`, { meta: { titre: `T${i}`, annee: 1950 + i }, dates: { ajout: `2027-0${1 + (i % 5)}-10T10:00:00.000Z` } }));
  const result = story(items);
  assert.equal(result.mouvements.length, 0);
  assert.equal(result.sol.livres, 40);
  assert.deepEqual(told(result), ['Le catalogue s\'ouvre']);
  assert.equal(result.annees.length, 1);
  assert.equal(isTellable(result), false);
  assert.equal(countsAt(result, Date.parse('2027-01-01')).livres, countsAt(result, Date.parse(today)).livres);
});

test('Zéro volume, zéro fait', () => {
  const result = story([]);
  assert.deepEqual([result.annees, result.racines, result.ouverts], [[], [], []]);
  assert.match(storySurveyText(result), /sans date : 0/);
});

test('Sommeil : arrivée connue, borne, seuil ; jamais « enfin » pour un livre déjà lu', () => {
  const lu = (fin, more) => ({ lecture: { statut: 'lu', debut: null, fin }, ...more });
  const dated = factOf(story([volume('a', lu('2034-03-02', { manuel: { dateAchat: '2027-03-01' } }))]), 'lecture~a');
  assert.equal(dated.titre, 'Titre a, enfin lu');
  assert.equal(dated.note, 'Il attendait sur l\'étagère depuis sept ans.');
  assert.match(factOf(story([volume('a', lu('2034-03-02'))]), 'lecture~a').note, /depuis au moins décembre 2026/);
  assert.match(factOf(story([volume('a', lu('2034-03-02', { manuel: { arrivee: '2008' } }))]), 'lecture~a').note, /environ/);
  assert.doesNotMatch(factOf(story([volume('a', lu('2027-06-02'))]), 'lecture~a').titre, /enfin/);
  // Lu autrefois sans date, puis relu.
  const again = repeatReading(volume('a', { lecture: { statut: 'lu', debut: null, fin: null } }), '2034-03-02');
  assert.equal(factOf(story([again]), 'lecture~a').titre, 'Titre a, relu');
  // Lu avant d'être arrivé (emprunté, puis acheté).
  const before = volume('a', { lecture: { statut: 'lu', debut: null, fin: '2034-01-01', passees: [{ statut: 'lu', debut: null, fin: '2028-01-01' }] }, manuel: { dateAchat: '2030-01-01' } });
  assert.ok(story([before]).faits.every(({ titre }) => !/enfin/.test(titre)));
});

test('Lectures datées du catalogage : hors du Récit', () => {
  const result = story([volume('a', { lecture: { statut: 'lu', debut: null, fin: '2026-12-19' } })]);
  assert.equal(factOf(result, 'lecture~a'), undefined);
  assert.equal(result.douteuses, 1);
});

test('Un volume ne donne qu\'un fait en grand, le plus long', () => {
  const item = volume('a', { manuel: { dateAchat: '2028-01-01' }, lecture: { statut: 'lu', debut: '2033-01-01', fin: '2033-08-01' }, prets: [{ a: 'Paul', depuis: '2029-01-01', rendu: '2029-08-01' }] });
  const big = story([item, volume('z')]).faits.filter(({ grand }) => grand);
  assert.deepEqual(big.map(({ titre }) => titre), ['Titre a, enfin lu']);
  assert.equal(big[0].fil.sorte, 'sommeil');
});

test('Fils ouverts : lecture, prêt, emprunt, commande ; ni souhait, ni pile à lire, ni retard', () => {
  const result = story([
    volume('a', { lecture: { statut: 'en_cours', debut: '2034-12-12' } }),
    volume('b', { prets: [{ a: 'Paul', depuis: '2028-03-01', rendu: null }] }),
    volume('c', { possession: 'emprunte', emprunt: { lieu: 'Médiathèque', depuis: '2034-11-01', retour: '2034-11-20', rendu: null } }),
    volume('d', { possession: 'attendu', commande: { commandeLe: '2033-10-01', livraison: '2034-01' } }),
    volume('e', { possession: 'wishlist' }), volume('f', { lecture: { statut: 'pile' } }),
  ]);
  assert.equal(result.ouverts.length, 4);
  assert.ok(result.ouverts.every(({ titre, note }) => !/retard|rendre/.test(titre + note)));
  assert.equal(result.annees.find(({ annee }) => annee === 2028).racontes[0].titre, 'Titre b part chez Paul');
});

test('Souhait et commande : durée jusqu\'à l\'arrivée ; un emprunt acheté n\'est pas un souhait', () => {
  const bought = { manuel: { dateAchat: '2028-12-20' } };
  assert.match(factOf(story([volume('a', bought)]), 'arrivee~a').note, /Souhaité pendant deux ans/);
  assert.equal(factOf(story([volume('a', { ...bought, emprunts: [{ lieu: 'X', depuis: '2027-01-01', rendu: '2027-02-01' }] })]), 'arrivee~a').grand, false);
  assert.match(factOf(story([volume('a', { manuel: { dateAchat: '2028-01-01' }, commande: { commandeLe: '2028-01-01', recu: '2029-03-05' } })]), 'arrivee~a').note, /Commandé quatorze mois plus tôt/);
});

test('Série : au complet si le total est dit ; durée seulement si le premier tome est daté', () => {
  const tome = (n, dateAchat) => volume(`t${n}`, { type: 'bd', meta: { titre: 'Citadelles', serie: 'Citadelles', tome: String(n), auteurs: [] }, ...(dateAchat ? { manuel: { dateAchat } } : {}) });
  const items = [tome(1, '2028-01-05'), tome(2, '2029-05-05'), tome(3, '2032-02-05')];
  const totals = new Map([['bd~citadelles', { total: 3 }]]);
  const serie = (list, more) => story(list, more).faits.find(({ genre }) => genre === 'serie');
  assert.equal(serie(items), undefined);
  assert.equal(serie(items, { totals }).note, 'Trois tomes, réunis en quatre ans.');
  assert.equal(serie([tome(1), ...items.slice(1)], { totals }).note, 'Trois tomes.');
});

test('Campagne : une perle par partie, le dernier souvenir ; jamais « finie »', () => {
  const parties = ['2027-05-10', '2028-02-01', '2029-06-12'].map((date, i) => ({ date, role: 'mene', ...(i === 1 ? { souvenir: 'Le pont a cédé.' } : {}) }));
  const fact = factOf(story([volume('a', { type: 'jdr', jdr: { etats: ['mene'], parties } })]), 'campagne~a');
  assert.equal(fact.titre, 'Titre a, trois parties');
  assert.equal(fact.fil.perles.length, 3);
  assert.deepEqual(fact.mots, ['Le pont a cédé.']);
});

test('Une salle ne s\'ouvre que si tous ses volumes sont datés', () => {
  const disc = (id, more) => volume(id, { type: 'album', supports: ['cd'], ...more });
  const dated = disc('a', { manuel: { dateAchat: '2030-04-12' } });
  assert.ok(told(story([volume('z'), dated])).includes('Une salle s\'ouvre\u00a0: Musique'));
  assert.ok(!told(story([volume('z'), dated, disc('b')])).includes('Une salle s\'ouvre\u00a0: Musique'));
});

test('Débuts : au pied, hors des années ; largeur des bandes et nombre de volumes', () => {
  const result = story([volume('a', { manuel: { arrivee: '2008' }, mains: [{ lien: 'offert', nom: 'Hélène' }] }), volume('b'), volume('c', { manuel: { arrivee: '2030-05-05' } })]);
  assert.deepEqual(result.racines.map(({ note }) => note), ['Ex-dono d\'Hélène, vers 2008.']);
  assert.deepEqual(result.annees.map(({ annee, volumes }) => [annee, volumes]), [[2030, 3], [2026, 2]]);
  const old = story([volume('a', { manuel: { dateAchat: '2015-05-05' } })]);
  assert.equal(old.annees.at(-1).volumes, null, 'avant le catalogue, le nombre est inconnaissable');
});

test('Au plus douze faits par année, sauf ceux qui portent une phrase', () => {
  const items = Array.from({ length: 20 }, (_, i) => volume(`v${i}`, { lecture: { statut: 'lu', debut: null, fin: `2034-03-${10 + i}` } }));
  const first = story(items);
  const year = (result) => result.annees.find(({ annee }) => annee === 2034);
  assert.equal(year(first).racontes.length, THRESHOLDS.parAn);
  const quiet = year(first).autres.find(({ genre }) => genre === 'lecture');
  const phrase = phraseOn(quiet, '  Dans le  train. ', { bibliotheque: 'l', now: '2034-12-01' });
  assert.equal(phrase.texte, 'Dans le train.');
  assert.ok(year(story(items, { phrases: [phrase] })).racontes.some(({ cle }) => cle === quiet.cle));
  assert.equal(phraseOn(quiet, '  ', { bibliotheque: 'l', now: '' }), null);
});

test('Une phrase survit à la correction de sa date, à un fait voisin retiré, et à la disparition du fait', () => {
  const read = (...ends) => volume('a', { lecture: { statut: 'lu', debut: null, fin: ends.at(-1), passees: ends.slice(0, -1).map((fin) => ({ statut: 'lu', debut: null, fin })) } });
  const second = story([read('2030-01-01', '2032-01-01')]).faits.find(({ repere }) => repere === '2032-01-01');
  const phrases = [phraseOn(second, 'Encore mieux.', { bibliotheque: 'l', now: '2034-01-01' })];
  const holder = (item) => story([item], { phrases }).faits.find((fact) => fact.phrases.length)?.date;
  assert.equal(holder(read('2030-01-01', '2032-02-02')), '2032-02-02', 'date corrigée');
  assert.equal(holder(read('2032-01-01')), '2032-01-01', 'première lecture retirée');
  assert.equal(story([read('2030-01-01')], { phrases }).seuls.length, 1, 'fait disparu : la phrase reste');
});

test('Départ : le passé ne change pas de forme, les lectures restent, l\'identifiant aussi', () => {
  const item = volume('a', { manuel: { dateAchat: '2028-01-01', notes: 'secret' }, lecture: { statut: 'lu', debut: null, fin: '2030-05-05' }, estimation: { valeur: 3 } });
  const lectures = [{ bibliotheque: 'l', item: 'a', lecture: item.lecture, volume: { titre: 'Titre a', type: 'livre' } }];
  const departure = newDeparture(item, { comment: 'donne', a: ' Paul ', le: '2033-02-01' }, { bibliotheque: 'l', lectures, today });
  assert.equal(departure.fiche.manuel.notes, undefined);
  assert.equal(departure.fiche.estimation, undefined);
  const [before, after] = [story([volume('z'), item]), story([volume('z')], { departures: [departure] })];
  const at = (result, day) => countsAt(result, Date.parse(day)).livres;
  assert.equal(at(before, '2031-01-01'), at(after, '2031-01-01'));
  assert.equal(at(after, '2033-03-01'), 1);
  assert.equal(factOf(after, 'lecture~a').titre, factOf(before, 'lecture~a').titre);
  assert.equal(factOf(after, 'depart~a').titre, 'Titre a, donné à Paul');
  assert.throws(() => newDeparture(item, { comment: 'envolé', le: today }, {}));
  assert.throws(() => newDeparture(item, { comment: 'vendu', le: '2035-01-01' }, { today }));
});

test('Personne sans compte : ses lectures seulement', () => {
  const result = story([volume('a', { manuel: { dateAchat: '2028-01-01' }, prets: [{ a: 'Paul', depuis: '2028-03-01', rendu: null }], lecture: { statut: 'lu', debut: null, fin: '2033-05-05' } })], { collection: false });
  assert.deepEqual([...new Set(result.faits.map(({ genre }) => genre))], ['lecture']);
});

test('Trophées : chaque palier garde son jour, ici, relu et réuni', () => {
  const two = withLevel({ niveau: 1, date: '2027-01-01' }, 2, '2028-01-01');
  assert.deepEqual(two, { niveau: 2, date: '2028-01-01', paliers: { 1: '2027-01-01' } });
  assert.deepEqual(cleanTrophies({ obtenus: { lecteur: withLevel(two, 3, '2029-01-01') } }).obtenus.lecteur.paliers, { 1: '2027-01-01', 2: '2028-01-01' });
  assert.deepEqual(mergeTrophies({ obtenus: { lecteur: { niveau: 2, date: '2028-01-01' } } }, { obtenus: { lecteur: { niveau: 1, date: '2027-01-01' } } }).obtenus.lecteur, two);
  const result = story([volume('a')], { trophies: { obtenus: { lecteur: two, passeur: { niveau: 1, date: null } } } });
  assert.equal(result.faits.filter(({ genre }) => genre === 'trophee').length, 2);
  assert.deepEqual(result.trophees.map(({ id }) => id), ['passeur']);
});

test('Sauvegarde : départs et phrases font l\'aller-retour, l\'abîmé est écarté', () => {
  const departure = newDeparture(volume('a'), { comment: 'vendu', le: '2033-02-01' }, { bibliotheque: 'l', today });
  const phrase = phraseOn({ cle: 'catalogue', rang: 0, sur: 1, titre: 'T' }, 'Voilà.', { bibliotheque: 'l', now: '2034' });
  const read = parseBackup(createBackup([volume('z')], {}, {}, null, { departs: { d: departure, x: {} }, phrases: { p: phrase, y: { texte: 3 } } }));
  assert.deepEqual([Object.keys(read.departs), Object.keys(read.phrases)], [['d'], ['p']]);
});

test('Marées : une arrivée dite compte comme une arrivée', () => {
  assert.equal(catalogueBurst(Array.from({ length: 12 }, (_, i) => volume(`v${i}`, { manuel: { arrivee: '2027-01-02' } }))), null);
});

test('Durées en toutes lettres', () => {
  assert.deepEqual([1, 5, 20, 270, 370, 430, 600, 730, 2557].map(spanWords), ['un jour', 'cinq jours', 'deux semaines', 'huit mois', 'un an', 'quatorze mois', 'un an et demi', 'deux ans', 'sept ans']);
});

test('Relevé : des nombres, ni titre ni nom', () => {
  const text = storySurveyText(story([volume('Secret', { prets: [{ a: 'Paul', depuis: '2028-01-01', rendu: '2029-01-01' }] })]));
  assert.doesNotMatch(text, /Secret|Paul/);
  assert.match(text, /Prêts longs : 1, le plus long 366 jours/);
});

test('3 000 volumes : le récit se calcule vite', () => {
  const items = Array.from({ length: 3000 }, (_, i) => volume(`v${i}`, { manuel: { dateAchat: `20${27 + (i % 7)}-0${1 + (i % 9)}-1${i % 10}` }, lecture: { statut: 'lu', debut: null, fin: `2034-0${1 + (i % 9)}-1${i % 10}` } }));
  const start = performance.now();
  story(items);
  assert.ok(performance.now() - start < 1500, `${performance.now() - start} ms`);
});
