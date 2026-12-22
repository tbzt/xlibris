// S19 : file de codes (rafale, hors ligne), suivi des cotes Discogs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entryToItem, newEntry, resolveEntry, toResolve } from '../js/burst.js';
import { quoteTrend, quotesOverview, refreshQuote, staleQuotes, withQuote } from '../js/market.js';
import { validateItem } from '../js/schema.js';

const candidate = (source, meta, ids = {}, extra = {}) => ({ source, confidence: 1, fields: { meta, ids, ...extra } });

test('Rafale : entrée, code canonique, interrogation, ajout', () => {
  assert.equal(newEntry('2221252055', 'L', '2026-12-20T10:00:00Z').code, '9782221252055');
  assert.equal(newEntry('abc', 'L', 'x'), null);
  const disc = newEntry('724384260729', 'L', '2026-12-20T10:01:00Z');
  assert.deepEqual([disc.code, disc.kind], ['0724384260729', 'objet']); // S50 : un EAN ne dit pas « disque »

  const entry = newEntry('9782221252055', 'L', '2026-12-20T10:00:00Z');
  const found = resolveEntry(entry, {
    bnf: [candidate('bnf', { titre: 'Dune', auteurs: ['Frank Herbert'], editeur: 'Robert Laffont' })],
    openlibrary: [candidate('openlibrary', { titre: 'Dune', couvertureUrl: 'https://covers.openlibrary.org/b/id/1-M.jpg' })],
  }, { type: 'livre', date: '2026-12-20' });
  assert.equal(found.statut, 'trouve');
  assert.equal(found.fiche.ids.isbn, '9782221252055');
  assert.equal(found.fiche.meta.couvertureUrl, 'https://covers.openlibrary.org/b/id/1-M.jpg');
  const item = entryToItem(found, { bookType: 'bd', possession: 'wishlist' });
  assert.deepEqual([item.type, item.possession, item.meta.titre], ['bd', 'wishlist', 'Dune']);
  assert.deepEqual(validateItem({ ...item, id: 'n' }), []);

  assert.equal(resolveEntry(entry, { bnf: [], openlibrary: [] }, { type: 'livre', date: 'd' }).statut, 'inconnu');
  assert.equal(resolveEntry(entry, { bnf: [], openlibrary: [] }, { type: 'livre', date: 'd', failures: 2, total: 2 }).statut, 'erreur');
  const vinyl = resolveEntry(disc, { discogs: [candidate('discogs', { titre: 'OK Computer' }, {}, { type: 'vinyle' })] }, { type: 'livre', date: 'd' });
  // S27 : un vinyle est un album, sur support vinyle.
  const added = entryToItem(vinyl, { bookType: 'livre', possession: 'possede' });
  assert.deepEqual([added.type, added.supports], ['album', ['vinyle']]);
  assert.throws(() => entryToItem(entry, { bookType: 'livre', possession: 'possede' }), /pas de fiche/);

  const queue = [{ ...entry, statut: 'trouve' }, { ...disc, statut: 'erreur' }, { ...entry, code: 'b', ajoute: '2026-12-19', statut: 'attente' }];
  assert.deepEqual(toResolve(queue).map(({ code }) => code), ['b', '0724384260729']);
});

const estimation = (date, min, enVente = 5) => ({
  min, devise: 'EUR', date, methode: 'discogs', confiance: 'faible', enVente,
  comparables: [{ url: 'https://www.discogs.com/sell/release/1', prix: min, date, source: 'discogs', etat: null }],
});
const disc = (id, extra = {}) => ({ id, type: 'vinyle', possession: 'possede', supports: ['vinyle'], meta: { titre: id }, ids: { ean: '0724384260729' }, ...extra });

test('Cotes : historique (un relevé par jour, ancienne cote reprise), évolution, validité', () => {
  const first = { ...disc('a'), estimation: estimation('2026-01-10', 20) };
  const next = withQuote(first, estimation('2026-12-20', 25, 3));
  assert.deepEqual(next.coteHistorique.map(({ date, prix }) => [date, prix]), [['2026-01-10', 20], ['2026-12-20', 25]]);
  const sameDay = withQuote(next, estimation('2026-12-20', 24));
  assert.equal(sameDay.coteHistorique.length, 2);
  assert.equal(sameDay.coteHistorique[1].prix, 24);
  assert.deepEqual(quoteTrend(next.coteHistorique), { first: next.coteHistorique[0], last: next.coteHistorique[1], ecart: 5, pourcent: 25 });
  assert.equal(quoteTrend([next.coteHistorique[0]]), null);
  assert.deepEqual(validateItem(next), []);
  assert.deepEqual(validateItem({ ...next, coteHistorique: [{ date: 'x', prix: 1, devise: 'EUR' }] }), ['historique des cotes invalide']);

  const items = [next, disc('b'), { ...disc('c'), estimation: estimation('2026-12-01', 10) }, { ...disc('d'), ids: {} }, { ...disc('e'), possession: 'wishlist' }];
  assert.deepEqual(staleQuotes(items, '2026-12-20').map(({ id }) => id), ['b']);
  assert.deepEqual(staleQuotes(items, '2027-02-01').map(({ id }) => id), ['b', 'c', 'a']);
  const overview = quotesOverview(items);
  assert.deepEqual([overview.total, overview.cotes, overview.moves.map(({ item }) => item.id)], [35, 2, ['a']]);
});

test('Cotes : relevé Discogs (pressage retrouvé par l\'EAN, aucun exemplaire en vente)', async () => {
  const deps = {
    lookup: async () => [{ fields: { ids: { discogsReleaseId: '42' } } }],
    stats: async (id, keys, day) => (id === '42' ? estimation(day, 30) : null),
  };
  const { item, quoted } = await refreshQuote(disc('a'), {}, '2026-12-20', deps);
  assert.equal(quoted, true);
  assert.equal(item.ids.discogsReleaseId, '42');
  assert.deepEqual(item.sources, [{ nom: 'discogs', date: '2026-12-20', champs: ['discogsReleaseId'] }]);
  assert.equal(item.coteHistorique.length, 1);
  const none = await refreshQuote(disc('b', { ids: { discogsReleaseId: '7' } }), {}, '2026-12-20', deps);
  assert.equal(none.quoted, false);
  await assert.rejects(refreshQuote(disc('c', { ids: {} }), {}, 'd', deps), /Pas de code-barres/);
});
