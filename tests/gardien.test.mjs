// Le gardien, premier temps (docs/brief-gardien.md) : ses traits, son caractère, et ce qui s'enregistrera.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBackup, parseBackup } from '../js/backup.js';
import { GENRE_TASTES, suggestExlibris, tastes, tastesOf } from '../js/exlibris-ideas.js';
import { PEARL, duePearl, lastingTastes, shownPearls, withPearl, withoutPearl, cleanGuardian, dueTraits, guardianPatch, guardianSurveyText, mergeGuardian, shownTraits, stageOf, temperament, THRESHOLDS, withName, withTraits, withoutTrait } from '../js/guardian.js';
import { SALLES } from '../js/style.js';
import { buildStory } from '../js/threads.js';
import { hasSatellite, objectText, satelliteText } from '../js/ui/guardian-figure.js';

const vol = (id, genre = '', more = {}) => ({ id: String(id), type: 'livre', possession: 'possede', sources: [], lecture: { statut: null }, dates: { ajout: '2020-01-01T10:00:00Z' }, ...more, meta: { titre: `Titre ${id}`, genre, ...more.meta } });
const many = (count, genre, more) => Array.from({ length: count }, (_, index) => vol(`${genre}${index}`, genre, more));
const deduced = { sources: [{ nom: 'vos-volumes', champs: ['genre'], deduit: true }] };
const read = (id, genre, fin, more = {}) => vol(id, genre, { lecture: { statut: 'lu', debut: fin ? '2020-02-01' : null, fin }, ...more });

test('Ajouté volume par volume, il ne change qu\'aux étapes prévues', () => {
  const genres = ['Fantasy', 'Science-fiction', 'Policier', 'Horreur', 'Roman', ''];
  let stored = null;
  const steps = [];
  const items = [];
  for (let index = 1; index <= 800; index += 1) {
    items.push(vol(index, genres[(index * 7 + Math.floor(index / 90)) % genres.length], { type: index % 3 ? 'livre' : 'jdr' }));
    for (const { place, motif } of dueTraits(items, stored)) {
      steps.push([place, index]);
      stored = mergeGuardian(stored, { traits: { [place]: { [motif]: '2026-12-29' } } });
    }
  }
  assert.deepEqual(steps, [['coiffe', THRESHOLDS.coiffe], ['objet', THRESHOLDS.objet], ['ailes', THRESHOLDS.ailes]]);
  const { coiffe, ailes } = shownTraits(stored);
  assert.notEqual(coiffe.motif, ailes.motif);
});

test('Rien de déduit ne lui donne un trait ; l\'ex-libris, lui, propose comme avant', () => {
  const items = [...many(45, 'Fantasy', deduced), ...many(5, 'Policier')];
  assert.deepEqual(dueTraits(items), [{ place: 'coiffe', motif: 'loupe' }]);
  assert.equal(suggestExlibris(items)[0].dessin.motif, 'dragon');
  const worlds = many(45, '', { univers: { valeur: 'Star Wars', deduit: true } });
  assert.deepEqual(dueTraits(worlds), [], 'sans goût sûr, la coiffe attend');
  assert.equal(tastes(worlds)[0].motif, 'fusee');
});

test('Le jeu donne l\'objet, jamais la coiffe ; souhaits et volumes rendus ne comptent pas', () => {
  const items = [...many(90, '', { type: 'jdr' }), ...many(10, 'Horreur')];
  assert.deepEqual(dueTraits(items), [{ place: 'coiffe', motif: 'tentacule' }, { place: 'objet', motif: 'jdr' }]);
  assert.deepEqual(dueTraits(many(200, 'Horreur', { possession: 'wishlist' })), []);
  assert.deepEqual(dueTraits(many(200, 'Horreur', { possession: 'emprunte', emprunt: { rendu: '2026-01-01' } })), []);
  assert.deepEqual(dueTraits([]), []);
});

test('Deux traits à la même place : le plus ancien se montre, « déjà là » avant tout', () => {
  const at = (dates) => shownTraits({ traits: { coiffe: dates } }).coiffe;
  assert.deepEqual(at({ dragon: '2027-02-01', fusee: '2027-01-01' }), { motif: 'fusee', date: '2027-01-01' });
  assert.deepEqual(at({ dragon: null, fusee: '2027-01-01' }), { motif: 'dragon', date: null });
  assert.equal(at({}), null);
  assert.equal(shownTraits({ traits: { coiffe: { dragon: null }, ailes: { dragon: '2027-01-01' } } }).ailes, null, 'les ailes ne répètent pas la coiffe');
});

test('Document illisible ou abîmé : nettoyé', () => {
  const empty = { suivi: null, rencontre: null, nom: '', baptise: null, traits: { coiffe: {}, objet: {}, ailes: {} }, perles: {} };
  assert.deepEqual(cleanGuardian(null), empty);
  assert.deepEqual(cleanGuardian({ rencontre: 'hier', nom: 3, traits: { coiffe: { inconnu: null, dragon: 'x', de: null }, objet: ['livres'] }, perles: 4 }), empty);
  assert.equal(cleanGuardian({ nom: `  Orbis   ${'x'.repeat(60)}` }).nom.length, 40);
});

test('Réunis, rien ne se perd ; le même trait garde sa date la plus ancienne', () => {
  const here = { rencontre: '2027-01-05', nom: '', traits: { coiffe: { dragon: '2027-01-05' } } };
  const other = { rencontre: '2027-01-01', nom: 'Orbis', baptise: '2027-01-02', traits: { coiffe: { dragon: '2027-01-01', fusee: '2027-01-03' }, objet: { bd: null } } };
  const both = mergeGuardian(here, other);
  assert.deepEqual(both, mergeGuardian(other, here));
  assert.deepEqual(both.traits, { coiffe: { dragon: '2027-01-01', fusee: '2027-01-03' }, objet: { bd: null }, ailes: {} });
  assert.deepEqual([both.rencontre, both.nom, both.baptise], ['2027-01-01', 'Orbis', '2027-01-02']);
  assert.equal(mergeGuardian({ ...here, nom: 'Uqbar' }, other).nom, 'Uqbar', 'le nom d\'ici reste');
});

test('Seul ce qui change s\'écrit ; un trait « déjà là » n\'est pas un trait absent', () => {
  const before = { rencontre: '2027-01-01', traits: { coiffe: { dragon: null } } };
  assert.equal(guardianPatch(before, before, 'X'), null);
  assert.deepEqual(guardianPatch(null, before, 'X'), { rencontre: '2027-01-01', traits: { coiffe: { dragon: null } } });
  assert.deepEqual(guardianPatch(before, { ...before, nom: 'Orbis', traits: { objet: { bd: '2027-01-02' } } }, 'X'), { nom: 'Orbis', traits: { coiffe: { dragon: 'X' }, objet: { bd: '2027-01-02' } } });
});

test('Caractère : les dernières lectures datées l\'emportent, les autres comptent sans être récentes', () => {
  assert.equal(temperament([read(1, 'Policier', '2026-01-01')]).id, 'curieux');
  const old = Array.from({ length: 6 }, (_, index) => read(`p${index}`, 'Policier', null));
  const fresh = Array.from({ length: 3 }, (_, index) => read(`f${index}`, 'Fantasy', `2026-0${index + 1}-10`));
  assert.deepEqual([temperament(old).id, temperament(old).recent], ['enqueteur', false]);
  const mixed = temperament([...old, ...fresh]);
  assert.deepEqual([mixed.id, mixed.recent, mixed.sansDate], ['aventureux', true, 6]);
});

test('Caractère : ni genre déduit, ni abandon, ni film ; une date de catalogage n\'est pas récente', () => {
  const none = [1, 2, 3].flatMap((n) => [read(`d${n}`, 'Horreur', null, deduced), vol(`a${n}`, 'Horreur', { lecture: { statut: 'abandonne', debut: null, fin: null } })]);
  assert.equal(temperament(none).id, 'curieux');
  const catalogued = [1, 2, 3].map((n) => vol(n, 'Horreur', { lecture: { statut: 'lu', debut: null, fin: '2026-12-20' } }));
  const mood = temperament(catalogued);
  assert.deepEqual([mood.id, mood.recent, mood.douteuses], ['craintif', false, 3]);
});

test('Un disque ne dit rien des genres ; un mot trop large non plus. L\'ex-libris n\'a pas changé', () => {
  const space = many(60, 'Rock', { type: 'album', meta: { styles: ['Space Rock'] } });
  assert.deepEqual(dueTraits(space), []);
  assert.ok(tastes(space).some(({ motif }) => motif === 'fusee'));
  const solid = (genre) => tastesOf(vol(1, genre), { solid: true });
  assert.deepEqual(solid('Roman contemporain'), ['livre']);
  assert.deepEqual(solid('Surnaturel'), []);
  assert.deepEqual(solid('Contes'), ['lune']);
  assert.deepEqual(tastesOf(vol(1, 'Roman contemporain')), ['lune', 'livre']);
});

test('Relevé : des nombres et des goûts, aucun titre ni gamme', () => {
  const items = many(120, 'Fantasy', { meta: { gamme: 'Gamme secrète', auteurs: ['Autrice Secrète'] } });
  const text = guardianSurveyText(items, { version: '1' });
  assert.match(text, /Premier satellite \(à 40 volumes\) : la fantasy/);
  assert.match(text, /Ailes et second satellite \(à 750 volumes\) : pas encore, 630 volumes à venir/);
  assert.match(text, /- la fantasy 120 \(livres 120\u00a0; fantasy 120\)/);
  assert.doesNotMatch(text, /Titre|secrète|undefined|NaN/i);
  assert.doesNotMatch(guardianSurveyText([]), /undefined|NaN/);
});

test('Il se révèle, puis ne redevient jamais incomplet', () => {
  assert.deepEqual([0, 2, 3, 11, 12].map((count) => stageOf(null, count)), ['lunes', 'lunes', 'silhouette', 'silhouette', 'entier']);
  assert.equal(stageOf({ rencontre: '2027-01-01' }, 0), 'entier');
  assert.equal(stageOf({ traits: { coiffe: { dragon: null } } }, 0), 'entier');
});

test('Nommer, renommer, retirer son nom', () => {
  const met = withName({ suivi: '2027-01-01' }, '  Orbis ', '2027-01-02');
  assert.deepEqual([met.nom, met.baptise, met.rencontre], ['Orbis', '2027-01-02', '2027-01-02']);
  assert.deepEqual([withName(met, 'Uqbar', '2028-01-01').baptise, withName(met, '', '2028-01-01').baptise], ['2027-01-02', null]);
  const later = withName(null, '', '2027-01-02');
  assert.deepEqual([later.nom, later.baptise, later.rencontre], ['', null, '2027-01-02'], '« Plus tard » vaut rencontre');
});

test('Un trait s\'ajoute et se retire sans toucher aux autres', () => {
  const both = withTraits({ nom: 'Orbis' }, [{ place: 'coiffe', motif: 'fusee' }, { place: 'objet', motif: 'jdr' }], null);
  assert.deepEqual(withoutTrait(both, { place: 'objet', motif: 'jdr' }).traits, { coiffe: { fusee: null }, objet: {}, ailes: {} });
  assert.equal(both.nom, 'Orbis');
});

test('Sauvegarde : le gardien revient, un ancien fichier s\'en passe', () => {
  const gardien = cleanGuardian({ suivi: '2027-01-01', nom: 'Orbis', baptise: '2027-01-02', rencontre: '2027-01-02', traits: { coiffe: { fusee: null } } });
  assert.deepEqual(parseBackup(createBackup([], {}, {}, null, { gardien })).gardien, gardien);
  assert.equal(parseBackup(createBackup([], {})).gardien, null);
});

test('Chaque goût a son satellite et chaque salle son objet, dits en toutes lettres', () => {
  assert.deepEqual(GENRE_TASTES.filter((motif) => !hasSatellite(motif)), []);
  for (const salle of Object.keys(SALLES)) assert.match(objectText(salle), /^une? /);
  assert.equal(new Set(GENRE_TASTES.map(satelliteText)).size, GENRE_TASTES.length, 'deux goûts ne se confondent pas');
});

const met = { suivi: '2027-01-01', traits: { coiffe: { fusee: null } } };
const bought = (count, genre, day, more = {}) => many(count, genre, { manuel: { dateAchat: day }, ...more });

test('Une perle : douze volumes d\'un goût nouveau, le douzième là depuis 90 jours', () => {
  const eleven = bought(11, 'Policier', '2026-01-01');
  assert.equal(duePearl(eleven, met, '2027-06-01'), null);
  const twelve = [...eleven, vol('der', 'Policier', { manuel: { dateAchat: '2027-03-01' } })];
  assert.equal(duePearl(twelve, met, '2027-05-29'), null);
  assert.equal(duePearl(twelve, met, '2027-05-30'), 'loupe');
  assert.equal(duePearl(twelve, { suivi: '2027-01-01' }, '2027-05-30'), null, 'son premier satellite vient d\'abord');
  assert.equal(duePearl(twelve, { ...met, traits: { coiffe: { loupe: null } } }, '2027-05-30'), null, 'un goût qu\'il porte déjà');
  assert.equal(duePearl(twelve, withPearl(met, 'loupe', '2020-01-01'), '2027-05-30'), null);
});

test('Une perle ne naît ni d\'une déduction, ni d\'un emprunt, ni d\'une date de saisie', () => {
  for (const more of [deduced, { possession: 'emprunte' }, { possession: 'wishlist' }]) assert.deepEqual(lastingTastes(bought(20, 'Policier', '2020-01-01', more), '2027-06-01'), []);
  const entered = many(20, 'Policier'); // saisis en 2020, sans arrivée connue : là « depuis au moins » le 28 décembre 2026
  assert.deepEqual(lastingTastes(entered, '2027-03-27'), []);
  assert.deepEqual(lastingTastes(entered, '2027-03-28'), ['loupe']);
});

test('Une perle par mois au plus : tout cataloguer d\'un coup ne les fait pas tomber ensemble', () => {
  const items = ['Policier', 'Horreur', 'Fantasy'].flatMap((genre, index) => many(20 - index, genre));
  let stored = met;
  const days = [];
  for (let day = Date.parse('2027-01-01T12:00:00Z'); day < Date.parse('2027-12-31'); day += 86400000) {
    const today = new Date(day).toISOString().slice(0, 10);
    const motif = duePearl(items, stored, today);
    if (motif) { days.push([motif, today]); stored = withPearl(stored, motif, today); }
  }
  assert.deepEqual(days, [['loupe', '2027-03-28'], ['tentacule', '2027-04-27'], ['dragon', '2027-05-27']]);
  assert.equal(PEARL.ecart, 30);
  assert.deepEqual(shownPearls(stored).map(({ motif }) => motif), ['loupe', 'tentacule', 'dragon']);
  assert.deepEqual(shownPearls(withoutPearl(stored, 'tentacule')).map(({ motif }) => motif), ['loupe', 'dragon']);
});

test('Le Récit dit son baptême, ses traits datés et ses perles ; jamais ce qui était déjà là', () => {
  const guardian = { suivi: '2027-01-01', nom: 'Orbis', baptise: '2027-01-02', traits: { coiffe: { fusee: null }, ailes: { dragon: '2027-05-01' } }, perles: { loupe: '2027-04-01', crane: '2028-01-01' } };
  const facts = (more) => buildStory({ items: [], today: '2027-06-01', guardian, ...more }).faits.filter(({ genre }) => genre === 'gardien');
  assert.deepEqual(facts().map(({ titre, date }) => [titre, date]), [['Le gardien s\'appelle Orbis', '2027-01-02'], ['Orbis a pris des ailes', '2027-05-01'], ['Orbis a gagné une perle', '2027-04-01']]);
  assert.deepEqual(facts().map(({ raconte }) => Boolean(raconte)), [true, true, false], 'une perle reste dans le détail de l\'année');
  assert.equal(new Set(facts().map(({ cle }) => cle)).size, 3, 'chaque fait peut porter sa phrase');
  assert.deepEqual(facts({ guardian: { ...guardian, nom: '', baptise: null } }).map(({ titre }) => titre), ['Le gardien a pris des ailes', 'Le gardien a gagné une perle']);
  assert.deepEqual(facts({ collection: false }), []);
  assert.deepEqual(facts({ guardian: null }), []);
});
