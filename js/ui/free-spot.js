// Un vide où passer (docs/brief-gardien.md § 5) : un rectangle visible de l'écran sans texte, ni image, ni rien qui se touche, posé juste
// au-dessus de quelque chose, pour que ce qui en sort semble venir de derrière. Rien trouvé : null, et l'on ne vient pas.
//
// On relève les rectangles de ce qui se voit, plutôt que de sonder l'écran point par point (200 à 350 ms sur un mur de 459 volumes).

const MARGIN = 4; // px laissés libres sur les côtés et au-dessus
const ACROSS = 24; // px entre deux places essayées
const TAKEN = 'a, button, input, select, textarea, label, summary, img, svg, canvas, video, nav, dialog, [role="button"], [role="img"], [role="search"], [tabindex="0"]';

/** Ce qui se voit : { taken: [ce qu'on ne recouvre pas], frames: [fonds et cadres, dont on ne franchit pas le bord] }. */
function survey(screen) {
  const taken = [];
  const frames = [];
  const seen = (rect) => rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < screen.height && rect.right > 0 && rect.left < screen.width;
  const range = document.createRange();
  const walk = (element) => {
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (!child.data.trim()) continue;
        range.selectNodeContents(child);
        taken.push(...[...range.getClientRects()].filter(seen));
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const rect = child.getBoundingClientRect();
        if (!seen(rect)) { // une boîte vide, ou un en-tête sorti de l'écran, peut garder à l'écran ce qu'elle contient (barre d'onglets)
          const hollow = !rect.width || !rect.height;
          if (child.matches('header') || (hollow && child.childElementCount && getComputedStyle(child).display !== 'none')) walk(child);
          continue;
        }
        if (child.matches(TAKEN)) {
          taken.push(rect);
          continue;
        }
        const { backgroundColor, backgroundImage, borderTopWidth, position, visibility } = getComputedStyle(child);
        if (visibility === 'hidden') continue;
        if (position === 'fixed' || position === 'sticky') taken.push(rect); // il glisse par-dessus le reste
        else if (backgroundImage !== 'none' || borderTopWidth !== '0px' || !/^rgba\(.*, 0\)$|^transparent$/.test(backgroundColor)) frames.push(rect);
        walk(child);
      }
    }
  };
  walk(document.body);
  return { taken, frames };
}

/** random : un nombre de 0 à 1. → { left, top, width, height } dans la fenêtre, ou null. */
export function findSpot({ width, height, random = Math.random }) {
  const screen = { width: document.documentElement.clientWidth, height: innerHeight };
  const { taken, frames } = survey(screen);
  const inside = (x, y) => y >= screen.height - 1 || taken.some((rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
  const free = (zone) => !taken.some((rect) => zone.left - MARGIN < rect.right && zone.right + MARGIN > rect.left && zone.top - MARGIN < rect.bottom && zone.bottom > rect.top + 1)
    && !frames.some((rect) => {
      const apart = zone.left >= rect.right || zone.right <= rect.left || zone.top >= rect.bottom || zone.bottom <= rect.top;
      const within = zone.left >= rect.left && zone.right <= rect.right && zone.top >= rect.top && zone.bottom <= rect.bottom + 1;
      return !apart && !within;
    });
  const spots = [];
  const grounds = [...taken, { left: 0, right: screen.width, top: screen.height }];
  for (const ground of grounds) {
    const bottom = Math.floor(ground.top);
    const top = bottom - height;
    if (top < MARGIN || bottom > screen.height) continue;
    const last = Math.min(ground.right, screen.width - MARGIN - width);
    for (let left = Math.max(ground.left, MARGIN); left <= last; left += ACROSS) {
      // Il lui faut de quoi se cacher sur presque toute sa largeur : un livre, ou plusieurs qui se touchent presque.
      const hidden = [0.15, 0.4, 0.6, 0.85].filter((part) => inside(left + width * part, bottom + 2)).length >= 3;
      if (hidden && free({ left, top, right: left + width, bottom })) spots.push({ left, top, width, height });
    }
  }
  // Dernière vérification, au toucher : rien d'actif sous lui, quoi qu'en dise le relevé.
  for (let tries = 0; tries < 20 && spots.length; tries += 1) {
    const [spot] = spots.splice(Math.floor(random() * spots.length), 1);
    if (untouched(spot)) return spot;
  }
  return null;
}

function untouched({ left, top, width, height }) {
  for (let y = top + 2; y < top + height; y += 10) {
    for (let x = left + 2; x < left + width; x += 10) {
      if (document.elementFromPoint(x, y)?.closest(TAKEN)) return false;
    }
  }
  return true;
}
