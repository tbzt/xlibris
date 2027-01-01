// Image de couverture d'un item : photo personnelle (Firestore), sinon adresse d'image, sinon rien.

import { cropPadding } from '../cover-ratio.js';
import { getPhoto } from '../store.js';
import { longestWord } from '../words.js';
import { el } from './dom.js';

// ms : une image visible et toujours pas arrivée laisse sa place à la plaque titrée (S196 : 3 s avant ; en deçà, une image gardée clignoterait).
const PATIENCE = 250;
const RECORD_PATIENCE = 900; // couverture de la fiche : le volume pris en main se cale sur elle (take.js, leaf.js)

/** Dès qu'une image devient visible : une seule fois (les images en « lazy » hors de l'écran ne sont pas en retard). */
const onSight = new WeakMap(); // image → à faire
let sight = null;
function whenSeen(image, action) {
  if (!globalThis.IntersectionObserver) return;
  sight ??= new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      sight.unobserve(target);
      onSight.get(target)?.();
    }
  });
  onSight.set(image, action);
  sight.observe(image);
}

/** Couvertures à redemander quand le réseau revient. */
const missed = new Set(); // { shown, start }
globalThis.addEventListener?.('online', () => {
  const again = [...missed].filter(({ shown }) => shown());
  missed.clear();
  for (const { start } of again) start();
});

/**
 * Charge l'image ; tant qu'elle manque (site fermé, hors ligne, photo absente, ou réponse qui n'arrive pas), une plaque titrée
 * tient sa place : jamais d'icône cassée ni de vide. L'image reprend sa place si elle finit par arriver.
 */
function withPlate(image, item, start) {
  let node = null;
  const entry = { start, shown: () => Boolean(node?.isConnected) };
  const showPlate = () => {
    if (node?.isConnected) missed.add(entry); // nouvel échec : redemandée au prochain retour du réseau
    if (node || !image.isConnected) return;
    image.loading = 'eager'; // sortie de la page, elle doit continuer d'arriver
    node = plate(image.closest('.tile') ? 'tile-plate' : image.className, item.dos?.couleur ?? 'var(--leather-4)', item.meta.titre, item.meta.tome);
    for (const name of [...image.style].filter((property) => property.startsWith('--'))) node.style.setProperty(name, image.style.getPropertyValue(name)); // proportions, taille
    image.replaceWith(node);
    for (const old of missed) if (!old.shown()) missed.delete(old); // vues redessinées entre-temps
    missed.add(entry);
  };
  image.addEventListener('error', showPlate);
  image.addEventListener('absent', showPlate); // photo introuvable : aucune adresse à charger
  image.addEventListener('load', () => {
    if (node?.isConnected) node.replaceWith(image);
    node = null;
    missed.delete(entry);
  });
  const patience = image.classList.contains('record-cover') ? RECORD_PATIENCE : PATIENCE;
  const check = () => {
    if (image.complete && image.naturalWidth) return;
    if (document.documentElement.classList.contains('is-taking')) setTimeout(check, patience); // un volume est en chemin : rien ne change sous lui
    else showPlate();
  };
  whenSeen(image, () => setTimeout(check, patience));
  start();
  return image;
}

/** Retourne un <img>, ou null si l'item n'a pas de couverture. La photo se charge après coup. */
export function coverImage(item, props = {}) {
  const { couvertureUrl } = item.meta;
  if (!item.manuel?.photoCouverture && !couvertureUrl) return null;
  const image = el('img', { alt: '', decoding: 'async', ...props });
  if (!item.manuel?.photoCouverture) {
    cropPadding(image, couvertureUrl);
    return withPlate(image, item, () => { image.src = couvertureUrl; });
  }
  return withPlate(image, item, () => getPhoto(item.id).then((src) => {
    if (src) image.src = src;
    else if (couvertureUrl) {
      cropPadding(image, couvertureUrl);
      image.src = couvertureUrl;
    } else image.dispatchEvent(new Event('absent'));
  }));
}

/** Plaque de cuir titrée (comme sur le mur), quand aucune image n'est connue. */
export function plate(className, color, title, detail) {
  const node = el('div', { className: `${className} plate`, 'aria-hidden': 'true' }, el('span', {}, title), detail ? el('small', {}, detail) : '');
  node.style.backgroundColor = color;
  node.style.setProperty('--long', longestWord(title)); // S70
  return node;
}
