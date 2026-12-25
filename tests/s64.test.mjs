import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PUBLIC_FIELDS, buildShowcase, fingerprint, isBnfCover, isShowcaseId, newShowcaseId, publicCover, publicLink, publicVolume, readShowcase, wishes } from '../js/showcase.js';

const D = '2026-12-22';
const BNF = 'https://openapi.bnf.fr/couverture/image/image/recupererImage?idArk=ark:/12148/cb1&couverture=1';
const SECRET = 'SECRET';
/** Un volume dont chaque champ privé porte un mot reconnaissable. */
const full = (id = 'a', rest = {}) => ({
  id: `${SECRET}-${id}`, type: 'jdr', possession: 'wishlist', supports: ['papier'],
  meta: { titre: 'Lanternes', sousTitre: 'Écran', tome: '2', auteurs: ['A. Fictif'], editeur: 'Fictif', annee: 2009, gamme: SECRET, collection: SECRET, couvertureUrl: BNF, prixInitial: { montant: 4242, devise: 'EUR', source: SECRET } },
  ids: { isbn: SECRET, pageUrl: `https://${SECRET}.example` }, souhait: { envie: 1, prixVise: 25, lien: 'https://boutique.example/p?id=7&utm_source=x&token=SECRET#SECRET' },
  manuel: { notes: SECRET, emplacement: SECRET, prixPaye: 4242, photoCouverture: SECRET }, etiquettes: [SECRET], avis: { note: 5, texte: SECRET }, lecture: { statut: 'lu', fin: SECRET },
  prets: [{ a: SECRET }], commande: { campagne: SECRET }, sources: [{ nom: SECRET }], preuves: { titre: [SECRET] }, univers: { valeur: SECRET }, dates: { ajout: SECRET }, champFutur: SECRET, ...rest,
});

test('Liste blanche : aucun champ privé ne sort, même inconnu, même avec toutes les options', () => {
  const showcase = buildShowcase([full()], { titre: 'Mes envies', prix: true, liens: true }, D);
  const text = JSON.stringify(showcase);
  assert.equal(text.includes(SECRET), false, text);
  assert.equal(text.includes('4242'), false);
  assert.deepEqual(Object.keys(showcase).sort(), ['format', 'publieLe', 'titre', 'volumes']);
  assert.deepEqual(Object.keys(showcase.volumes[0]), PUBLIC_FIELDS);
});

test('Prix visé et lien : seulement s\'ils sont demandés', () => {
  const plain = publicVolume(full());
  assert.equal('prixVise' in plain || 'lien' in plain, false);
  const open = publicVolume(full(), { prix: true, liens: true });
  assert.deepEqual([open.prixVise, open.lien], [25, 'https://boutique.example/p?id=7']);
  assert.deepEqual(['javascript:alert(1)', 'data:text/html,x', '', null].map(publicLink), [null, null, null, null]);
  assert.equal(publicLink('https://moi:motdepasse@site.example/x'), 'https://site.example/x');
});

test('Couvertures : celles de tous les sites ; ni photo personnelle, ni adresse locale, ni jeton', () => {
  for (const url of [BNF, 'https://covers.openlibrary.org/b/1.jpg', 'https://books.google.com/books/content?id=x&img=1&imgtk=y']) assert.equal(publicCover(url), url);
  assert.deepEqual([BNF, 'https://covers.openlibrary.org/b/1.jpg', null].map(isBnfCover), [true, false, false]);
  for (const url of ['http://openapi.bnf.fr/x', 'data:image/jpeg;base64,AAAA', 'blob:https://x.example/1', 'https://localhost/x.jpg', 'https://192.168.1.2/x.jpg', 'https://nas.local/x.jpg', 'https://moi:secret@x.example/1.jpg', 'https://x.example/1.jpg?token=abc', undefined]) assert.equal(publicCover(url), null, String(url));
});

test('Wishlist seulement, sans les volumes écartés ; refus lisibles', () => {
  const items = [full('a'), full('b', { possession: 'possede' }), full('c', { possession: 'attendu' }), full('d', { souhait: { envie: 3 } })];
  assert.equal(wishes(items).length, 2);
  assert.equal(buildShowcase(items, { titre: 'X', exclus: [`${SECRET}-a`] }, D).volumes.length, 1);
  assert.throws(() => buildShowcase([], { titre: 'X' }, D), /Aucun volume/);
  assert.throws(() => buildShowcase(items, { titre: ' ' }, D), /titre/);
  assert.throws(() => buildShowcase(Array.from({ length: 1001 }, (_, i) => full(i)), { titre: 'X' }, D), /1000 volumes/);
  assert.throws(() => buildShowcase([full('a', { meta: { titre: 'x'.repeat(950_000) } })], { titre: 'X' }, D), /trop lourde/);
});

test('Empreinte : change avec le contenu, pas avec la date', () => {
  const one = buildShowcase([full()], { titre: 'X' }, D);
  assert.equal(fingerprint(one), fingerprint(buildShowcase([full()], { titre: 'X' }, '2027-01-01')));
  assert.notEqual(fingerprint(one), fingerprint(buildShowcase([full()], { titre: 'X', prix: true }, D)));
});

test('Lecture par un visiteur : le contenu est relu, rien d\'actif ne passe', () => {
  const showcase = buildShowcase([full()], { titre: 'X', prix: true, liens: true }, D);
  assert.equal(readShowcase(showcase).volumes[0].titre, 'Lanternes');
  const forged = readShowcase({ format: 1, titre: 'X', publieLe: 'n\'importe', volumes: [{ titre: 'A', lien: 'javascript:alert(1)', couverture: 'javascript:alert(1)', auteurs: 'x', envie: 9 }, { titre: 3 }, null] });
  assert.deepEqual([forged.publieLe, forged.volumes], [null, [{ titre: 'A', mot: null, sousTitre: null, tome: null, editeur: null, categorie: 'Volumes', auteurs: [], annee: null, envie: null, couverture: null, prixVise: null, lien: null }]]);
  for (const data of [undefined, null, {}, { format: 2, titre: 'X', volumes: [] }]) assert.equal(readShowcase(data), null);
});

test('Identifiant au hasard ; la page publique ne charge ni l\'application ni la connexion', async () => {
  const ids = new Set(Array.from({ length: 50 }, () => newShowcaseId()));
  assert.ok(ids.size === 50 && [...ids].every(isShowcaseId));
  assert.equal(isShowcaseId('../users/x'), false);
  const read = (file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8');
  const [page, script, view] = await Promise.all(['vitrine.html', 'js/vitrine.js', 'js/ui/showcase-view.js'].map(read));
  assert.match(page, /noindex/);
  for (const code of [script, view]) assert.doesNotMatch(code, /store\.js|firebase-auth|innerHTML/);
});
