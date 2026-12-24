// Les places des îles (S111, second temps). La carte se garde d'une visite à l'autre : une île qui grandit pousse autour de
// son centre, sans déplacer le reste ; une voisine touchée s'écarte juste assez. Seule une nouvelle île intermédiaire (reliée
// à deux îles connues au moins) fait recalculer toute la carte ; une île isolée se pose dans l'eau libre. Fonctions pures.
//
// Enregistré par personne et par bibliothèque : { iles: [{ id, x, y }], largeur, hauteur } — centres en unités de carte, sans
// la marge. Une liste, non une table : l'id du rivage est vide, ce que Firestore refuse comme nom de champ. Une île disparue
// garde sa place dans la liste, jusqu'au prochain calcul complet.

const TOUCH = 6; // moins d'écart que cela : les deux îles se touchent
const RING = 13; // finesse de la recherche d'eau libre
const MAX_ISLANDS = 2000;

const round = (value) => Math.round(value * 10) / 10;
const isPoint = (value) => Number.isFinite(value) && Math.abs(value) < 1e6;

/** Places lues (Firestore, sauvegarde) : formes inconnues et doublons écartés ; null si rien ne reste. */
export function cleanPlaces(raw) {
  const seen = new Set();
  const iles = (Array.isArray(raw?.iles) ? raw.iles : []).filter((entry) => {
    if (typeof entry?.id !== 'string' || !isPoint(entry.x) || !isPoint(entry.y) || seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  }).slice(0, MAX_ISLANDS).map(({ id, x, y }) => ({ id, x, y }));
  if (!iles.length) return null;
  const size = (value) => (isPoint(value) && value > 0 ? value : 0);
  return { iles, largeur: size(raw.largeur), hauteur: size(raw.hauteur) };
}

/** Pour comparer deux jeux de places, quel que soit l'ordre de leurs champs. */
export const placesKey = (places) => (places ? JSON.stringify([places.largeur, places.hauteur, ...places.iles.map(({ id, x, y }) => [id, x, y])]) : places);

/** Les places d'une carte (coins des îles), à enregistrer ; known : les îles absentes y gardent la leur. */
export function placesOf(boxes, { largeur, hauteur }, known = null) {
  const present = new Set(boxes.map(({ id }) => id));
  return {
    iles: [...boxes.map(({ id, x, y, width, height }) => ({ id, x: round(x + width / 2), y: round(y + height / 2) })), ...(known?.iles ?? []).filter(({ id }) => !present.has(id))],
    largeur: round(largeur),
    hauteur: round(hauteur),
  };
}

const near = (a, b, gap) => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/** L'eau libre la plus proche d'un point, par cercles de plus en plus larges ; dans la carte si possible. */
function freeSpot(box, boxes, [cx, cy], { largeur, hauteur }, gap) {
  const reach = Math.hypot(largeur, hauteur) + box.width + box.height;
  for (const inside of [true, false]) {
    for (let radius = 0; radius <= (inside ? reach : reach * 4); radius += RING) {
      const steps = Math.max(1, Math.ceil((2 * Math.PI * radius) / RING));
      for (let step = 0; step < steps; step += 1) {
        const angle = (2 * Math.PI * step) / steps;
        const spot = { ...box, x: cx + Math.sin(angle) * radius - box.width / 2, y: cy - Math.cos(angle) * radius - box.height / 2 };
        if (inside && (spot.x < 0 || spot.y < 0 || spot.x + spot.width > largeur || spot.y + spot.height > hauteur)) continue;
        if (!boxes.some((other) => near(spot, other, gap))) return spot;
      }
    }
  }
  return { ...box, x: 0, y: Math.max(0, ...boxes.map(({ y, height }) => y + height)) + gap };
}

/** De deux îles qui se touchent, la plus petite va dans l'eau libre la plus proche ; elle n'en pousse aucune autre. → nombre d'îles écartées. */
function spread(boxes, sea, gap) {
  const order = [...boxes].sort((a, b) => b.width * b.height - a.width * a.height || (a.id < b.id ? -1 : 1));
  let count = 0;
  order.forEach((box, index) => {
    if (!order.slice(0, index).some((bigger) => near(bigger, box, TOUCH))) return;
    const { x, y } = freeSpot(box, order.filter((other) => other !== box), [box.x + box.width / 2, box.y + box.height / 2], sea, gap);
    Object.assign(box, { x: Math.round(x), y: Math.round(y) });
    count += 1;
  });
  return count;
}

/**
 * Pose les îles d'après les places connues. boxes : [{ id, width, height }] ; links : [{ a, b }] ; known : cleanPlaces.
 * → { boxes: [{ id, x, y, width, height }], changed } ; { recompute: true, because: [id] } quand la carte est à refaire
 * (because : les îles intermédiaires) ; null sans places connues.
 */
export function placeIslands({ boxes, links, known, gap = 24 }) {
  const places = new Map((known?.iles ?? []).map(({ id, x, y }) => [id, [x, y]]));
  const settled = boxes.filter(({ id }) => places.has(id));
  if (!settled.length) return null;
  const old = new Set(settled.map(({ id }) => id));
  const fresh = boxes.filter(({ id }) => !old.has(id));
  const neighbours = (id) => [...new Set(links.filter(({ a, b }) => a === id || b === id).map(({ a, b }) => (a === id ? b : a)))].filter((other) => old.has(other));
  const because = fresh.filter(({ id }) => neighbours(id).length >= 2).map(({ id }) => id);
  if (because.length) return { recompute: true, because };
  const placed = settled.map((box) => {
    const [x, y] = places.get(box.id);
    return { ...box, x: Math.round(x - box.width / 2), y: Math.round(y - box.height / 2) };
  });
  const pushes = spread(placed, known, gap);
  for (const box of [...fresh].sort((a, b) => (a.id === '') - (b.id === '') || b.width * b.height - a.width * a.height || (a.id < b.id ? -1 : 1))) {
    const [friend] = neighbours(box.id);
    const at = friend == null ? null : placed.find(({ id }) => id === friend);
    const target = at ? [at.x + at.width / 2, at.y + at.height / 2] : [known.largeur / 2, box.id === '' ? known.hauteur : known.hauteur / 2];
    const spot = freeSpot(box, placed, target, known, gap);
    placed.push({ ...spot, x: Math.round(spot.x), y: Math.round(spot.y) });
  }
  return { boxes: placed, changed: pushes > 0 || fresh.length > 0 };
}
