// Suppressions décidées hors ligne (S195). Fonctions pures, plus leur mémoire sur l'appareil.
//
// Firestore rejoue une suppression au retour du réseau sans regarder ce que le volume est devenu : un avis écrit entre-temps sur un autre
// appareil partait avec lui. Hors ligne, la suppression attend donc ici ; le volume est caché tout de suite. Le réseau revenu, le magasin
// (js/store/removals.js) relit le volume au serveur : inchangé, il est supprimé ; modifié ailleurs, il revient et la question est posée.
// Rien n'est écrit dans Firestore en attendant : si cette mémoire se perd, le volume reste, ce qui se rattrape.

const KEY = 'bibliotheque.retraits'; // { compte: [retrait] }
const read = () => {
  try {
    const found = JSON.parse(localStorage.getItem(KEY));
    return found && typeof found === 'object' && !Array.isArray(found) ? found : {};
  } catch {
    return {};
  }
};

/** Retraits d'un compte sur cet appareil : [{ bibliotheque, item, titre, le, vus, depart?, change? }]. */
export const readRemovals = (uid) => (Array.isArray(read()[uid]) ? read()[uid].filter((entry) => entry?.bibliotheque && entry.item && entry.vus) : []);

/** Relit, modifie, enregistre : un autre onglet a pu écrire entre-temps. Lève une erreur si le stockage est plein. */
export function changeRemovals(uid, change) {
  const next = change(readRemovals(uid));
  const { [uid]: ignored, ...others } = read();
  localStorage.setItem(KEY, JSON.stringify(next.length ? { ...others, [uid]: next } : others));
  return next;
}

/** Caché : supprimé ici, en attente du réseau. Un volume changé ailleurs se revoit, avec sa question. */
export const isHidden = (removals, libraryId, id) => removals.some((entry) => entry.item === id && entry.bibliotheque === libraryId && !entry.change);

/** Ce que l'appareil avait vu d'un document au moment de supprimer : ses révisions, ou null s'il n'existait pas. */
export const seenOf = (exists, revisions = []) => (exists ? revisions.map(({ id }) => id) : null);

/**
 * Ce qu'un autre appareil a fait depuis : null si rien. documents : [{ vus, data }], data undefined si le document n'existe plus.
 * → { champs: [chemin], le, par } (le geste le plus récent). Une réunion de révisions n'est le geste de personne.
 */
export function changedSince(documents) {
  const later = documents.flatMap(({ vus, data }) => (data ? (data.revisions ?? []).filter(({ id, par }) => par !== 'reunion' && !vus?.includes(id)) : []));
  const created = documents.filter(({ vus, data }) => data && vus === null);
  if (!later.length && !created.length) return null;
  const { le = null, par = null } = [...later].sort((a, b) => String(b.le).localeCompare(String(a.le)))[0] ?? {};
  return { champs: [...new Set(later.flatMap(({ champs }) => Object.keys(champs ?? {})))], le, par };
}
