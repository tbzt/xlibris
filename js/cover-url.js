// Adresse de la meilleure image d'une couverture, et marges blanches des images de boutique (2026-12-23). Fonctions pures.

/** Tailles de Philibert, mesurées le 2026-12-23 : cart 80 px, large 372 px, thickbox 1 024 px, toutes carrées. */
const SMALL = /^(https:\/\/cdn\d*\.philibertnet\.com\/\d+)-(?!thickbox_)[a-z_]+_default\//;
export const isPadded = (url) => /^https:\/\/cdn\d*\.philibertnet\.com\//.test(url ?? '');

/** La fiche technique d'une page Philibert ne cite que la miniature du panier ; la grande est à la même adresse, au nom de taille près. */
export const bestCover = (url) => (typeof url === 'string' ? url.replace(SMALL, '$1-thickbox_default/') : url);

/**
 * Rapport largeur / hauteur de la couverture dans une image carrée, blanche à gauche et à droite. pixels : RVBA à plat. Si du blanc
 * l'entoure aussi en haut et en bas, on ne sait pas où la couverture s'arrête (elle peut être blanche) : l'image entière est gardée.
 */
export function contentRatio(pixels, width, height) {
  const blank = (x, y) => {
    const at = (y * width + x) * 4;
    return pixels[at + 3] < 16 || Math.min(pixels[at], pixels[at + 1], pixels[at + 2]) > 243;
  };
  const every = (length, test) => Array.from({ length }, (_, index) => index).every(test);
  const columnBlank = (x) => every(height, (y) => blank(x, y));
  const rowBlank = (y) => every(width, (x) => blank(x, y));
  const whole = width / height;
  const edge = Math.ceil(height * 0.08);
  if (every(edge, rowBlank) || every(edge, (y) => rowBlank(height - 1 - y))) return whole;
  let side = 0; // l'image est rognée des deux côtés à la fois : la marge la plus mince décide
  while (side < width / 2 && columnBlank(side) && columnBlank(width - 1 - side)) side += 1;
  return (width - 2 * side) / height;
}
