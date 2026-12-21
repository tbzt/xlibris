// Étagères repliées (S37 ; rayons et mur, S38). Fonctions pures ; l'état est dans les réglages (store.js, etageresRepliees).
//
// Une étagère est désignée par le rangement qui l'a produite et son titre : « type|BD|Mangas », « genre||Roman ».
// Changer de rangement montre donc d'autres étagères, chacune avec son propre état ; une clé dont l'étagère
// n'existe plus (catégorie vidée) est sans effet et disparaît au prochain « Tout déplier ».

const MAX_KEYS = 300;
const MAX_LENGTH = 200;

/** Clé d'un rayon entier (S38) : « type|Livres » ; deux parties, donc distincte de celle d'une catégorie. */
export const rayonKey = (rangement, rayon) => `${rangement}|${rayon}`;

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

// Rayons (S38) : découpage des groupes d'un rangement par rayon (Livres › Romans…).

/** Le rangement découpe-t-il en rayons (rangement par rayon : Livres › Romans…) ? */
export const hasRayons = (groups) => groups.length > 1 && groups.every(({ rayon }) => rayon);

/** Groupes consécutifs d'un même rayon. */
export function byRayon(groups) {
  const rayons = [];
  for (const group of groups) {
    if (rayons.at(-1)?.rayon !== group.rayon) rayons.push({ rayon: group.rayon, groups: [] });
    rayons.at(-1).groups.push(group);
  }
  return rayons;
}

/** Catégorie qui répète son rayon, seule dans celui-ci : affichée sans titre. */
export const repeatsRayon = (members) => members.length === 1 && members[0].name.toLowerCase() === members[0].rayon?.toLowerCase();

/** En-tête de rayon : nombre de catégories et de volumes. */
export const rayonCount = (groups) => {
  const volumes = groups.reduce((sum, { items }) => sum + items.length, 0);
  return `${countOf(groups.length, 'catégorie')} · ${countOf(volumes, 'volume')}`;
};


/** « 1 catégorie », « 2 volumes » (comme plural() des vues, sans dépendre du navigateur). */
function countOf(count, word) {
  return `${count.toLocaleString('fr')} ${word}${count > 1 ? 's' : ''}`;
}
