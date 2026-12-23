// Ex-libris (S78) : la marque du propriétaire collée dans un livre, en guise d'avatar. Un motif, une couleur, des initiales ; jamais
// de photo. Vu des membres de ses bibliothèques. Fonctions pures.

export const PROFILE_NAME_MAX = 40;
export const COLORS = ['Bordeaux', 'Sapin', 'Bleu nuit', 'Ocre', 'Prune', 'Ardoise', 'Terre', 'Pétrole'];
/** Dessins au trait, sur une grille de 24. */
export const MOTIFS = {
  livre: ['Livre', 'M4 6.5c3-1.3 5.5-1 8 .8 2.5-1.8 5-2.1 8-.8V18c-3-1.2-5.5-1-8 .7-2.5-1.7-5-1.9-8-.7zM12 7.3v11.4'],
  hibou: ['Hibou', 'M6 9c0-2-.6-3.600-.6-5 1.800 0 3 .7 3.800 1.500a8 8 0 0 1 5.600 0C15.600 4.700 16.800 4 18.600 4c0 1.400-.6 3-.6 5v5c0 4-2.700 6-6 6s-6-2-6-6zM9.300 8.200a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zM14.700 8.200a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zM11.200 13l.8 1.300.8-1.300M9.300 16.700c.9.700 1.800.7 2.700 0 .9.7 1.800.7 2.700 0'],
  chat: ['Chat', 'M6 5l3 2.500a8 8 0 0 1 6 0L18 5v7c0 4-2.700 7-6 7s-6-3-6-7zM9.500 11.300v.8M14.500 11.300v.8M11.200 14.500h1.600l-.8 1zM3.500 13l3 .7M20.500 13l-3 .7'],
  de: ['Dé', 'M12 3l7.800 4.500v9L12 21l-7.800-4.500v-9zM12 3L7.400 13.500h9.200zM7.400 13.500L12 21l4.600-7.500M4.200 7.500l3.200 6M19.800 7.500l-3.200 6M4.200 16.500l3.200-3M19.800 16.500l-3.200-3'],
  epee: ['Épée', 'M12 2.500l1.800 2.500v9h-3.600V5zM7.500 14h9M12 14v5M10.500 20.500h3'],
  cle: ['Clé', 'M8.500 4.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11.300 11.300l8.200 8.200M15.500 15.500l2.200-2.200M18 18l2-2'],
  phare: ['Phare', 'M9.500 9h5L16 20H8zM9.800 9V6.500h4.400V9M9 6.500L12 4l3 2.500M4.500 5l2.500 1M4.500 9.500L7 9M19.500 5L17 6M19.500 9.500L17 9M8.900 13.500h6.200M6 20h12'],
  lune: ['Lune', 'M18.500 14.500A7.500 7.500 0 1 1 10 4.500a6 6 0 0 0 8.500 10zM17 4.500v3M15.500 6h3'],
  plume: ['Plume', 'M19.500 4.500C12 5 7 9.500 6.500 16.500l-2 3M6.500 16.500c6 .5 11-4 13-12M9 12.800l4-.5M8 15.500l6-.8'],
  couronne: ['Couronne', 'M4.500 17.500L3.500 8l5 4L12 5.500l3.500 6.500 5-4-1 9.500zM4.500 20.500h15'],
  vinyle: ['Vinyle', 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM12 6.200A5.800 5.800 0 0 0 6.200 12M12 17.800a5.800 5.800 0 0 0 5.800-5.800'],
  arbre: ['Arbre', 'M12 21v-8M12 3.500a4.500 4.500 0 0 0-4.300 5.800A3.800 3.800 0 0 0 9 16.500h6a3.800 3.800 0 0 0 1.300-7.200A4.500 4.500 0 0 0 12 3.500zM12 15.500l2.500-2.500M8.500 21h7'],
};

/** Couleur stable d'une personne qui n'a rien choisi. */
const colorOf = (text) => [...text].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) % 9973, 7) % COLORS.length;

/** Profil lisible : { nom, motif, couleur }, complété par des valeurs stables. */
export function cleanProfile(raw, name = '') {
  const nom = (typeof raw?.nom === 'string' ? raw.nom : '').replace(/\s+/g, ' ').trim().slice(0, PROFILE_NAME_MAX) || name;
  const from = raw?.exlibris ?? raw;
  return {
    nom,
    motif: Object.hasOwn(MOTIFS, from?.motif ?? '') ? from.motif : 'livre',
    couleur: Number.isInteger(from?.couleur) && from.couleur >= 0 && from.couleur < COLORS.length ? from.couleur : colorOf(nom),
  };
}

/** « Camille Dupont » → « CD » ; deux lettres au plus. */
export function initials(name) {
  const words = String(name ?? '').split(/[\s\-'’]+/).filter((word) => /\p{L}/u.test(word));
  return [words[0], words.length > 1 ? words.at(-1) : ''].map((word) => (word ?? '').match(/\p{L}/u)?.[0] ?? '').join('').toLocaleUpperCase('fr');
}
