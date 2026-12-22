// Relais Cloudflare Worker : contrôle des adresses et des origines (sans réseau).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import relay, { allowedOrigin, checkTarget } from '../worker/relay.js';

test('Relais : sites et chemins admis', () => {
  assert.ok(checkTarget('https://shop.black-book-editions.fr/produit/135660PHY/0/a/b').url);
  assert.ok(checkTarget('https://www.philibertnet.com/fr/iello/181602-le-dilemme-de-la-reine-3701551706799.html').url);
  assert.ok(checkTarget('https://www.legrog.org/jeux/earthdawn').url);
  assert.ok(checkTarget('https://www.legrog.org/recherche?q=9782386781421').url);
  assert.ok(checkTarget('https://www.gameontabletop.com/cf6159/imperium-horizons.html').url); // S58
  assert.ok(checkTarget('https://api.ulule.com/v1/projects/thorgal-le-jeu-de-role').url);
  assert.match(checkTarget('https://www.gameontabletop.com/crowdfunding.php').error, /chemin/);
  assert.match(checkTarget('https://api.ulule.com/v1/search/projects?q=x').error, /chemin/);
  assert.match(checkTarget('https://api.ulule.com/v1/projects/x/orders').error, /chemin/);
  assert.match(checkTarget('https://fr.ulule.com/thorgal-le-jeu-de-role/').error, /site/);
  assert.match(checkTarget('https://www.legrog.org/forum/x').error, /chemin/);
  assert.match(checkTarget('https://www.philibertnet.com/fr/recherche?search_query=x').error, /chemin/);
  assert.match(checkTarget('https://shop.black-book-editions.fr/graphql').error, /chemin/);
  assert.match(checkTarget('http://shop.black-book-editions.fr/produit/1').error, /site/); // http
  assert.match(checkTarget('https://evil.example/produit/').error, /site/);
  assert.match(checkTarget('https://shop.black-book-editions.fr.evil.example/produit/x').error, /site/);
  assert.match(checkTarget('pas une adresse').error, /illisible/);
  assert.equal(checkTarget('https://shop.black-book-editions.fr/produit/1#x').url, 'https://shop.black-book-editions.fr/produit/1');
});

test('Relais : origines admises', () => {
  assert.equal(allowedOrigin('https://tbzt.github.io'), 'https://tbzt.github.io');
  assert.equal(allowedOrigin('http://localhost:8017'), 'http://localhost:8017');
  assert.equal(allowedOrigin('https://tbzt.github.io.evil.example'), null);
  assert.equal(allowedOrigin('https://autre.github.io'), null);
  assert.equal(allowedOrigin(null), null);
});

test('Relais : refus avant tout appel réseau', async () => {
  const call = (url, origin, method = 'GET') => relay.fetch(new Request(`https://relais.example/?url=${encodeURIComponent(url)}`, { method, headers: origin ? { Origin: origin } : {} }));
  assert.equal((await call('https://shop.black-book-editions.fr/produit/1', null)).status, 403);
  assert.equal((await call('https://shop.black-book-editions.fr/produit/1', 'https://tbzt.github.io', 'POST')).status, 405);
  const refused = await call('https://evil.example/', 'https://tbzt.github.io');
  assert.equal(refused.status, 400);
  assert.equal(refused.headers.get('Access-Control-Allow-Origin'), 'https://tbzt.github.io'); // l'application lit le motif
});
