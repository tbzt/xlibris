// La lecture qui part toute seule (S178) : une photo de page est lue dès qu'elle est prise, une à la fois, et son texte attend avec elle sur cet
// appareil. Fermer la table n'arrête rien ; demander deux fois la même photo ne la lit qu'une fois.

import { openPhoto, readPage } from './ocr.js';
import { notePhoto } from './page-photos.js';

const running = new Map(); // id de la photo → { promise, steps }

/**
 * Lit cette photo si elle ne l'a pas été, et note son texte. photo : une entrée de js/page-photos.js, complétée sur place :
 * { texte, lignes, confiance, brut: true }. brut : personne n'a encore corrigé ce texte. titres : chercher aussi les grandes lettres.
 */
export function readKept(photo, { titres = false, onStep = () => {} } = {}) {
  if (photo.texte !== undefined) return Promise.resolve(photo);
  const known = running.get(photo.id);
  const steps = known?.steps ?? new Set();
  steps.add(onStep);
  const job = known?.promise ?? read(photo, titres, (text) => { for (const step of steps) step(text); }).finally(() => running.delete(photo.id));
  if (!known) running.set(photo.id, { promise: job, steps });
  return job.then((patch) => (photo.texte === undefined ? Object.assign(photo, patch) : photo));
}

async function read(photo, titres, onStep) {
  const bitmap = await openPhoto(photo.image);
  try {
    const { texte, lignes, confiance, duree } = await readPage(bitmap, { tours: photo.tours, zone: photo.zone, disposition: photo.disposition ?? undefined, titres, onStep });
    const patch = { texte, lignes, confiance, duree, brut: true };
    await notePhoto(photo.id, patch).catch(() => {}); // sans base locale, le texte sert quand même
    return patch;
  } finally {
    bitmap.close();
  }
}
