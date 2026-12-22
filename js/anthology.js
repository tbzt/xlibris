// Florilèges (S66) : volumes de tous rayons réunis à la main, avec un titre, une présentation, un ordre et un mot sur chacun.
// Fonctions pures. Ce n'est ni une étiquette (qui classe, sans ordre ni texte) ni un filtre (qui se remplit tout seul).
//
// users/{uid}/florileges/{id} : { bibliotheque, titre, presentation?, volumes: [idVolume], mots?: { idVolume: texte },
// couverture?: idVolume, cree, maj }. Personnel, d'une seule bibliothèque. Un volume supprimé y garde sa place, sans se
// montrer : l'annulation de la suppression le ramène.

export const NAME_MAX = 80;
export const INTRO_MAX = 1000;
export const WORD_MAX = 400;
export const ANTHOLOGY_MAX = 300;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const paragraphs = (text) => String(text ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

/** Un document lu est-il un florilège ? (sauvegarde) */
export const isAnthology = (value) => isObject(value) && typeof value.titre === 'string' && Boolean(value.titre.trim()) && typeof value.bibliotheque === 'string'
  && Array.isArray(value.volumes) && value.volumes.every((id) => typeof id === 'string' && id) && (value.mots == null || (isObject(value.mots) && Object.values(value.mots).every((text) => typeof text === 'string')));

export function newAnthology(bibliotheque, titre, ids, date) {
  return addToAnthology({ bibliotheque, titre: cleanTitle(titre), volumes: [], cree: date, maj: date }, ids, date);
}

export function cleanTitle(text) {
  const titre = oneLine(text);
  if (!titre) throw new Error('Donnez un titre au florilège.');
  if (titre.length > NAME_MAX) throw new Error(`Titre trop long (${NAME_MAX} caractères au plus).`);
  return titre;
}

/** Ajoute à la fin, sans doubler un volume déjà là. */
export function addToAnthology(anthology, ids, date) {
  const volumes = [...new Set([...anthology.volumes, ...ids])];
  if (volumes.length > ANTHOLOGY_MAX) throw new Error(`Un florilège réunit ${ANTHOLOGY_MAX} volumes au plus.`);
  return volumes.length === anthology.volumes.length ? anthology : { ...anthology, volumes, maj: date };
}

export function removeFromAnthology(anthology, ids, date) {
  const gone = new Set(ids);
  const { couverture, ...rest } = anthology;
  const mots = Object.fromEntries(Object.entries(anthology.mots ?? {}).filter(([id]) => !gone.has(id)));
  return { ...rest, volumes: anthology.volumes.filter((id) => !gone.has(id)), mots, ...(couverture && !gone.has(couverture) ? { couverture } : {}), maj: date };
}

/** Volumes présents dans la bibliothèque, dans l'ordre du florilège. */
export function anthologyItems(anthology, items) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return anthology.volumes.map((id) => byId.get(id)).filter(Boolean);
}

/**
 * Déplace un volume d'un rang (−1, +1) parmi ceux qui se voient (visible : leurs identifiants) : un volume supprimé entre
 * deux autres ne fait pas un pas pour rien.
 */
export function moveInAnthology(anthology, id, step, visible, date) {
  const other = visible[visible.indexOf(id) + step];
  if (!visible.includes(id) || !other) return anthology;
  const volumes = anthology.volumes.filter((candidate) => candidate !== id);
  volumes.splice(volumes.indexOf(other) + (step > 0 ? 1 : 0), 0, id);
  return { ...anthology, volumes, maj: date };
}

/** Titre, présentation, mots, couverture ; une valeur vide retire le champ. */
export function editAnthology(anthology, { titre, presentation, mots, couverture }, date) {
  const next = { ...anthology, maj: date };
  if (titre !== undefined) next.titre = cleanTitle(titre);
  if (presentation !== undefined) {
    const text = paragraphs(presentation);
    if (text.length > INTRO_MAX) throw new Error(`Présentation trop longue (${INTRO_MAX} caractères au plus).`);
    if (text) next.presentation = text;
    else delete next.presentation;
  }
  if (mots !== undefined) {
    const clean = Object.entries({ ...anthology.mots, ...mots }).map(([id, text]) => [id, paragraphs(text)]).filter(([, text]) => text);
    if (clean.some(([, text]) => text.length > WORD_MAX)) throw new Error(`Un mot fait ${WORD_MAX} caractères au plus.`);
    next.mots = Object.fromEntries(clean);
  }
  if (couverture !== undefined) {
    if (couverture && anthology.volumes.includes(couverture)) next.couverture = couverture;
    else delete next.couverture;
  }
  return next;
}

/** Volume qui illustre le florilège : celui choisi, sinon le premier qui a une image, sinon le premier. */
export function anthologyCover(anthology, items) {
  const shown = anthologyItems(anthology, items);
  return shown.find(({ id }) => id === anthology.couverture) ?? shown.find(({ meta, manuel }) => meta.couvertureUrl || manuel?.photoCouverture) ?? shown[0] ?? null;
}

/** Florilèges d'une bibliothèque : Map id → florilège → [{ id, ...florilège }], le dernier modifié d'abord. */
export const anthologiesOf = (all, libraryId) => [...all].map(([id, anthology]) => ({ ...anthology, id })).filter(({ bibliotheque }) => bibliotheque === libraryId)
  .sort((a, b) => (b.maj ?? '').localeCompare(a.maj ?? '') || a.titre.localeCompare(b.titre, 'fr'));
