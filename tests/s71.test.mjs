// S71 : récit de l'année.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthSummary, spanText, yearChronicle } from '../js/chronicle.js';

const record = (item, type, lecture, extra = {}) => ({ key: `a__${item}`, bibliotheque: 'a', item, lecture, volume: { type, titre: item }, ...extra });
const lu = (fin, debut = null) => ({ statut: 'lu', debut, fin });
const chronicle = (records, items = []) => yearChronicle({ records, items, volumeOf: (key) => items.find(({ id }) => `a__${id}` === key) }, 2026);

test('Récit : les mois dans l\'ordre, sans mois vide ; ni autre année, ni abandon, ni lecture sans date', () => {
  const months = chronicle([
    record('juin', 'livre', lu('2026-06-09')), record('mars2', 'jdr', lu('2026-03-20')), record('mars1', 'jdr', lu('2026-03-02')),
    record('avant', 'livre', lu('2025-12-31')), record('sansdate', 'livre', lu(null)), record('laisse', 'livre', { statut: 'abandonne', debut: null, fin: '2026-01-04' }),
    record('film', 'film', lu('2026-06-01')),
  ]);
  assert.deepEqual(months.map(({ mois, finis }) => [mois, finis.map(({ volume }) => volume.meta.titre)]), [[3, ['mars1', 'mars2']], [6, ['film', 'juin']]]);
  assert.equal(months[0].salle, 'jdr');
  assert.equal(monthSummary(months[1]), '1 lecture, 1 film ou série vu');
});

test('Récit : une relecture compte deux fois, l\'avis accompagne la plus récente', () => {
  const months = chronicle([record('x', 'livre', { ...lu('2026-08-10'), passees: [lu('2026-02-01')] }, { avis: { note: 4, texte: 'Mieux encore.' } })]);
  assert.deepEqual(months.map(({ mois, finis: [entry] }) => [mois, entry.relecture, entry.avis?.note ?? null]), [[2, false, null], [8, true, 4]]);
  assert.equal(monthSummary(months[1]), '1 lecture, dont 1 relecture');
});

test('Récit : écoutes par mois ; achats à leur date, jamais à celle du catalogage', () => {
  const owned = (id, manuel) => ({ id, type: 'livre', possession: 'possede', meta: { titre: id }, manuel, dates: { ajout: '2026-12-01T00:00:00Z' } });
  const months = chronicle([record('disque', 'album', null, { ecoute: { derniere: '2026-05-09', passees: ['2025-05-01', '2026-04-30', '2026-05-02'] } })],
    [owned('achete', { dateAchat: '2026-05-03' }), owned('catalogue', undefined), { ...owned('voulu', { dateAchat: '2026-05-03' }), possession: 'wishlist' }]);
  assert.deepEqual(months.map(({ mois, ecoutes, achats }) => [mois, ecoutes[0]?.jours, achats.map(({ id }) => id)]), [[4, 1, []], [5, 2, ['achete']]]);
  assert.equal(months[0].salle, 'musique');
  assert.deepEqual(yearChronicle({ records: [], items: [owned('achete', { dateAchat: '2026-05-03' })], purchases: false }, 2026), [], 'achats d\'une autre personne');
});

test('Récit : série à jour seulement si tous les tomes possédés sont lus, sans trou', () => {
  const tome = (n, lecture, serie = 'Alma') => ({ id: `${serie}${n}`, type: 'bd', possession: 'possede', meta: { titre: serie, serie, tome: String(n) }, lecture, dates: {} });
  const caught = (items) => chronicle([], items).map(({ mois, series }) => [mois, series[0].serie, series[0].tomes]);
  assert.deepEqual(caught([tome(1, lu(null)), tome(2, lu('2026-09-03'))]), [[9, 'Alma', 2]]);
  assert.deepEqual(caught([tome(1, lu('2026-09-03')), tome(2, { statut: 'pile' })]), []);
  assert.deepEqual(caught([tome(1, lu('2026-09-03')), tome(3, lu('2026-09-04'))]), [], 'il manque le tome 2');
  assert.deepEqual(caught([tome(1, lu('2026-09-03'))]), [], 'un seul tome');
});

test('Récit : dates en toutes lettres', () => {
  assert.equal(spanText(null, '2026-03-14'), 'le 14 mars');
  assert.equal(spanText('2026-03-14', '2026-03-14'), 'le 14 mars');
  assert.equal(spanText('2026-03-01', '2026-03-14'), 'du 1er au 14 mars');
  assert.equal(spanText('2026-02-20', '2026-03-03'), 'du 20 février au 3 mars');
  assert.equal(spanText('2025-12-28', '2026-01-03'), 'du 28 décembre 2025 au 3 janvier 2026');
});
