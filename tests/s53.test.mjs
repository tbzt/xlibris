// S53 : confiance dans les fiches — accords, désaccords, choix de l'utilisateur, notice remplacée.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contradicts, disagreements, evidence, fieldState, otherCovers, settleField, trustSummary } from '../js/evidence.js';
import { applyEdit } from '../js/item-edit.js';
import { buildItem, mergeCandidates } from '../js/merge.js';
import { compareToSources, replaceNotice } from '../js/recheck.js';
import { validateItem } from '../js/schema.js';

const pick = (source, meta, ids = {}) => ({ source, confidence: 1, fields: { meta, ids } });
const picks = {
  bnf: pick('bnf', { titre: 'Astérix et le chaudron', auteurs: ['René Goscinny'], editeur: 'France loisirs', annee: 2000, couvertureUrl: 'https://bnf/1' }, { bnfArk: 'ark:/1' }),
  openlibrary: pick('openlibrary', { titre: 'Astérix et le Chaudron', auteurs: ['Goscinny'], editeur: 'Dargaud', annee: 1969, couvertureUrl: 'https://ol/1' }),
};
const build = (choice = picks) => ({ ...buildItem(mergeCandidates(choice, 'livre', '2026-12-22'), { type: 'bd', possession: 'possede' }), id: 'a' });

test('Contradiction : ce qui compte, pas ce qui varie d\'un catalogue à l\'autre', () => {
  assert.equal(contradicts('annee', 2006, 2007), false); // dépôt légal ou parution
  assert.equal(contradicts('annee', 2000, 1969), true);
  assert.equal(contradicts('pages', 332, 340), false);
  assert.equal(contradicts('pages', 633, 542), true);
  assert.equal(contradicts('editeur', 'Éd. du Seuil', 'Seuil'), false);
  assert.equal(contradicts('editeur', 'Librairie générale française', 'Le Livre de Poche'), false);
  assert.equal(contradicts('editeur', 'Pocket', 'JC Lattès'), true);
  assert.equal(contradicts('auteurs', ['Eiichirō Oda'], ['尾田栄一郎']), false); // autre écriture, même personne
  assert.equal(contradicts('auteurs', ['Paul Jaquays'], ['staff']), false);
  assert.equal(contradicts('auteurs', ['Émile Zola'], ['Victor Hugo']), true);
  assert.equal(contradicts('titre', 'Dune', 'Dune, le messie'), false);
  assert.equal(contradicts('titre', 'New Moscou', 'New Moscow'), true);
  assert.equal(contradicts('langue', undefined, 'fr'), false);
});

test('Fusion : la valeur écartée et l\'accord sont gardés', () => {
  const item = build();
  assert.deepEqual([item.meta.annee, item.meta.editeur], [2000, 'France loisirs']);
  assert.deepEqual(item.preuves.annee, [{ source: 'bnf', valeur: 2000 }, { source: 'openlibrary', valeur: 1969 }]);
  assert.deepEqual(disagreements(item).map(({ field }) => field), ['editeur', 'annee']);
  assert.equal(fieldState(item, 'titre'), 'confirme');
  assert.equal(fieldState(item, 'annee'), 'desaccord');
  assert.deepEqual(otherCovers(item), [{ source: 'bnf', valeur: 'https://bnf/1' }]);
  assert.deepEqual(validateItem(item), []);
  assert.deepEqual(trustSummary(item), { confirme: 2, source: 0, desaccord: 2, vous: 0, deduit: 0, inconnu: 0 });
});

test('Sources d\'accord : aucune preuve encombrante ; une source qui ne fait que confirmer est nommée', () => {
  const merged = mergeCandidates({ bnf: pick('bnf', { titre: 'Dune', annee: 1970 }), sudoc: pick('sudoc', { titre: 'Dune', annee: 1970 }) }, 'livre', 'd');
  assert.equal('preuves' in merged, false);
  assert.deepEqual(merged.sources[1], { nom: 'sudoc', date: 'd', champs: [], accord: ['titre', 'annee'] });
});

test('Un tome nommé d\'après sa série n\'est pas un autre titre', () => {
  const { preuves } = evidence({ openlibrary: pick('openlibrary', { titre: 'One Piece' }) },
    { meta: { titre: 'Opération régicide', serie: 'One piece' }, sources: [{ nom: 'bnf', champs: ['titre', 'serie'] }] });
  assert.deepEqual(preuves, {});
});

test('Trancher : garder ou prendre ; le désaccord se tait, la trace reste', () => {
  const taken = settleField(build(), 'annee', 1969, 'd');
  assert.deepEqual([taken.meta.annee, fieldState(taken, 'annee')], [1969, 'choisi']);
  const kept = settleField(build(), 'annee', 2000, 'd');
  assert.deepEqual([kept.meta.annee, fieldState(kept, 'annee')], [2000, 'choisi']);
  assert.deepEqual(disagreements(kept).map(({ field }) => field), ['editeur']);
  assert.equal(kept.preuves.annee.length, 2);
});

test('Correction à la main : la valeur de la source reste connue', () => {
  const item = applyEdit(build({ bnf: picks.bnf }), { annee: '1999' }, 'd');
  assert.equal(fieldState(item, 'annee'), 'corrige');
  assert.deepEqual(item.preuves.annee, [{ source: 'bnf', valeur: 2000 }]);
  assert.deepEqual(disagreements(item), []);
  const typed = applyEdit({ ...item, meta: { titre: 'X' }, sources: [], preuves: undefined }, { tome: '3' }, 'd');
  assert.equal(fieldState(typed, 'tome'), 'saisi');
});

test('Couverture choisie : teinte et photo personnelle laissent la place', () => {
  const item = { ...build(), dos: { couleur: '#112233', largeur: 20 }, manuel: { etat: 'bon', photoCouverture: '2026-01-01' } };
  const next = settleField(item, 'couvertureUrl', 'https://bnf/1', 'd');
  assert.deepEqual([next.meta.couvertureUrl, next.dos, next.manuel], ['https://bnf/1', { largeur: 20 }, { etat: 'bon' }]);
  assert.equal(item.dos.couleur, '#112233'); // l'original n'est pas touché : « Annuler » le remet
});

test('Comparer une fiche ancienne : rien ne change dans les valeurs ; un autre ouvrage est signalé', () => {
  const old = { id: 'o', type: 'bd', possession: 'possede', supports: ['papier'], meta: { titre: 'Astérix et le chaudron', annee: 2000, editeur: 'Hachette' }, sources: [{ nom: 'manuel', champs: ['editeur'] }] };
  const { status, item } = compareToSources(old, { openlibrary: [picks.openlibrary] }, 'd');
  assert.equal(status, 'found');
  assert.deepEqual(item.meta, old.meta);
  assert.equal(item.controle, 'd');
  assert.deepEqual(disagreements(item).map(({ field }) => field), ['annee']); // l'éditeur est de votre main : pas de question
  assert.equal(compareToSources(old, { openlibrary: [pick('openlibrary', { titre: 'Superman' })] }, 'd').status, 'mismatch');
  assert.equal(compareToSources(old, {}, 'd').status, 'none');
});

test('Notice remplacée : l\'ancienne s\'en va, ce qui est à vous reste', () => {
  const wrong = {
    ...build({ bnf: pick('bnf', { titre: 'Lewis & Clark', auteurs: ['X'], annee: 2021, collection: 'Explora' }, { bnfArk: 'ark:/1' }) }),
    ids: { isbn: '9782344036846', bnfArk: 'ark:/1' }, manuel: { prixPaye: 10 }, lecture: { statut: 'lu' }, etiquettes: ['mer'], dos: { couleur: '#112233' },
  };
  const mine = applyEdit(wrong, { pages: '50' }, 'd');
  const right = pick('bnf', { titre: 'L\'appel du Pacifique', auteurs: ['Y'], annee: 2020 }, { bnfArk: 'ark:/2' });
  const next = replaceNotice(mine, { source: 'bnf', candidate: right }, { bnf: [picks.bnf, right] }, 'd');
  assert.deepEqual(next.meta, { titre: 'L\'appel du Pacifique', auteurs: ['Y'], annee: 2020, pages: 50 });
  assert.deepEqual(next.ids, { bnfArk: 'ark:/2', isbn: '9782344036846' });
  assert.deepEqual([next.manuel, next.lecture.statut, next.etiquettes], [{ prixPaye: 10 }, 'lu', ['mer']]);
  assert.equal(fieldState(next, 'pages'), 'saisi');
  assert.deepEqual(validateItem(next), []);
});

test('Preuves mal formées refusées', () => {
  assert.deepEqual(validateItem({ ...build(), preuves: { annee: 1969 } }), ['preuves invalides']);
});
