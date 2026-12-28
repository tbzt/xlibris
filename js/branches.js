// Le tracé de l'arbre (S144) : du temps vers la page, et la place des fils. Fonctions pures ; le dessin est dans js/ui/tree-drawing.js.

/** Échelle entre l'instant (ms) et la hauteur : anchors [[instant, y]], l'instant croissant monte dans la page. Rend { yOf, timeAt }. */
export function timeScale(anchors) {
  const points = anchors.toSorted((a, b) => a[0] - b[0] || b[1] - a[1]);
  // Une date plus récente n'est jamais plus bas.
  for (let i = 1; i < points.length; i += 1) if (points[i][1] > points[i - 1][1]) points[i] = [points[i][0], points[i - 1][1]];
  const between = (value, key, other) => {
    const rising = key === 0;
    if (!points.length) return 0;
    if (rising ? value <= points[0][0] : value >= points[0][1]) return points[0][other];
    let [low, high] = [0, points.length - 1];
    if (rising ? value >= points[high][0] : value <= points[high][1]) return points[high][other];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (rising ? points[middle][0] <= value : points[middle][1] >= value) low = middle;
      else high = middle;
    }
    const [a, b] = [points[low], points[high]];
    return b[key] === a[key] ? b[other] : a[other] + (b[other] - a[other]) * (value - a[key]) / (b[key] - a[key]);
  };
  return { yOf: (time) => between(time, 0, 1), timeAt: (y) => between(y, 1, 0) };
}

/**
 * Un couloir par fil, sans croisement de front : les fils ouverts d'abord, puis les plus longs ; au-delà de `count` de front, le fil n'a pas de
 * tracé (sa durée est dite dans sa phrase). threads : [{ id, top, bottom, open, length }] → Map id → rang du couloir.
 */
export function assignLanes(threads, count, gap = 14) {
  const lanes = Array.from({ length: count }, () => []);
  const placed = new Map();
  for (const thread of threads.toSorted((a, b) => Number(b.open) - Number(a.open) || b.length - a.length)) {
    const lane = lanes.findIndex((busy) => busy.every(({ top, bottom }) => thread.top > bottom + gap || thread.bottom < top - gap));
    if (lane < 0) continue;
    lanes[lane].push(thread);
    placed.set(thread.id, lane);
  }
  return placed;
}

/** Le sol : un dos par volume, par salle. → { rows, segments: [{ salle, count, x, width, perRow, step }] }. */
export function soilLayout(sol, order, width) {
  const total = order.reduce((sum, salle) => sum + (sol[salle] ?? 0), 0);
  if (!total) return { rows: 0, segments: [] };
  const rows = Math.min(8, Math.max(1, Math.ceil((total * 3) / width)));
  const step = Math.min(12, width / (total / rows + order.length));
  let x = 0;
  const segments = order.filter((salle) => sol[salle]).map((salle) => {
    const perRow = Math.ceil(sol[salle] / rows);
    const segment = { salle, count: sol[salle], x, width: perRow * step, perRow, step };
    x += segment.width;
    return segment;
  });
  return { rows, segments };
}
