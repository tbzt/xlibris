import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit, currentLoan, giveBack, lend, markManual, parseNames, withDeducedUniverse } from '../js/item-edit.js';
import { createBackup, parseBackup } from '../js/backup.js';
import { filterItems } from '../js/search.js';

const item = {
  id: 'x1', type: 'livre', possession: 'possede', supports: ['papier'],
  meta: { titre: 'Germinal', auteurs: ['Émile Zola'], annee: 1983, couvertureUrl: 'https://example.org/a.jpg' },
  ids: { isbn: '9782253004226' },
  dos: { couleur: '#443322' },
  sources: [{ nom: 'bnf', date: '2026-12-19', champs: ['titre', 'auteurs', 'annee', 'isbn'] }],
  lecture: { statut: null },
};

test('applyEdit : champs corrigés, vidés, convertis ; provenance « manuel »', () => {
  const next = applyEdit(item, {
    titre: ' Germinal ', auteurs: 'Émile Zola, Henri Mitterand', annee: '1984', pages: '', serie: 'Les Rougon-Macquart',
    tome: '13', isbn: '978-2-253-00422-6', couvertureUrl: 'https://example.org/a.jpg', statut: 'lu', notes: 'Annoté',
  }, '2026-12-20');
  assert.equal(next.meta.titre, 'Germinal');
  assert.deepEqual(next.meta.auteurs, ['Émile Zola', 'Henri Mitterand']);
  assert.equal(next.meta.annee, 1984);
  assert.equal('pages' in next.meta, false);
  assert.equal(next.ids.isbn, '9782253004226');
  assert.equal(next.lecture.statut, 'lu');
  assert.equal(next.manuel.notes, 'Annoté');
  assert.equal(next.dos.couleur, '#443322', 'même couverture : teinte gardée');
  assert.deepEqual(next.sources.at(-1), { nom: 'manuel', date: '2026-12-20', champs: ['auteurs', 'annee', 'serie', 'tome'] });
  assert.equal(next.sources[0].nom, 'bnf');
});

test('applyEdit : nouvelle couverture → teinte à recalculer ; titre vide refusé ; nombre invalide refusé', () => {
  assert.equal(applyEdit(item, { couvertureUrl: 'https://example.org/b.jpg' }, 'd').dos.couleur, undefined);
  assert.throws(() => applyEdit(item, { titre: '  ' }, 'd'), /titre absent/);
  assert.throws(() => applyEdit(item, { annee: 'mille' }, 'd'), /annee : nombre attendu/);
  assert.throws(() => applyEdit(item, { couvertureUrl: 'javascript:alert(1)' }, 'd'), /lien http/);
});

test('markManual cumule les champs et garde une seule entrée « manuel »', () => {
  const once = markManual([], ['titre'], 'd1');
  assert.deepEqual(markManual(once, ['titre', 'tome'], 'd2'), [{ nom: 'manuel', date: 'd2', champs: ['titre', 'tome'] }]);
  assert.equal(markManual(once, [], 'd2'), once);
});

test('parseNames sépare virgules et points-virgules', () => {
  assert.deepEqual(parseNames('A, B ;C\n'), ['A', 'B', 'C']);
});

test('prêts : prêter, refuser un double prêt, rendre, historique', () => {
  const lent = lend(item, ' Julien ', '2026-12-01');
  assert.deepEqual(currentLoan(lent), { a: 'Julien', depuis: '2026-12-01', rendu: null });
  assert.throws(() => lend(lent, 'Marie', '2026-12-02'), /déjà prêté/);
  assert.throws(() => lend(item, ' ', '2026-12-02'), /à qui/);
  const back = giveBack(lent, '2026-12-19');
  assert.equal(currentLoan(back), null);
  assert.deepEqual(back.prets, [{ a: 'Julien', depuis: '2026-12-01', rendu: '2026-12-19' }]);
  assert.equal(currentLoan(lend(back, 'Marie', '2026-12-20')).a, 'Marie');
  assert.deepEqual(filterItems([lent, { ...item, id: 'x2' }], { pret: 'oui' }).map(({ id }) => id), ['x1']);
  assert.deepEqual(filterItems([lent, { ...item, id: 'x2' }], { pret: 'non' }).map(({ id }) => id), ['x2']);
});

test('sauvegarde : photos exportées, relues et vérifiées', () => {
  const photo = 'data:image/jpeg;base64,/9j/4AAQ';
  const { photos } = parseBackup(createBackup([item], {}, { x1: photo }));
  assert.deepEqual(photos, { x1: photo });
  // S59 : une photo inutilisable est ignorée et comptée, elle n'empêche plus de restaurer les volumes.
  for (const photos of [{ autre: photo }, { x1: 'https://example.org/a.jpg' }]) {
    const read = parseBackup(createBackup([item], {}, photos));
    assert.deepEqual([read.items.length, read.photos, read.photosIgnorees], [1, {}, 1]);
  }
  assert.deepEqual(parseBackup(JSON.stringify({ format: 'bibliotheque', version: 1, items: [item] })).photos, {});
});

test('applyEdit : prix d\'origine modifié en euros, vidé, ou inchangé (francs conservés)', () => {
  const priced = { ...item, meta: { ...item.meta, prixInitial: { montant: 45, devise: 'FRF', source: 'bnf' } } };
  assert.deepEqual(applyEdit(priced, { prixInitial: '45' }, 'd').meta.prixInitial, { montant: 45, devise: 'FRF', source: 'bnf' });
  assert.deepEqual(applyEdit(priced, { prixInitial: '7,60' }, 'd').meta.prixInitial, { montant: 7.6, devise: 'EUR', source: 'manuel' });
  assert.equal(applyEdit(priced, { prixInitial: '' }, 'd').meta.prixInitial, undefined);
  assert.throws(() => applyEdit(priced, { prixInitial: 'cher' }, 'd'), /prix d'origine invalide/);
});

test('Univers proposé par Wikidata : déduit, identifiant et provenance, entrée précédente remplacée', () => {
  const item = { type: 'jdr', meta: { titre: 'Le Trône de fer' }, ids: { isbn: '9782000000000' }, sources: [{ nom: 'bnf', date: '2026-12-01', champs: ['titre'] }, { nom: 'wikidata', date: '2026-11-01', champs: ['univers'] }] };
  const next = withDeducedUniverse(item, 'univers du Trône de fer', { source: 'wikidata', id: 'Q677281' }, '2026-12-20');
  assert.deepEqual(next.univers, { valeur: 'univers du Trône de fer', deduit: true });
  assert.deepEqual(next.ids, { isbn: '9782000000000', wikidata: 'Q677281' });
  assert.deepEqual(next.sources, [{ nom: 'bnf', date: '2026-12-01', champs: ['titre'] }, { nom: 'wikidata', date: '2026-12-20', champs: ['univers', 'wikidata'] }]);
  assert.equal(item.univers, undefined); // l'original n'est pas modifié
});
