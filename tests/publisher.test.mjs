// Éditeur probable d'après le préfixe ISBN (tranches : docs/samples/isbn-ranges-fr.xml).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { probablePublisher, registrantPrefix } from '../js/publisher.js';

test('Préfixe d\'éditeur selon les tranches officielles', () => {
  assert.equal(registrantPrefix('9782386781421'), '978-2-38678'); // Black Book, tranche 35-39 : 5 chiffres
  assert.equal(registrantPrefix('978-2-490807-98-7'), '978-2-490807'); // Posidonia, comme imprimé par la BnF
  assert.equal(registrantPrefix('9782253004226'), '978-2-253'); // Livre de poche, tranche 200-349
  assert.equal(registrantPrefix('2253004227'), '978-2-253'); // ISBN-10 converti
  assert.equal(registrantPrefix('9782070360024'), '978-2-07');
  assert.equal(registrantPrefix('9791032900000'), '979-10-329'); // groupe 979-10, tranche 200-699
  assert.equal(registrantPrefix('9780306406157'), null); // groupe anglophone : hors table
  assert.equal(registrantPrefix('0888837168625'), null); // code-barres de disque
});

test('Éditeur le plus fréquent au même préfixe ; égalité ou absence : rien', () => {
  const book = (isbn, editeur) => ({ ids: { isbn }, meta: { editeur } });
  const items = [
    book('9782386781421', 'Black Book éditions'),
    book('9782386781438', 'Black Book éditions'),
    book('9782386781445', 'BBE'),
    book('9782253004226', 'Le Livre de poche'),
    { ids: {}, meta: { editeur: 'Sans ISBN' } },
  ];
  assert.deepEqual(probablePublisher(items, '9782386781452'), { editeur: 'Black Book éditions', prefixe: '978-2-38678', volumes: 2 });
  assert.equal(probablePublisher(items, '9782070360024'), null);
  assert.equal(probablePublisher([book('9782386781421', 'A'), book('9782386781438', 'B')], '9782386781452'), null);
});
