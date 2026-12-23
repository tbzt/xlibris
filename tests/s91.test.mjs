// S91 : Apposer — l'ex-libris apposé et « De main en main » (docs/proposition-ressenti.md § 3 C).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { friendVolume } from '../js/circle.js';
import { affix, cleanHands, handText, handsOf, hasHands, unaffix, withHands, withReturnNote } from '../js/hands.js';
import { applyEdit, giveBack, lend } from '../js/item-edit.js';
import { validateItem } from '../js/schema.js';
import { anthologyVolume, publicVolume } from '../js/showcase.js';

const book = (more = {}) => ({
  id: 'v1', type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: 'Titre', auteurs: ['A'] }, lecture: { statut: null }, sources: [],
  dates: { ajout: '2026-01-05T10:00:00.000Z', maj: '2026-01-05T10:00:00.000Z' }, ...more,
});
const kinds = (item) => handsOf(item).map(({ kind, date }) => `${kind} ${date ?? '—'}`);

test('Apposer puis retirer : seule la date d\'apposition change', () => {
  const affixed = affix(book(), '2026-12-23');
  assert.deepEqual(affixed.vignette, { apposee: '2026-12-23' });
  assert.deepEqual(validateItem(affixed), []);
  assert.deepEqual(unaffix(affixed), book());
});

test('Lignes dans l\'ordre ; sans date d\'abord ; achat plutôt que catalogue ; aucune date devinée', () => {
  const item = book({
    mains: [{ lien: 'offert', nom: 'Hélène', date: '2025-12-24' }, { lien: 'herite', nom: 'Grand-père' }],
    prets: [{ a: 'Camille', depuis: '2026-02-01', rendu: '2026-03-01', mot: 'Merci !' }],
    emprunts: [{ lieu: 'Médiathèque', depuis: '2024-05-01', rendu: '2024-05-20' }],
  });
  assert.deepEqual(kinds(item), ['mention —', 'emprunt 2024-05-01', 'mention 2025-12-24', 'catalogue 2026-01-05', 'pret 2026-02-01']);
  assert.deepEqual(kinds(book({ manuel: { dateAchat: '2025-06-01' } })), ['achat 2025-06-01'], 'l\'achat remplace l\'entrée au catalogue');
  assert.equal(handsOf(item).at(-1).mot, 'Merci !');
});

test('Mentions lisibles', () => {
  assert.equal(handText({ lien: 'offert', nom: 'Hélène' }), 'Offert par Hélène');
  assert.equal(handText({ lien: 'herite', nom: 'Grand-père' }), 'Hérité de Grand-père');
  assert.equal(handText({ lien: 'occasion', nom: 'bouquiniste de Lyon' }), 'Acheté d\'occasion : bouquiniste de Lyon');
  assert.equal(handText({ lien: 'occasion' }), 'Acheté d\'occasion');
});

test('Le bloc a lieu pour un volume possédé ou emprunté ; ni souhait, ni commande', () => {
  assert.equal(hasHands(book()), true);
  assert.equal(hasHands(book({ possession: 'emprunte', emprunt: { lieu: 'Médiathèque', depuis: '2026-12-01' } })), true);
  assert.equal(hasHands(book({ possession: 'wishlist' })), false);
  assert.equal(hasHands(book({ possession: 'attendu' })), false);
  const borrowed = book({ possession: 'emprunte', emprunt: { lieu: 'Médiathèque', depuis: '2026-12-01', rendu: null } });
  assert.deepEqual(kinds(borrowed), ['emprunt 2026-12-01'], 'pas d\'entrée au catalogue : il n\'est pas à soi');
});

test('Formulaire : lignes vides retirées, champ absent sans mention ; validation', () => {
  assert.deepEqual(cleanHands([{ lien: 'offert', nom: '  Hélène  ', date: '' }, { lien: 'vole', nom: 'x' }]), [{ lien: 'offert', nom: 'Hélène' }]);
  assert.equal('mains' in withHands(book({ mains: [{ lien: 'offert' }] }), []), false);
  assert.deepEqual(validateItem(book({ mains: [{ lien: 'vole' }] })), ['mains invalides']);
  assert.deepEqual(validateItem(book({ mains: [{ lien: 'offert', nom: 'x'.repeat(81) }] })), ['mains invalides']);
  assert.deepEqual(validateItem(book({ mains: Array.from({ length: 11 }, () => ({ lien: 'offert' })) })), ['mains invalides']);
  assert.deepEqual(validateItem(book({ vignette: { apposee: 'hier' } })), ['vignette : date d\'apposition attendue']);
});

test('Mot au retour : noté, retiré, trop long refusé ; le prêt reste valide', () => {
  const returned = giveBack(lend(book(), 'Camille', '2026-02-01'), '2026-03-01');
  const said = withReturnNote(returned, 0, '  Dévoré en deux jours  ');
  assert.equal(said.prets[0].mot, 'Dévoré en deux jours');
  assert.deepEqual(validateItem(said), []);
  assert.equal('mot' in withReturnNote(said, 0, '').prets[0], false);
  assert.deepEqual(validateItem({ ...said, prets: [{ ...said.prets[0], mot: 'x'.repeat(301) }] }), ['mot de retour trop long']);
});

test('Vie privée : ni vignette, ni mains, ni mot de retour hors de la bibliothèque', () => {
  const item = affix(book({
    mains: [{ lien: 'offert', nom: 'Hélène', date: '2025-12-24' }],
    prets: [{ a: 'Camille', depuis: '2026-02-01', rendu: '2026-03-01', mot: 'Merci' }],
  }), '2026-12-23');
  const leaked = (value) => /Hélène|Camille|Merci|2026-12-23|mains|vignette/.test(JSON.stringify(value));
  assert.equal(leaked(friendVolume(item, { salles: ['livres', 'bd', 'musique', 'films', 'jeux'], envies: true })), false);
  assert.equal(leaked(publicVolume({ ...item, possession: 'wishlist' }, { prix: true, liens: true })), false);
  assert.equal(leaked(anthologyVolume(item, 'Mon mot')), false);
});

test('Un volume modifié dans « Modifier » garde sa vignette, ses mains et les champs qu\'il ne connaît pas', () => {
  const item = affix(book({ mains: [{ lien: 'offert', nom: 'Hélène' }], champFutur: { x: 1 } }), '2026-12-23');
  const next = applyEdit(item, { titre: 'Autre titre' }, '2026-12-23');
  assert.deepEqual([next.vignette, next.mains, next.champFutur], [item.vignette, item.mains, item.champFutur]);
});
