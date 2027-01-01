// S34 : mémoire des lectures (autre édition reconnue), page produit qui remplit toute la fiche, fin de la revue n° 2.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { rayonOfType } from '../js/catalog.js';
import { pageFormPlan, withPageProvenance } from '../js/item-edit.js';
import { featureRows, pageToFields, rangeAndTitle } from '../js/sources/productpage.js';
import { sameWork, sameWorkText, workBadge } from '../js/verify.js';

const PHILIBERT = 'https://www.philibertnet.com/fr/les-chroniques-de-l-etrange/116582-les-chroniques-de-letrange-livre-de-base-9782490703227.html';
const html = readFileSync(new URL('../docs/samples/page-philibert-jdr.html', import.meta.url), 'utf8');

const readBook = {
  id: 'r', type: 'livre', possession: 'emprunte', supports: ['papier'],
  emprunt: { lieu: 'Médiathèque', depuis: '2026-02-01', retour: '2026-02-22', rendu: '2026-02-20' },
  lecture: { statut: 'lu', fin: '2026-02-18' }, meta: { titre: 'Le Nom de la rose', auteurs: ['Umberto Eco'] }, ids: { isbn: '9782253033134' },
};

test('un livre lu à la médiathèque est reconnu dans une autre édition', () => {
  const film = { id: 'f', type: 'film', possession: 'possede', meta: { titre: 'Le Nom de la rose', auteurs: ['Jean-Jacques Annaud'] } };
  const other = { type: 'livre', meta: { titre: 'Le nom de la rose : roman', auteurs: ['Eco, Umberto'] } };
  const matches = sameWork([readBook, film], other, rayonOfType);
  assert.deepEqual(matches.map(({ id }) => id), ['r']);
  assert.equal(sameWorkText(matches), 'Déjà lu : emprunté à « Médiathèque », terminé le 2026-02-18.');
  assert.equal(workBadge(matches), 'déjà lu (Médiathèque)');
  // Autre auteur, autre tome : pas la même œuvre.
  assert.deepEqual(sameWork([readBook], { type: 'livre', meta: { titre: 'Le Nom de la rose', auteurs: ['Autre Personne'] } }, rayonOfType), []);
  assert.deepEqual(sameWork([readBook], { type: 'livre', meta: { titre: 'Le Nom de la rose', tome: '2' } }, rayonOfType), []);
});

test('Philibert, jeu de rôle : fiche technique, gamme et catégorie lues sur la page', () => {
  assert.deepEqual(featureRows(html).creation, ['Romain d\'Huissier', 'Cédric Lameire']);
  const { type, meta, ids } = pageToFields(html, PHILIBERT);
  assert.equal(type, 'jdr');
  assert.deepEqual({ titre: meta.titre, sousTitre: meta.sousTitre, gamme: meta.gamme, editeur: meta.editeur, langue: meta.langue },
    { titre: 'Les Chroniques de l’Étrange', sousTitre: 'Livre de base', gamme: 'Les Chroniques de l’Étrange', editeur: 'Antre Monde Editions', langue: 'fr' });
  assert.deepEqual(meta.auteurs, ['Romain d\'Huissier', 'Cédric Lameire']);
  assert.equal(ids.isbn, '9782490703227');
  assert.ok(meta.couvertureUrl.startsWith('https://cdn1.philibertnet.com/'));
  assert.deepEqual(meta.prixInitial, { montant: 55, devise: 'EUR', source: 'philibert' });
  assert.deepEqual(rangeAndTitle('Dragons - Écran', 'Univers'), { gamme: 'Univers', titre: 'Dragons - Écran', sousTitre: null });
});

test('Modifier : la page remplit les champs vides, propose les autres, et garde sa provenance', () => {
  const fields = pageToFields(html, PHILIBERT);
  const form = { titre: 'Chroniques de l\'étrange', sousTitre: '', auteurs: '', gamme: '', editeur: '', langue: 'fr', isbn: '', ean: '', annee: '', pages: '', edition: '' };
  const { fill, differ } = pageFormPlan(fields, (name) => form[name]);
  assert.deepEqual(fill.map(([name]) => name), ['sousTitre', 'auteurs', 'gamme', 'editeur', 'isbn']);
  assert.deepEqual(differ.map(([name]) => name), ['titre']);
  assert.deepEqual(pageFormPlan(fields, (name) => (name === 'gamme' ? undefined : '')).fill.map(([name]) => name).includes('gamme'), false);

  const saved = {
    id: 'x', type: 'jdr', possession: 'possede', supports: ['papier'],
    meta: { titre: 'Chroniques de l\'étrange', sousTitre: 'Livre de base', auteurs: ['Romain d\'Huissier', 'Cédric Lameire'], editeur: 'Antre Monde Editions', gamme: 'Les Chroniques de l’Étrange' },
    ids: { isbn: '9782490703227' },
    sources: [{ nom: 'manuel', date: '2026-12-20', champs: ['titre', 'sousTitre', 'auteurs', 'editeur', 'gamme', 'isbn'] }],
  };
  const next = withPageProvenance(saved, { source: 'philibert', fields }, '2026-12-20');
  assert.equal(next.ids.pageUrl, PHILIBERT);
  assert.deepEqual(next.sources, [
    { nom: 'manuel', date: '2026-12-20', champs: ['titre'] },
    { nom: 'philibert', date: '2026-12-20', champs: ['sousTitre', 'auteurs', 'gamme', 'editeur', 'isbn', 'pageUrl'] },
  ]);
});

test('JdR : système, genre, pages, prix et description (Philibert), type d\'ouvrage et matériel (GRoG)', () => {
  const malleus = readFileSync(new URL('../docs/samples/page-philibert-jdr-systeme.html', import.meta.url), 'utf8');
  const { meta, notes } = pageToFields(malleus, 'https://www.philibertnet.com/fr/appel-de-cthulhu/188309-x.html');
  assert.deepEqual({ gamme: meta.gamme, titre: meta.titre, sousTitre: meta.sousTitre, systeme: meta.systeme, genre: meta.genre, styles: meta.styles, pages: meta.pages },
    { gamme: 'L\'Appel de Cthulhu', titre: 'L\'Appel de Cthulhu', sousTitre: 'Malleus Monstrorum : Monstres du Mythe', systeme: 'Basic Role Playing', genre: 'Horreur', styles: ['Lovecraftien', 'Horreur Cosmique'], pages: 208 });
  assert.deepEqual(meta.prixInitial, { montant: 49.99, devise: 'EUR', source: 'philibert' });
  assert.ok(notes.startsWith('Découvrez Monstres du Mythe, le bestiaire de L’Appel de Cthulhu\n\n'));
  assert.equal(meta.annee, null); // Philibert ne donne pas de date de sortie

  // Description de la page de l'utilisateur : paragraphes et liste à puces gardés.
  const chroniques = pageToFields(html, PHILIBERT).notes;
  assert.match(chroniques, /^Les Chroniques de l’Étrange, une adaptation/);
  assert.match(chroniques, /\n• L’occulte et le fantastique[^\n]*\n• Le polar/);

  const grog = pageToFields(readFileSync(new URL('../docs/samples/grog-france-des-ombres.html', import.meta.url), 'utf8'), 'https://www.legrog.org/jeux/x');
  assert.equal(grog.meta.typeOuvrage, 'Supplément de contexte');
  assert.equal(grog.meta.annee, 2023);
  assert.equal(grog.meta.pages, 160);
  assert.match(grog.notes, /Matériel : Livre à couverture rigide de 160 pages\.$/);
});

test('Scanner : la description d\'une page devient le résumé de la nouvelle fiche (S187), avec sa provenance', async () => {
  const { buildItem, mergeCandidates } = await import('../js/merge.js');
  const fields = pageToFields(html, PHILIBERT);
  const merged = mergeCandidates({ philibert: { source: 'philibert', fields } }, 'jdr', '2026-12-20');
  const item = buildItem(merged, { type: 'jdr', possession: 'possede' });
  assert.match(item.resume, /^Les Chroniques de l’Étrange/);
  assert.ok(item.sources[0].champs.includes('resume'));
  assert.equal(item.meta.prixInitial.montant, 55);
});

test('Modifier : prix et résumé repris de la page, attribués au site', () => {
  const fields = pageToFields(html, PHILIBERT);
  const form = { prixInitial: '', notes: 'Acheté à Octogônes', resume: 'Autre texte', titre: 'x' };
  const { fill, differ } = pageFormPlan(fields, (name) => form[name]);
  assert.deepEqual(fill.map(([name]) => name), ['prixInitial']);
  assert.deepEqual(differ.map(([name]) => name), ['titre', 'resume']);
  const saved = { id: 'x', type: 'jdr', meta: { titre: 'x', prixInitial: { montant: 55, devise: 'EUR', source: 'manuel' } }, resume: fields.notes,
    sources: [{ nom: 'manuel', date: '2026-12-20', champs: ['prixInitial', 'resume'] }] };
  const next = withPageProvenance(saved, { source: 'philibert', fields }, '2026-12-20');
  assert.equal(next.meta.prixInitial.source, 'philibert');
  assert.deepEqual(next.sources.at(-1).champs, ['prixInitial', 'resume', 'pageUrl']);
  assert.equal(next.sources.some(({ nom }) => nom === 'manuel'), false);
});
