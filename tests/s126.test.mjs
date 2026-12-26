// S126 : la carte culturelle distingue ce qui est lu de ce qui attend.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allNames, mostAwaited, readShare } from '../js/culture.js';

const vol = (titre, type, auteur, statut = null, extra = {}) => ({ id: titre, type, meta: { titre, auteurs: [auteur], editeur: 'Fictif' }, lecture: { statut, ...extra } });

test('Part lue : seuls les volumes qui se lisent comptent, un volume repris reste lu', () => {
  assert.deepEqual(readShare([vol('A', 'livre', 'Ana', 'lu'), vol('B', 'bd', 'Ana', 'pile'), vol('C', 'jdr', 'Ana', 'en_cours'), vol('D', 'livre', 'Ana'), vol('E', 'livre', 'Ana', 'abandonne'), vol('F', 'album', 'Ana')]),
    { lisibles: 5, lus: 1, enCours: 1, aLire: 1, sansStatut: 1 });
  assert.equal(readShare([vol('A', 'livre', 'Ana', 'en_cours', { passees: [{ debut: null, fin: '2025-01-02', statut: 'lu' }] })]).lus, 1);
  assert.equal(readShare([vol('F', 'album', 'Ana')]), null);
});

test('Ce qui attend : trois volumes à lire au moins, aucun lu, jamais un éditeur, jamais un simple statut vide', () => {
  const pile = ['1', '2', '3'].map((n) => vol(n, 'livre', 'Ana', 'pile'));
  const waiting = mostAwaited(allNames([...pile, ...['4', '5', '6', '7'].map((n) => vol(n, 'livre', 'Bo'))]));
  assert.deepEqual([waiting.nom, waiting.aLire], ['Ana', 3]);
  assert.equal(mostAwaited(allNames([...pile, vol('8', 'livre', 'Ana', 'lu')])), null);
  assert.equal(mostAwaited(allNames(pile.slice(1))), null);
});
