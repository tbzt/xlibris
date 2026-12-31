// Photos de pages en attente de relecture (S172) : IndexedDB, sur cet appareil seulement. Jamais dans Firestore ni dans la sauvegarde. Une photo
// est effacée quand son texte est gardé ou qu'on l'abandonne, jamais juste après la lecture.
//
// { id, compte, bibliotheque, volume?, entree?, nom, date, image: Blob, tours, zone, disposition, texte?, lignes?, brut?, joint?, objet? }
//   volume : la fiche à compléter ; entree : l'objet du Scanner pas encore ajouté (son code dans la file, ou MAGAZINE).
//   texte : ce qui a été lu et corrigé, pas encore gardé ; lignes : leurs tailles ; brut : personne ne l'a encore corrigé (S178).
//   joint : texte à garder avec le magazine en cours d'ajout ; objet : la photo même d'un objet sans code-barres, qu'on retrouve par la file.

const NAME = 'bibliotheque-photos';
const STORE = 'photos';
export const MAGAZINE = 'saisie-magazine'; // la ligne près du code, photographiée depuis le formulaire

let opening = null;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = null; };
      db.onclose = () => { opening = null; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opening = null;
    console.warn('Photos en attente :', error);
    throw new Error('Ce navigateur ne garde pas les photos (navigation privée ?).');
  });
  return opening;
}

/** Une opération ; résolue quand elle est vraiment écrite. */
async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = action(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request?.result);
    const fail = () => {
      const full = transaction.error?.name === 'QuotaExceededError';
      reject(new Error(full ? 'Plus de place sur cet appareil : relisez ou effacez des photos en attente.' : 'La photo n\'a pas pu être gardée sur cet appareil.'));
    };
    transaction.onerror = fail;
    transaction.onabort = fail;
  });
}

const listeners = new Set();
/** Prévenu quand une photo arrive ou part. Retourne la fonction qui arrête. */
export function onPhotos(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const tell = () => { for (const listener of [...listeners]) listener(); };

const isFor = (photo, { compte, bibliotheque, volume, entree }) => photo.compte === compte && (!bibliotheque || photo.bibliotheque === bibliotheque)
  && (volume === undefined || photo.volume === volume) && (entree === undefined || photo.entree === entree);

/** Photos en attente qui répondent à { compte, bibliotheque?, volume?, entree? }, dans l'ordre où elles ont été prises. */
export const photosFor = async (wanted) => (await run('readonly', (store) => store.getAll())).filter((photo) => isFor(photo, wanted)).sort((a, b) => a.date.localeCompare(b.date));

export async function keepPhoto(photo) {
  const kept = { id: crypto.randomUUID(), date: new Date().toISOString(), tours: 0, zone: null, disposition: null, ...photo };
  await run('readwrite', (store) => store.put(kept));
  navigator.storage?.persist?.().catch(() => {}); // demande au navigateur de ne pas les effacer de lui-même ; il peut refuser
  tell();
  return kept;
}
/** Le réglage ou le texte en cours : la relecture reprend là où on l'a laissée. Une photo effacée entre-temps ne revient pas. */
export async function notePhoto(id, patch) {
  const db = await open();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    const store = transaction.objectStore(STORE);
    const request = store.get(id);
    request.onsuccess = () => { if (request.result) store.put({ ...request.result, ...patch }); };
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
export async function dropPhotos(ids) {
  if (!ids.length) return;
  await run('readwrite', (store) => { for (const id of ids) store.delete(id); return null; });
  tell();
}
/** Efface tout ce qui répond à wanted ; ne lève rien : une base absente n'a rien à effacer. */
export const forgetPhotos = (wanted) => photosFor(wanted).then((photos) => dropPhotos(photos.map(({ id }) => id))).catch(() => {});
