// Adresse de la meilleure image d'une couverture, et marges blanches des images de boutique (2026-12-23). Fonctions pures.

/** Tailles de Philibert, mesurées le 2026-12-23 : cart 80 px, large 372 px, thickbox 1 024 px, toutes carrées. */
const SMALL = /^(https:\/\/cdn\d*\.philibertnet\.com\/\d+)-(?!thickbox_)[a-z_]+_default\//;
export const isPadded = (url) => /^https:\/\/cdn\d*\.philibertnet\.com\//.test(url ?? '');

/** La fiche technique d'une page Philibert ne cite que la miniature du panier ; la grande est à la même adresse, au nom de taille près. */
export const bestCover = (url) => (typeof url === 'string' ? url.replace(SMALL, '$1-thickbox_default/') : url);

const WHITE = 240; // le JPEG salit un peu le blanc
const STRAY = 0.01; // part de points non blancs admise sur une ligne vide
const EDGE = 0.4; // un bord de couverture est coloré sur une bonne part de sa longueur ; du texte sur fond blanc, non
const LOOSE = 0.02; // marge laissée quand le bord n'est pas net (boîte photographiée de biais, couverture blanche)
const SMALLEST = 0.35;

/**
 * Où est la couverture dans une image de boutique entourée de blanc : { top, right, bottom, left }, parts à retirer de chaque côté
 * (0 à 1), ou null s'il n'y a rien à retirer ou si le résultat serait douteux. pixels : RVBA à plat.
 */
export function contentBox(pixels, width, height) {
  const filled = (x, y) => {
    const at = (y * width + x) * 4;
    return pixels[at + 3] > 16 && Math.min(pixels[at], pixels[at + 1], pixels[at + 2]) < WHITE;
  };
  const share = (length, test) => {
    let count = 0;
    for (let index = 0; index < length; index += 1) if (test(index)) count += 1;
    return count / length;
  };
  const row = (y, from = 0, to = width) => share(to - from, (index) => filled(from + index, y));
  const column = (x, from = 0, to = height) => share(to - from, (index) => filled(x, from + index));
  let [left, right, top, bottom] = [0, width - 1, 0, height - 1];
  while (top < bottom && row(top) <= STRAY) top += 1;
  while (bottom > top && row(bottom) <= STRAY) bottom -= 1;
  while (left < right && column(left) <= STRAY) left += 1;
  while (right > left && column(right) <= STRAY) right -= 1;
  const [wide, high] = [right - left + 1, bottom - top + 1];
  if (wide < width * SMALLEST || high < height * SMALLEST) return null;
  // Bord net : deux lignes de plus, encore pâles, sont retirées. Bord flou : un peu d'air est gardé.
  const inside = 2;
  const sharpRow = (y) => row(y, left, right + 1) >= EDGE;
  const sharpColumn = (x) => column(x, top, bottom + 1) >= EDGE;
  const cut = (removed, sharp, length) => (removed ? Math.max(0, sharp ? (removed + 2) / length : removed / length - LOOSE) : 0);
  const box = {
    top: cut(top, sharpRow(top + inside), height),
    right: cut(width - 1 - right, sharpColumn(right - inside), width),
    bottom: cut(height - 1 - bottom, sharpRow(bottom - inside), height),
    left: cut(left, sharpColumn(left + inside), width),
  };
  return Object.values(box).some((part) => part > 0) ? box : null;
}

/** Rapport largeur / hauteur de ce qui reste d'une image une fois box retirée. */
export const boxRatio = (box, width, height) => (width * (1 - (box?.left ?? 0) - (box?.right ?? 0))) / (height * (1 - (box?.top ?? 0) - (box?.bottom ?? 0)));
