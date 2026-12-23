import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  alignCampaign, awaitedSummary, campaignMembers, deliveryText, isLate, orderSpending, parseMonth, placeOrder, readOrder, receiveOrder, receiveWith,
} from '../js/orders.js';
import { campaignFromPage, campaignFromUlule, campaignFromUrl, campaignTarget, isCampaignPage, readCampaign } from '../js/sources/campaign.js';
import { applyBulk } from '../js/bulk.js';
import { applyEdit } from '../js/item-edit.js';
import { collectionHistory, monthlySpending } from '../js/insights.js';
import { verdictAcross } from '../js/libraries.js';
import { yearStats } from '../js/reading.js';
import { validateItem } from '../js/schema.js';
import { filterItems } from '../js/search.js';
import { missingTomes, reservedPlaces } from '../js/series.js';

const D = '2026-12-22';
const sample = (name) => readFile(new URL(`../docs/samples/${name}`, import.meta.url), 'utf8');
const book = (id, rest = {}) => ({ id, type: 'jdr', possession: 'possede', supports: ['papier'], meta: { titre: id }, ids: {}, sources: [], lecture: { statut: null }, ...rest });
const details = { campagne: 'Fables', montant: '90 €', livraison: 'mars 2027', commandeLe: '2026-11-05', lien: 'https://example.org/p' };
const ordered = (id, more = {}) => placeOrder(book(id), { ...details, ...more }, D);

test('Commande : valeurs lues, mois sous plusieurs formes, erreurs lisibles', () => {
  assert.deepEqual(ordered('a').commande, { lien: 'https://example.org/p', campagne: 'Fables', montant: 90, commandeLe: '2026-11-05', livraison: '2027-03' });
  assert.deepEqual(validateItem(ordered('a')), []);
  assert.deepEqual(['2027-03', '3/2027', 'Août 2027', ''].map(parseMonth), ['2027-03', '2027-03', '2027-08', null]);
  assert.throws(() => readOrder({ livraison: 'bientôt' }), /Mois de livraison/);
  assert.throws(() => readOrder({ montant: 'beaucoup' }), /^Error: Montant illisible/);
  assert.throws(() => readOrder({ lien: 'javascript:alert(1)' }), /Le lien/);
  assert.equal(readOrder({ montant: '1 250,50' }).montant, 1250.5);
  assert.equal(placeOrder(book('a', { possession: 'wishlist', souhait: { envie: 1 } }), {}, D).souhait, undefined);
});

test('Retard : seulement une fois le mois annoncé passé', () => {
  const item = ordered('a');
  assert.deepEqual([isLate(item, '2027-03-31'), isLate(item, '2027-04-01')], [false, true]);
  assert.deepEqual([deliveryText(item, D), deliveryText(item, '2027-04-01')], ['prévu en mars 2027', 'annoncé pour mars 2027, en retard']);
});

test('Arrivé : possédé, daté de la commande ; le montant n\'est le prix payé que d\'un objet seul', () => {
  const alone = receiveOrder(ordered('a'), D, { alone: true });
  assert.deepEqual([alone.possession, alone.manuel, alone.commande.recu], ['possede', { dateAchat: '2026-11-05', prixPaye: 90 }, D]);
  assert.equal(receiveOrder(ordered('a'), D).manuel.prixPaye, undefined);
  assert.deepEqual(validateItem(alone), []);
  assert.throws(() => receiveOrder(book('b'), D));
});

test('Campagne : le montant compte une fois, avant comme après l\'arrivée', () => {
  const items = [ordered('a'), ordered('b'), receiveOrder(ordered('c'), D)];
  assert.equal(campaignMembers(items, items[0]).length, 3);
  assert.deepEqual(awaitedSummary(items), { objets: 2, commandes: 1, engage: 90, sansMontant: 0 });
  assert.deepEqual(orderSpending(items), [{ date: '2026-11-05', montant: 90 }]);
  assert.deepEqual([yearStats(items, 2026).depense, yearStats(items, 2027).depense, monthlySpending(items, 2026)[10]], [90, 0, 90]);
  const all = items.map((item) => (item.possession === 'attendu' ? receiveOrder(item, D) : item));
  assert.equal(yearStats(all, 2026).depense, 90);
  assert.equal(collectionHistory(all).years[0].depense, 90);
  assert.equal(yearStats([receiveOrder(ordered('a'), D, { alone: true })], 2026).depense, 90, 'pas deux fois');
  assert.equal(yearStats(all.map((item, i) => (i ? item : { ...item, manuel: { ...item.manuel, prixPaye: 30 } })), 2026).depense, 90, 'un prix saisi se déduit');
});

test('Campagne modifiée : les autres objets suivent et gardent leur jour d\'arrivée', () => {
  const others = [ordered('b'), receiveOrder(ordered('c'), D)];
  const next = placeOrder(ordered('a'), { ...details, livraison: '2027-09' }, D);
  const changed = alignCampaign(others, next.commande);
  assert.deepEqual(changed.map(({ commande }) => [commande.livraison, commande.recu]), [['2027-09', undefined], ['2027-09', D]]);
  assert.deepEqual(alignCampaign(changed, next.commande), []);
});

test('Objet scanné à l\'arrivée : la notice complète, sans remplacer ; la bannière cède à la couverture', () => {
  const item = { ...ordered('Mon titre'), sources: [{ nom: 'ulule', date: D, champs: ['couvertureUrl'] }], dos: { couleur: '#112233' } };
  item.meta = { ...item.meta, couvertureUrl: 'https://example.org/banniere.jpg' };
  const notice = book('x', { meta: { titre: 'Autre titre', auteurs: ['A'], couvertureUrl: 'https://example.org/c.jpg' }, ids: { isbn: '9782012101333' }, sources: [{ nom: 'bnf', date: D, champs: ['titre', 'auteurs', 'couvertureUrl', 'isbn'] }] });
  const next = receiveWith(item, notice, D, { alone: true });
  assert.deepEqual([next.id, next.meta.titre, next.meta.auteurs, next.meta.couvertureUrl, next.ids.isbn, next.dos], ['Mon titre', 'Mon titre', ['A'], 'https://example.org/c.jpg', '9782012101333', {}]);
  assert.deepEqual(next.sources, [{ nom: 'ulule', date: D, champs: [] }, { nom: 'bnf', date: D, champs: ['auteurs', 'couvertureUrl', 'isbn'] }]);
  const own = { ...item, sources: [{ nom: 'manuel', date: D, champs: ['couvertureUrl'] }] };
  assert.equal(receiveWith(own, notice, D).meta.couvertureUrl, 'https://example.org/banniere.jpg');
});

test('Attendu : ni chez moi, ni manquant ; « Déjà commandé » avant la wishlist ; place gardée', () => {
  const tome = (n, possession) => book(`t${n}`, { type: 'bd', possession, meta: { titre: 'S', serie: 'S', tome: String(n) }, ...(possession === 'attendu' ? { commande: { commandeLe: D } } : {}) });
  const items = [tome(1, 'possede'), tome(2, 'attendu'), tome(4, 'possede')];
  assert.equal(filterItems(items, { possession: 'chez_moi' }).length, 2);
  const [series] = missingTomes(items);
  assert.deepEqual([series.attendus, series.manquants], [[2], [3]]);
  assert.equal([...reservedPlaces(items).values()][0].length, 2);
  assert.equal(verdictAcross([{ library: { id: 'l' }, items: [tome(2, 'attendu'), tome(2, 'wishlist')] }], (list) => list).kind, 'attendu');
});

test('Possession changée à la main ou en masse : la commande suit', () => {
  const [{ after }] = applyBulk([book('a')], 'possession', 'attendu', D).changed;
  assert.deepEqual(after.commande, { commandeLe: D });
  assert.equal(applyBulk([after], 'possession', 'possede', D).changed[0].after.commande.recu, D);
  assert.equal(applyBulk([after], 'possession', 'wishlist', D).changed[0].after.commande, undefined);
  assert.equal(applyBulk([after], 'possession', 'emprunte', D).changed[0].after.commande, undefined);
  assert.deepEqual(applyEdit(book('a'), { possession: 'attendu' }, D).commande, {}, 'S86 : pas de date de commande devinée');
  assert.equal(applyEdit(after, { possession: 'possede' }, D).commande.recu, D);
  assert.equal(applyEdit(ordered('a'), { titre: 'b' }, D).commande.montant, 90);
});

test('Page d\'une campagne (échantillons réels) et adresse seule', async () => {
  const got = campaignFromPage(await sample('page-gameontabletop.html'), 'https://www.gameontabletop.com/cf6159/imperium-horizons.html?x=1');
  assert.deepEqual([got.titre, got.editeur, got.source, got.lien], ['Imperium - Horizons', 'Origames', 'gameontabletop', 'https://www.gameontabletop.com/cf6159/imperium-horizons.html']);
  assert.match(got.couvertureUrl, /^https:.*\.jpg$/);
  assert.equal(campaignFromPage(await sample('page-ulule.html'), 'https://fr.ulule.com/thorgal-le-jeu-de-role/').titre, 'Thorgal, le jeu de rôle');
  assert.equal(campaignFromUrl('https://www.gameontabletop.com/cf6132/l-avenement.html').titre, 'L\'avenement');
  assert.deepEqual(campaignFromUrl('https://www.kickstarter.com/projects/someone/great-game?ref=abc'), { lien: 'https://www.kickstarter.com/projects/someone/great-game', titre: 'Great game', source: null });
  assert.equal(campaignFromUrl('https://gamefound.com/en/projects/someone/great-game').titre, 'Great game');
  assert.equal(isCampaignPage('https://ulule.com.example.org/x'), false);
});

test('S58 : campagne lue par le relais ; Kickstarter et Gamefound jamais', async (t) => {
  const url = 'https://fr.ulule.com/thorgal-le-jeu-de-role/?ref=x';
  const json = await sample('ulule-projet.json');
  const project = campaignFromUlule(JSON.parse(json), url);
  assert.deepEqual([project.titre, project.editeur, project.livraison, project.lien], ['Thorgal, le jeu de rôle', 'Don\'t Panic Games', '2027-01', 'https://fr.ulule.com/thorgal-le-jeu-de-role/']);
  assert.equal(campaignTarget(url), 'https://api.ulule.com/v1/projects/thorgal-le-jeu-de-role');
  assert.equal(campaignTarget('https://gameontabletop.com/cf6159/imperium-horizons.html?a=1'), 'https://www.gameontabletop.com/cf6159/imperium-horizons.html');
  assert.equal(campaignTarget('https://www.kickstarter.com/projects/a/b'), null);
  assert.equal(campaignTarget('https://gamefound.com/en/projects/a/b'), null);
  let reply = new Response(json);
  t.mock.method(globalThis, 'fetch', async () => reply);
  assert.equal((await readCampaign(url, 'https://relais.example/')).titre, 'Thorgal, le jeu de rôle');
  reply = new Response('chemin', { status: 400 });
  await assert.rejects(readCampaign(url, 'https://relais.example/'), /redéployer/);
  reply = new Response('<html>');
  await assert.rejects(readCampaign(url, 'https://relais.example/'), /pas une fiche de projet/);
});
