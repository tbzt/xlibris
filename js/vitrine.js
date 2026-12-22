// Page publique (vitrine.html#identifiant, S64) : lit une vitrine, sans compte, sans rien écrire ni garder. Elle ne charge ni
// l'application ni la connexion Google ; l'identifiant est dans le fragment de l'adresse, que le navigateur n'envoie à aucun site.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { doc, getDoc, getFirestore } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore-lite.js';
import { firebaseConfig } from './firebase-config.js';
import { isShowcaseId, readShowcase } from './showcase.js';
import { el } from './ui/dom.js';
import { isWishlist, showcaseView } from './ui/showcase-view.js';

const root = document.getElementById('showcase');
const say = (title, text) => root.replaceChildren(el('h1', {}, title), el('p', {}, text));

async function open() {
  const id = location.hash.slice(1);
  if (!isShowcaseId(id)) return say('Lien incomplet', 'Redemandez l\'adresse à la personne qui vous l\'a envoyée : il en manque un morceau.');
  let snapshot;
  try {
    snapshot = await getDoc(doc(getFirestore(initializeApp(firebaseConfig)), 'vitrines', id));
  } catch {
    return say('Liste injoignable', 'Vérifiez votre connexion, puis rechargez la page.');
  }
  const showcase = readShowcase(snapshot.data());
  if (!showcase) return say('Cette liste n\'est plus en ligne', 'Elle a été fermée par la personne qui l\'avait partagée.');
  document.title = showcase.titre;
  root.replaceChildren(showcaseView(showcase), !isWishlist(showcase) ? '' : el('p', { className: 'note showcase-foot' },
    'Une envie d\'offrir ? Dites-le à un proche de cette personne : cette page ne sait pas ce qui est déjà acheté.'));
}

if (matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.dataset.theme = 'nuit';
addEventListener('hashchange', () => location.reload());
open();
