import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudService, findIsbns, titleFromFileName, usableTitle } from '../js/pdf.js';

test('findIsbns : ISBN-13 avec tirets ou espaces, ISBN-10 seulement après « ISBN », clé vérifiée', () => {
  const text = `Dépôt légal : mars 2011
ISBN : 978-2-266-21187-1
ISBN numérique 979 10 90967 00 7
Code article 9782266211872 (clé fausse)
ISBN 2-266-09971-X — 2 266 09971 X sans mention
Prix 7,60 €`;
  assert.deepEqual(findIsbns(text), ['9782266211871', '9791090967007', '9782266099714']);
  assert.deepEqual(findIsbns('Réf. 1234567890123 et 12978226621187199'), []);
});

test('usableTitle : écarte les titres vides ou techniques', () => {
  assert.equal(usableTitle('  Mörk   Borg '), 'Mörk Borg');
  for (const junk of ['Untitled', 'Microsoft Word - jdr_v3.docx', 'maquette_finale.indd', '', null, '12']) assert.equal(usableTitle(junk), null, junk);
});

test('titleFromFileName : retire extension, étiquettes, versions et séparateurs', () => {
  assert.equal(titleFromFileName('Mork_Borg-Cult_Feretory_v1.2 (2021) [FR].pdf'), 'Mork Borg Cult Feretory');
  assert.equal(titleFromFileName('Terry Pratchett - Pyramides.pdf'), 'Terry Pratchett Pyramides');
  assert.equal(titleFromFileName('Chroniques-Oubliées-Fantasy.PDF'), 'Chroniques Oubliées Fantasy');
  assert.equal(titleFromFileName('scan.pdf'), null);
});

test('cloudService : service déduit de l\'adresse de partage', () => {
  assert.equal(cloudService('https://drive.google.com/file/d/abc/view?usp=sharing'), 'Google Drive');
  assert.equal(cloudService('https://www.dropbox.com/scl/fi/x/livre.pdf?dl=0'), 'Dropbox');
  assert.equal(cloudService('https://1drv.ms/b/s!abc'), 'OneDrive');
  assert.equal(cloudService('https://nuage.example.org/s/AbC123'), 'Nextcloud');
  assert.equal(cloudService('https://exemple.fr/livre.pdf'), 'exemple.fr');
  assert.equal(cloudService('pas une adresse'), null);
});

test('withPdf / attachPdf : support PDF, papier en option, lien conservé si aucun nouveau', async () => {
  const { attachPdf, withPdf } = await import('../js/merge.js');
  const item = { type: 'livre', supports: ['papier'], meta: { titre: 'L\'Étranger' } };
  assert.deepEqual(withPdf(item, { link: ' https://drive.google.com/x ', service: 'Google Drive' }),
    { ...item, supports: ['pdf'], pdf: { lien: 'https://drive.google.com/x', service: 'Google Drive' } });
  assert.deepEqual(withPdf(item, { paper: true }).supports, ['papier', 'pdf']);
  assert.equal(withPdf(item).pdf, undefined);
  const linked = { ...item, pdf: { lien: 'https://a.example/s/1', service: 'Nextcloud' } };
  assert.deepEqual(attachPdf(linked, { link: '' }), { ...linked, supports: ['papier', 'pdf'] });
  assert.deepEqual(attachPdf(item, { link: 'https://1drv.ms/b/s!x', service: 'OneDrive' }).pdf, { lien: 'https://1drv.ms/b/s!x', service: 'OneDrive' });
});

test('applyEdit : le service suit le lien du PDF', async () => {
  const { applyEdit } = await import('../js/item-edit.js');
  const item = { id: 'abc', type: 'livre', possession: 'possede', supports: ['pdf'], meta: { titre: 'X' }, ids: {}, sources: [], pdf: { lien: 'https://a.example/s/1', service: 'Mon nuage' } };
  assert.deepEqual(applyEdit(item, { pdf: 'https://a.example/s/1' }, 'd').pdf, { lien: 'https://a.example/s/1', service: 'Mon nuage' });
  assert.deepEqual(applyEdit(item, { pdf: 'https://www.dropbox.com/s/y' }, 'd').pdf, { lien: 'https://www.dropbox.com/s/y', service: 'Dropbox' });
  assert.equal(applyEdit(item, { pdf: '' }, 'd').pdf, undefined);
});
