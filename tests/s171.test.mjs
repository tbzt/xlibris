// S171 : le code-barres de presse (docs/brief-magazines.md § 4).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newPress, queuedMatches, toResolve } from '../js/burst.js';
import { findDuplicates } from '../js/duplicates.js';
import { isPeriodical, isValidEan13 } from '../js/isbn.js';
import { buildIssue, isPeriodicalRecord, knownPeriodicals } from '../js/periodicals.js';
import { addOnOf, issnOf, joinPress, parsePress, preferPress, pressMemory, readIssue, readPrice, splitPress, titlesForPress } from '../js/press-code.js';
import { triage } from '../js/triage.js';

const DAY = '2026-12-31';
const SVD = '3781548805957'; // Science & Vie Découvertes n° 337, 5,95 € : le seul exemple mesuré
const SVD_DEARER = '3781548806503'; // même titre, 6,50 € (clé calculée)
const NOM = 'Science & Vie Découvertes';
let count = 0;
const mag = (numero, saisie = {}, meta = {}) => {
  const item = buildIssue({ nom: NOM, numero, ...saisie }, DAY);
  return { id: `m${count += 1}`, ...item, meta: { ...item.meta, ...meta }, dates: { ajout: `${DAY}T10:00:00.000Z` } };
};

test('Le code mesuré : titre, prix et numéro ; collé, espacé ou sans extension', () => {
  assert.ok(isValidEan13(SVD_DEARER));
  const press = parsePress(SVD, '03370');
  assert.deepEqual([press.titre, press.prix, press.numero, press.cle, press.issn], ['15488', 5.95, 337, '37815488', null]);
  assert.deepEqual(splitPress('378154880595703370'), { ean: SVD, extension: '03370' });
  assert.deepEqual(splitPress(joinPress(press)), { ean: SVD, extension: '03370' });
  assert.deepEqual([parsePress(SVD).numero, splitPress(SVD).extension], [null, null]);
  for (const other of ['3781548805958', '9782207500408', '37815488059570337', 'casus 58', '', null]) assert.equal(splitPress(other), null);
});

test('Presse étrangère : l\'ISSN retrouve sa clé, pas de prix', () => {
  assert.equal(issnOf('0243132'), '0243-1327'); // Casus Belli, d'après la BnF
  assert.equal(issnOf('0751600'), '0751-6002'); // Okapi
  const press = parsePress('9770243132004', '58');
  assert.deepEqual([press.issn, press.cle, press.prix, press.numero], ['0243-1327', '0243-1327', null, 58]);
  assert.equal(readPrice(press, {}), null);
});

test('378 et 379 sont des codes de titre : deux numéros au même prix ne sont pas des doublons', () => {
  assert.deepEqual([SVD, '3791548805956', '9770243132004', '3760000000000'].map(isPeriodical), [true, true, true, false]);
  assert.deepEqual(findDuplicates([mag('337', { ean: SVD }), mag('338', { ean: SVD })]), []);
});

test('Lecteur : l\'extension à part ou collée ; le code de presse passe avant l\'étiquette de la médiathèque', () => {
  assert.equal(addOnOf([{ text: '378154880595703370', extra: '{"EanAddOn":"03370"}' }], SVD), '03370');
  assert.equal(addOnOf([{ text: '378154880595703370', extra: '' }], SVD), '03370');
  assert.equal(addOnOf([{ text: '378154880595703370', extra: 'illisible' }], SVD), '03370');
  assert.equal(addOnOf([{ text: SVD, extra: '' }, { text: '9782207500408', extra: '{"EanAddOn":"51299"}' }], SVD), null);
  assert.equal(preferPress(['2000000000015', SVD]), SVD);
  assert.deepEqual([preferPress(['9782207500408', '2000000000015']), preferPress([])], ['9782207500408', null]);
});

test('Le titre se retrouve par son code, même si le prix a changé ; appris de la fiche ou d\'un numéro possédé', () => {
  const press = parsePress(SVD_DEARER, '03450');
  assert.deepEqual(titlesForPress(knownPeriodicals([]), press), []);
  assert.equal(titlesForPress(knownPeriodicals([mag('337', { ean: SVD })]), press)[0].nom, NOM);
  const record = { nom: NOM, codes: ['37815488'], extension: 'numero', date: DAY };
  assert.ok(isPeriodicalRecord(record) && !isPeriodicalRecord({ ...record, extension: 3 }));
  assert.equal(titlesForPress(knownPeriodicals([], new Map([['x', record]])), press)[0].nom, NOM);
  const eras = new Map(['Casus Belli', 'Casus Belli (2011)'].map((nom) => [nom, { nom, issn: '0243-1327' }]));
  assert.equal(titlesForPress(knownPeriodicals([], eras), parsePress('9770243132004', '58')).length, 2); // on demande
});

test('Numéro : proposé, cru une fois confirmé ; trop loin ou illisible, demandé', () => {
  const press = parsePress(SVD, '03370');
  const volumes = [mag('330')];
  assert.deepEqual(readIssue(press), { numero: 337, sur: false });
  assert.deepEqual(readIssue(press, { volumes, fiche: { extension: 'numero' } }), { numero: 337, sur: true });
  assert.deepEqual(readIssue(parsePress(SVD, '19060'), { volumes }), { numero: null, sur: false, loin: [330, 330] }); // une date, AAMM
  assert.deepEqual(readIssue(parsePress(SVD, '19060'), { fiche: { premier: 1, dernier: 237 } }).loin, [1, 237]);
  assert.equal(readIssue(press, { fiche: { extension: 'autre' } }).muet, true);
  assert.equal(readIssue(parsePress(SVD)).numero, null);
});

test('Ce qui est confirmé est retenu une fois ; un numéro à part ne défait pas une lecture sûre', () => {
  const press = parsePress(SVD, '03370');
  assert.deepEqual(pressMemory(press, '337'), { codes: ['37815488'], extension: 'numero' });
  assert.deepEqual(pressMemory(press, '336-337'), { codes: ['37815488'], extension: 'numero' });
  assert.deepEqual(pressMemory(press, '58'), { codes: ['37815488'], extension: 'autre' });
  const known = { codes: ['37815488'], extension: 'numero' };
  assert.deepEqual([pressMemory(press, '337', known), pressMemory(press, '58', known), pressMemory(press, 'HS 3', known)], [{}, {}, {}]);
  assert.deepEqual(pressMemory(press, '337', { ...known, extension: 'autre' }), { extension: 'numero' });
  assert.deepEqual(pressMemory(parsePress(SVD), '337'), { codes: ['37815488'] });
});

test('Prix : rempli après 2001 seulement ; sinon proposé, car le code a pu porter des francs', () => {
  const press = parsePress(SVD, '03370');
  assert.deepEqual(readPrice(press, { numero: '337' }), { prix: 5.95, sur: false });
  assert.equal(readPrice(press, { numero: '337', parution: '2019-06' }).sur, true);
  assert.equal(readPrice(press, { numero: '337', parution: '2001-12' }).sur, false);
  const confirmed = mag('336', { ean: SVD, prix: 5.95, lus: ['tome', 'prixInitial'] });
  assert.equal(readPrice(press, { volumes: [confirmed], numero: '337' }).sur, true);
  assert.equal(readPrice(press, { volumes: [confirmed], numero: '12' }).sur, false); // plus ancien que ce que l'on sait
  assert.equal(readPrice(press, { volumes: [mag('336', { prix: 5.95 })], numero: '337' }).sur, false); // saisi à la main : peut être converti
  assert.equal(readPrice(press, { volumes: [mag('336', {}, { annee: 2019 })], numero: '337' }).sur, true);
});

test('Provenance : ce que le code a donné est dit à part de ce que vous avez écrit', () => {
  const item = mag('337', { ean: SVD, prix: 5.95, lus: ['tome', 'prixInitial'], issn: '0243-1327' });
  assert.deepEqual(item.sources.map(({ nom, champs }) => [nom, champs]), [['manuel', ['titre', 'serie']], ['code-barres', ['tome', 'prixInitial']]]);
  assert.deepEqual([item.meta.prixInitial.source, item.ids], ['code-barres', { ean: SVD, issn: '0243-1327' }]);
});

test('File : deux numéros au même prix ne s\'écrasent pas, lus ou non ; rien n\'est cherché', () => {
  const press = (extension) => ({ ean: SVD, extension });
  const entries = [newPress(press('03370'), 'moi', DAY, 'a'), newPress(press('03380'), 'moi', DAY, 'b'), newPress(press(null), 'moi', DAY, 'c'), newPress(press(null), 'moi', DAY, 'd')];
  assert.equal(new Set(entries.map(({ code }) => code)).size, 4);
  assert.equal(newPress(press('03370'), 'moi', DAY, 'z').code, entries[0].code); // le même exemplaire relu
  assert.deepEqual(toResolve(entries), []);
  assert.deepEqual(queuedMatches(entries, { code: `${SVD} 03380` }).map(({ code }) => code), [1, 2, 3].map((index) => entries[index].code));
  assert.equal(queuedMatches(entries, { code: SVD }).length, 4);
  assert.equal(queuedMatches([{ ...entries[0], titre: NOM, numero: '337' }], { title: 'decouvertes 337' }).length, 1);
  assert.equal(triage(entries[0]).etat, 'identifier');
  assert.equal(triage({ ...entries[0], titre: NOM, numero: '337' }).etat, 'confirmer');
});
