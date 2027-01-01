// L'adresse d'un volume (S191) : « #/volume?id=… ». L'écran est celui de la Collection, la fiche ouverte. L'adresse ne dit pas la bibliothèque :
// un volume peut changer de bibliothèque affichée d'un appareil à l'autre ; il est cherché dans toutes celles du compte. Fonctions pures.

const PATH = '#/volume';

export const volumeHref = (id) => `${PATH}?id=${encodeURIComponent(id)}`;

/** Volume que désigne une adresse, ou null. */
export function volumeOf(hash) {
  const [path, query = ''] = (hash ?? '').split('?');
  return path === PATH ? new URLSearchParams(query).get('id')?.trim() || null : null;
}

/** L'adresse, telle que l'écran la voit : une fiche ouverte reste la Collection. */
export const screenHash = (hash) => (!hash || hash.split('?')[0] === PATH ? '#/' : hash);
