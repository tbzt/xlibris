// S153 : compléter depuis une page gardée. GRoG d'un clic, boutiques par le relais.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { gainText, isGrogPage, itemForPage, pagesProgress, readInto, shopPageOf, speaksOf, toCopyAgain, toReadFirst, toReadPages } from '../js/pages.js';
import { BOOKMARKLET_SOURCE, CLIP_PREFIX } from '../js/pageclip.js';
import { contributionsOf } from '../js/roles.js';
import { validateItem } from '../js/schema.js';
import { fromClip, pageToFields } from '../js/sources/productpage.js';
import { checkTarget } from '../worker/relay.js';

const DAY = '2026-12-28';
const text = (file) => readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8');
const GROG = 'https://www.legrog.org/jeux/te-deum/te-deum-fr';
const grog = async (url = GROG) => fromClip(CLIP_PREFIX + JSON.stringify({ v: 1, url, html: await text('grog-te-deum.html') }))[0];
const game = (extra = {}) => ({
  id: 'x', type: 'jdr', possession: 'possede', supports: ['papier'], ids: { pageUrl: GROG }, lecture: { statut: null },
  meta: { titre: 'Te Deum pour un massacre', auteurs: ['Jean-Philippe Jaworski'] }, sources: [{ nom: 'grog', date: '2026-01-01', champs: ['titre', 'auteurs', 'pageUrl'] }], ...extra,
});

test('Une page du GRoG complète la fiche : noms ajoutés, champs vides à valider, rien de remplacé, et plus à recopier', async () => {
  const item = game();
  assert.equal(toCopyAgain([item]).length, 1);
  const next = readInto(item, await grog(), DAY);
  assert.ok(contributionsOf(next).some(({ role }) => role === 'illustrateur'));
  assert.deepEqual([next.meta.titre, next.meta.auteurs, next.meta.editeur], [item.meta.titre, item.meta.auteurs, undefined]);
  assert.ok(next.trouve.champs.editeur && next.trouve.sources.every(({ nom }) => nom === 'grog'));
  assert.equal(next.recherches.page, DAY);
  assert.deepEqual(validateItem(next), []);
  assert.equal(toCopyAgain([next]).length, 0);
  assert.match(gainText(item, next), /noms? notés?, \d+ champs? à valider/);
  assert.equal(gainText(next, readInto(next, await grog(), DAY)), 'rien de nouveau');
});

test('Une page sans autre nom que les auteurs ne revient pas dans la liste', async () => {
  const page = await grog();
  const bare = { ...page, fields: { ...page.fields, meta: { titre: page.fields.meta.titre } } };
  assert.equal(toCopyAgain([readInto(game(), bare, DAY)]).length, 0);
});

test('Des contributeurs saisis à la main et une valeur refusée restent tels quels ; une réponse qui attend aussi', async () => {
  const mine = [{ nom: 'Bo Lind', role: 'traducteur' }];
  const item = game({ meta: { ...game().meta, contributions: mine }, sources: [{ nom: 'manuel', date: DAY, champs: ['contributions'] }], trouve: { date: DAY, champs: { editeur: 'Autre' }, sources: [{ nom: 'bnf', date: DAY, champs: ['editeur'] }] } });
  const next = readInto(item, await grog(), DAY, { refused: (field) => field === 'annee' });
  assert.deepEqual(next.meta.contributions, mine);
  assert.equal(next.trouve.champs.editeur, 'Autre');
  assert.equal(next.trouve.champs.annee, undefined);
  assert.deepEqual(next.trouve.sources.find(({ nom }) => nom === 'bnf').champs, ['editeur']);
});

test('La page reçue va à sa fiche, jamais à une autre', async () => {
  const page = await grog();
  const other = game({ id: 'y', ids: { pageUrl: 'https://www.legrog.org/jeux/autre' }, meta: { titre: 'Autre chose' } });
  const byCode = game({ id: 'z', ids: { isbn: page.fields.ids.isbn } });
  assert.equal(itemForPage([other, byCode], page, 'https://www.legrog.org/ailleurs', other).id, 'z');
  assert.equal(itemForPage([other], page, 'https://www.legrog.org/ailleurs', other), null);
  assert.equal(speaksOf(other, page, GROG, { loose: true }), false);
  const plain = game({ ids: {} });
  assert.equal(speaksOf(plain, page, GROG), false);
  assert.equal(speaksOf(plain, page, GROG, { loose: true }), true, 'ouverte depuis la fiche, le titre suffit');
  const berlin = game({ ids: {}, meta: { titre: 'Shadowrun : Berlin 2080', gamme: 'Shadowrun' } });
  const shop = (titre) => ({ source: 'philibert', fields: { meta: { titre }, ids: {} } });
  assert.equal(speaksOf(berlin, shop('Shadowrun : Écran du meneur'), null, { loose: true }), false, 'la gamme seule ne suffit pas');
  assert.equal(speaksOf(berlin, shop('Shadowrun 6 - Berlin 2080'), null, { loose: true }), true);
  const linked = readInto(plain, page, DAY);
  assert.ok(isGrogPage(linked.ids.pageUrl) && linked.sources[0].champs.includes('pageUrl'));
});

test('Pages de boutique : adresses que le relais admet, GRoG exclu, reprise là où l\'on en était', () => {
  const at = (pageUrl, recherches) => game({ ids: { pageUrl }, recherches });
  const phil = 'https://www.philibertnet.com/fr/jeux/1-x-978.html';
  const kept = [at(`${phil}?utm=1#a`), at('https://shop.black-book-editions.fr/produit/12/3/x'), at(phil, { page: DAY })];
  assert.equal(shopPageOf(kept[0]), phil);
  for (const item of kept) assert.ok(checkTarget(shopPageOf(item)).url);
  for (const url of [GROG, 'https://www.philibertnet.com/fr/943-gamme', 'pas une adresse', undefined]) assert.equal(shopPageOf(at(url)), null);
  assert.equal(toReadFirst(kept).length, 2);
  assert.equal(toReadPages(kept, null).length, 0);
  assert.equal(toReadPages(kept, '0001-01-01').length, 2);
  assert.equal(toReadPages(kept, '2027-01-01').length, 3);
  assert.deepEqual(pagesProgress(kept, '0001-01-01'), { total: 3, faites: 1 });
});

test('Page de Philibert : ses illustrateurs rejoignent la fiche', async () => {
  const url = 'https://www.philibertnet.com/fr/x.html';
  const fields = pageToFields(await text('page-philibert-jdr-systeme.html'), url);
  const next = readInto(game({ ids: { pageUrl: url }, meta: { titre: fields.meta.titre } }), { source: 'philibert', fields }, DAY);
  assert.ok(next.meta.contributions.some(({ role }) => role === 'illustrateur'));
  assert.ok(next.sources.find(({ nom }) => nom === 'philibert').champs.includes('contributions'));
  assert.deepEqual(validateItem(next), []);
});

test('Favori : n\'envoie la page qu\'à l\'application où il a été fait, sinon copie comme avant', () => {
  assert.match(BOOKMARKLET_SOURCE, /postMessage\(\{xlibris:'page',texte:t\},''\)/); // ici, sans adresse : la branche ne s'ouvre pas
  assert.ok(!BOOKMARKLET_SOURCE.includes("'*'"));
});
