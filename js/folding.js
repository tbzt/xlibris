// Étagères repliées (S37). Fonctions pures ; l'état est dans les réglages (store.js, etageresRepliees).
//
// Une étagère est désignée par le rangement qui l'a produite et son titre : « type|BD|Mangas », « genre||Roman ».
// Changer de rangement montre donc d'autres étagères, chacune avec son propre état ; une clé dont l'étagère
// n'existe plus (catégorie vidée) est sans effet et disparaît au prochain « Tout déplier ».

const MAX_KEYS = 300;
const MAX_LENGTH = 200;

/** Clé d'une étagère : rangement, rayon (vide sans rayon), nom. */
export const shelfKey = (rangement, { rayon, name }) => `${rangement}|${rayon ?? ''}|${name}`;

/** Réglage lu ou reçu → liste de clés valide (textes non vides, sans doublon, bornée). */
export function foldedShelves(value) {
  if (!Array.isArray(value)) return [];
  const keys = value.filter((key) => typeof key === 'string' && key.length > 0 && key.length <= MAX_LENGTH);
  return [...new Set(keys)].slice(0, MAX_KEYS);
}

/** Replie ou déplie une étagère ; retourne la nouvelle liste. */
export function toggleFold(keys, key) {
  return keys.includes(key) ? keys.filter((other) => other !== key) : foldedShelves([...keys, key]);
}

/** Replie (fold true) ou déplie toutes les étagères affichées ; les autres clés du réglage restent. */
export function foldAll(keys, shown, fold) {
  const others = keys.filter((key) => !shown.includes(key));
  return foldedShelves(fold ? [...others, ...shown] : others);
}
