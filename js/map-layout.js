// Dessin de la carte culturelle (S150) : où vont les noms autour d'un centre ou le long d'un chemin, et quelles étiquettes tiennent
// au zoom courant. Fonctions pures, sans hasard. La vue d'ensemble reste placée par layoutGraph (culture.js).

const SECTORS = ['univers', 'ensemble', 'editeur', 'auteur']; // en tournant depuis le haut

/** Écarte les points qui se touchent ; ceux de pinned ne bougent pas. points : [{ id, x, y, width, height }], modifiés sur place. */
export function spread(points, { gap = 10, pinned = new Set() } = {}) {
  for (let pass = 0; pass < 300; pass += 1) {
    let touching = false;
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const [one, two] = [points[i], points[j]];
        const overX = (one.width + two.width) / 2 + gap - Math.abs(one.x - two.x);
        const overY = (one.height + two.height) / 2 + gap - Math.abs(one.y - two.y);
        if (overX <= 0.01 || overY <= 0.01) continue;
        touching = true;
        const [axis, over] = overX < overY ? ['x', overX] : ['y', overY];
        const side = one[axis] <= two[axis] ? -1 : 1;
        const [firstHeld, secondHeld] = [pinned.has(one.id), pinned.has(two.id)];
        one[axis] += firstHeld ? 0 : side * over * (secondHeld ? 1 : 0.5);
        two[axis] -= secondHeld ? 0 : side * over * (firstHeld ? 1 : 0.5);
      }
    }
    if (!touching) break;
  }
  return points;
}

/**
 * Un nom au centre, ses voisins autour, un quartier par type ; les noms à deux pas (par : le voisin qui les amène) sur l'anneau
 * extérieur, en face de lui. nodes : le centre d'abord. boxes : Map id → { width, height }. Retour : Map id → { x, y }.
 */
export function layoutAround(nodes, boxes, { width, height }) {
  const [centre, ...others] = nodes;
  const near = others.filter(({ par }) => !par);
  const children = new Map(near.map(({ id }) => [id, others.filter(({ par }) => par === id)]));
  const distant = near.length < others.length;
  const groups = SECTORS.map((type) => near.filter((node) => node.type === type)).filter((group) => group.length);
  const weight = ({ id }) => Math.max(1, children.get(id).length);
  const total = near.reduce((sum, node) => sum + weight(node), 0) + groups.length; // un blanc sépare les quartiers
  const points = [{ id: centre.id, x: 0, y: 0, ...boxes.get(centre.id) }];
  const put = ({ id }, slot, ring) => {
    const angle = (slot / total) * 2 * Math.PI - Math.PI / 2;
    points.push({ id, x: Math.cos(angle) * width * 0.4 * ring, y: Math.sin(angle) * height * 0.4 * ring, ...boxes.get(id) });
  };
  let slot = -(groups[0] ?? []).reduce((sum, node) => sum + weight(node), 0) / 2; // le premier quartier, centré en haut
  for (const group of groups) {
    group.forEach((node, index) => {
      const share = weight(node);
      put(node, slot + share / 2, distant ? 0.52 + (index % 2) * 0.12 : near.length > 9 ? [0.62, 1][index % 2] : 0.8);
      children.get(node.id).forEach((child, rank) => put(child, slot + rank + 0.5, 0.95 + (rank % 2) * 0.12));
      slot += share;
    });
    slot += 1;
  }
  return new Map(spread(points, { pinned: new Set([centre.id]) }).map(({ id, x, y }) => [id, { x, y }]));
}

/** Un chemin, en lacets : de gauche à droite, ou de haut en bas sur un cadre étroit. */
export function layoutPath(nodes, { width, height }) {
  const steps = Math.max(1, nodes.length - 1);
  return new Map(nodes.map(({ id }, index) => {
    const along = index / steps - 0.5;
    const aside = steps < 2 ? 0 : (index % 2 ? 0.5 : -0.5) * 0.34;
    return [id, width >= height ? { x: along * width * 0.76, y: aside * height } : { x: aside * width * 1.2, y: along * height * 0.78 }];
  }));
}

const LEADERS = 4; // les premiers noms s'écrivent même par-dessus une forme, jamais sur une autre étiquette
const crosses = (one, two) => one.left < two.right && one.right > two.left && one.top < two.bottom && one.bottom > two.top;

/**
 * Étiquettes visibles, dans l'ordre reçu (les plus importantes d'abord) : chacune prend la première place libre, dessous, dessus, à
 * droite, à gauche ou en coin de sa forme, sans recouvrir une forme ni une autre étiquette. points : [{ id, x, y, half: { x, y } (demi-forme),
 * width, height (étiquette), forced }]. Retour : Map id → 'bas' | 'haut' | 'droite' | 'gauche' | un coin ('bas-droite'…) ; les autres se taisent.
 */
export function placeLabels(points, frame, gap = 4) {
  const shapes = points.map(({ id, x, y, half }) => ({ id, left: x - half.x, right: x + half.x, top: y - half.y, bottom: y + half.y }));
  const taken = [];
  const sides = new Map();
  for (const [rank, { id, x, y, half, width, height, forced }] of points.entries()) {
    const at = (left, top) => ({ left, top, right: left + width, bottom: top + height });
    const places = [
      ['bas', at(x - width / 2, y + half.y + gap)], ['haut', at(x - width / 2, y - half.y - gap - height)],
      ['droite', at(x + half.x + gap, y - height / 2)], ['gauche', at(x - half.x - gap - width, y - height / 2)],
      ['bas-droite', at(x + half.x, y + half.y)], ['bas-gauche', at(x - half.x - width, y + half.y)],
      ['haut-droite', at(x + half.x, y - half.y - height)], ['haut-gauche', at(x - half.x - width, y - half.y - height)],
    ];
    const inside = ({ left, right, top, bottom }) => left >= 0 && top >= 0 && right <= frame.width && bottom <= frame.height;
    const found = places.find(([, box]) => inside(box) && !taken.some((other) => crosses(box, other)) && !shapes.some((shape) => shape.id !== id && crosses(box, shape)))
      ?? (rank < LEADERS ? places.find(([, box]) => inside(box) && !taken.some((other) => crosses(box, other))) : null)
      ?? (forced ? places.find(([, box]) => inside(box)) ?? places[0] : null);
    if (!found) continue;
    sides.set(id, found[0]);
    taken.push(found[1]);
  }
  return sides;
}

/** Regard qui montre tous les points : écran = point × k + { x, y }. */
export function fitView(points, { width, height }, { margin = 56, most = 1.6 } = {}) {
  if (!points.length) return { k: 1, x: width / 2, y: height / 2 };
  const edge = (axis, side, pick) => pick(...points.map((point) => point[axis] + side * point.half[axis]));
  const [left, right, top, bottom] = [edge('x', -1, Math.min), edge('x', 1, Math.max), edge('y', -1, Math.min), edge('y', 1, Math.max)];
  const k = Math.min(most, Math.max(1, width - 2 * margin) / Math.max(1, right - left), Math.max(1, height - 2 * margin) / Math.max(1, bottom - top));
  return { k, x: width / 2 - ((left + right) / 2) * k, y: height / 2 - ((top + bottom) / 2) * k };
}

/** Le nom le plus proche dans une direction ('ArrowLeft'…), pour aller de l'un à l'autre au clavier ; null au bord. */
export function nextToward(points, id, key) {
  const from = points.find((point) => point.id === id);
  const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  const [best] = points.filter((point) => point.id !== id).map((point) => {
    const [x, y] = [point.x - from.x, point.y - from.y];
    const ahead = x * dx + y * dy;
    return { id: point.id, ahead, score: ahead + 2.5 * Math.abs(x * dy - y * dx) };
  }).filter(({ ahead }) => ahead > 1).sort((a, b) => a.score - b.score);
  return best?.id ?? null;
}
