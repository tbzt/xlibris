// S88 : « Et maintenant ? » et prêts dans le récit (revue d'expérience n° 4, G8, G9, G11).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventYears, yearChronicle } from '../js/chronicle.js';
import { candidatesFor, openActivities, seriesFollowUps, suggestFor } from '../js/next-read.js';

const T = '2026-12-23';
const item = (id, type, more = {}, meta = {}) => ({ id, type, possession: 'possede', supports: [], meta: { titre: id, auteurs: [], ...meta }, lecture: { statut: null }, ...more });
const status = (statut, fin = null) => ({ lecture: { statut, debut: null, fin } });
const reasons = (activity, items) => candidatesFor(activity, items, T).map(({ item: { id }, raison }) => [id, raison]);
const loan = (retour, rendu = null) => ({ possession: 'emprunte', emprunt: { lieu: 'Médiathèque', depuis: '2026-12-10', retour, rendu } });
const lent = { prets: [{ a: 'Léo', depuis: '2026-12-01', rendu: null }] };

test('Lire : la suite possédée d\'une série entamée, même sans statut ; la pile d\'abord', () => {
  const tome = (n, more) => item(`t${n}`, 'bd', more, { serie: 'S', tome: String(n) });
  assert.deepEqual(reasons('lire', [tome(1, status('lu')), tome(2), tome(3)]), [['t2', 'Suite de S (tome 1 lu)']]);
  assert.equal(seriesFollowUps([tome(1, status('lu')), tome(2), tome(3, status('pile'))])[0].item.id, 't3');
  assert.deepEqual(seriesFollowUps([tome(1), tome(2)]), [], 'série pas entamée');
  assert.deepEqual(seriesFollowUps([tome(1, status('lu')), tome(2, { possession: 'wishlist' }), tome(3, lent)]), [], 'ni souhait, ni volume prêté');
  assert.deepEqual(suggestFor('lire', [tome(1, status('lu')), tome(2)], () => 0, T).map(({ item: { id } }) => id), ['t2']);
});

test('Mener : « À mener », puis un scénario neuf d\'une gamme déjà menée', () => {
  const book = (id, etats, meta) => item(id, 'jdr', { jdr: { etats } }, { gamme: 'Lanternes', ...meta });
  const items = [book('Port', ['mene'], { typeOuvrage: 'Scénario' }), book('Brume', [], { typeOuvrage: 'Scénario' }), book('Bestiaire', [], { typeOuvrage: 'Supplément' }),
    book('Joué', ['joue'], { typeOuvrage: 'Scénario' }), book('Autre', [], { typeOuvrage: 'Scénario', gamme: 'Néon' }), book('Voulu', ['a_mener'], { gamme: 'Néon' })];
  assert.deepEqual(reasons('mener', items), [['Voulu', 'Marqué « À mener »'], ['Brume', 'Même gamme que « Port », mené']]);
});

test('Jouer : « À jouer », puis la partie datée la plus ancienne ; ni date inventée, ni jeu prêté', () => {
  const items = [item('vieux', 'jeu', status('lu', '2024-03-12'), { joueursMin: 3, joueursMax: 4, dureeMin: 60, dureeMax: 60 }), item('hier', 'jeu', status('lu', '2026-12-22')),
    item('sansdate', 'jeu', status('lu')), item('neuf', 'jeu', status('pile')), item('parti', 'jeu', { ...status('pile'), ...lent })];
  assert.deepEqual(reasons('jouer', items), [['neuf', 'Marqué « À jouer »'], ['vieux', 'Dernière partie le 12/03/2024 · 3 à 4 joueureuses · 1 h']]);
});

test('Écouter : emprunt, puis préférés ; « aucune écoute notée », jamais « jamais écouté »', () => {
  const disc = (id, ecoute, more = {}) => item(id, 'album', { lecture: undefined, ecoute, ...more });
  const items = [disc('muet', { prefere: true }), disc('ancien', { prefere: true, derniere: '2025-01-02' }), disc('récent', { prefere: true, derniere: '2026-12-20' }), disc('autre', { derniere: '2020-01-01' }),
    disc('prêté par la médiathèque', undefined, loan('2026-12-26')), disc('déjà écouté', { derniere: '2026-12-11' }, loan('2026-12-26'))];
  const found = reasons('ecouter', items);
  assert.deepEqual(found.map(([id]) => id), ['prêté par la médiathèque', 'ancien', 'muet']);
  assert.match(found[0][1], /^Emprunté à « Médiathèque », /);
  assert.equal(found[1][1], 'Préféré, dernière écoute le 02/01/2025');
  assert.equal(found[2][1], 'Préféré, aucune écoute notée');
});

test('Regarder, et activités sans candidat absentes', () => {
  const film = item('phare', 'film', status('pile'));
  assert.deepEqual(reasons('regarder', [film, item('vu', 'film', status('lu', '2026-01-01'))]), [['phare', 'Marqué « À voir »']]);
  assert.deepEqual(openActivities([film], T), ['regarder']);
  assert.deepEqual(openActivities([], T), []);
});

test('Trois au plus ; au-delà, la dernière est au hasard et le dit', () => {
  const films = [1, 2, 3, 4, 5].map((n) => item(`f${n}`, 'film', { ...status('pile'), dates: { ajout: `2026-01-0${n}T00:00:00Z` } }));
  const picks = suggestFor('regarder', films, () => 0.99, T);
  assert.deepEqual(picks.map(({ item: { id } }) => id), ['f1', 'f2', 'f5']);
  assert.match(picks[2].raison, /tiré au hasard$/);
  assert.ok(suggestFor('regarder', films.slice(0, 3), () => 0, T).every(({ raison }) => !raison.includes('hasard')));
});

test('Récit : prêts et emprunts datés, au jour du départ ; rien sans date', () => {
  const volume = item('v', 'livre', {
    prets: [{ a: 'Léo', depuis: '2026-02-01', rendu: '2026-03-01' }, { a: 'Zoé', depuis: null, rendu: null }],
    emprunts: [{ lieu: 'Médiathèque', depuis: '2026-01-05', rendu: '2026-01-20' }, { lieu: 'Ailleurs', depuis: null, rendu: '2026-05-01' }],
  });
  const months = yearChronicle({ records: [], items: [volume] }, 2026);
  assert.deepEqual(months.map(({ mois, prets, emprunts }) => [mois, prets.length, emprunts.length]), [[1, 0, 1], [2, 1, 0]]);
  assert.deepEqual([months[1].prets[0].avec, months[1].prets[0].rendu], ['Léo', '2026-03-01']);
  assert.deepEqual(yearChronicle({ records: [], items: [volume], purchases: false }, 2026), [], 'prêts d\'une autre personne');
  assert.deepEqual(eventYears([], [volume]), [2026]);
});
