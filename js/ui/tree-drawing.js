// Le dessin de l'arbre (S144, docs/brief-recit.md § 6) : à gauche du tronc, une bande par salle, large selon son nombre de volumes ; à droite,
// les fils ; au pied, un dos par volume arrivé sans date. Décoratif : tout ce qu'il montre est écrit dans la liste. Une main par style :
// aplats au Cabinet, signets de tissu le long d'un montant au Rayonnage, gravure au Classique.

import { assignLanes, soilLayout, timeScale } from '../branches.js';
import { SALLES } from '../style.js';
import { countsAt } from '../threads.js';

const ROOMS = Object.keys(SALLES);
const NS = 'http://www.w3.org/2000/svg';
const HANDS = {
  cabinet: { bar: 14, thick: 11, trunk: 'var(--ink)', dash: '17 11' },
  rayonnage: { bar: 22, thick: 13, trunk: 'var(--wood)', dash: '', ribbon: true },
  classique: { bar: 5, thick: 2.5, trunk: 'var(--ink)', dash: '7 5', engraved: true },
};
const color = (salle) => (salle ? `var(--vie-${salle})` : 'var(--ink)');
const at = (day, hour = '12:00:00') => Date.parse(`${day}T${hour}Z`);
const f = (value) => value.toFixed(1);

/** Mesures d'une largeur : tronc, bandes, couloirs, texte. L'écran les reçoit en variables CSS. */
export function geometry(width) {
  if (width < 860) return { small: true, trunk: 66, bands: 52, lanes: [82, 97, 112], pearl: 125, text: 140 };
  const trunk = Math.round(Math.min(400, width * 0.34));
  return { small: false, trunk, bands: 156, lanes: [54, 104, 154].map((x) => trunk + x), pearl: trunk + 196, text: trunk + 226 };
}

/** Tout le SVG. tree : le conteneur ; story : js/threads.js ; nodes : Map fait → élément de liste. */
export function drawTree(tree, story, nodes, style) {
  tree.querySelector(':scope > svg')?.remove();
  const width = tree.clientWidth;
  const height = tree.scrollHeight;
  if (!width || !height) return;
  const g = geometry(width);
  const hand = HANDS[style] ?? HANDS.cabinet;
  const [bar, thick] = g.small ? [Math.max(4, hand.bar * 0.45), Math.max(2, hand.thick * 0.5)] : [hand.bar, hand.thick];
  const origin = tree.getBoundingClientRect();
  const boxOf = (node) => { const box = node.getBoundingClientRect(); return { top: box.top - origin.top, bottom: box.bottom - origin.top, left: box.left - origin.left }; };
  /** Le milieu de la première ligne du titre. */
  const lineOf = (node) => { const title = node.querySelector('.life-title') ?? node; const size = parseFloat(getComputedStyle(title).fontSize); return boxOf(title).top + size * 0.62; };

  const head = lineOf(tree.querySelector('.life-head'));
  const soil = tree.querySelector('.life-soil');
  const soilBox = boxOf(soil);
  const anchors = [[at(story.today, '23:59:00'), head]];
  for (const node of tree.querySelectorAll('.life-year')) {
    const { top, bottom } = boxOf(node);
    const end = `${node.dataset.year}-12-31`;
    if (end < story.today) anchors.push([at(end, '23:59:00'), top]);
    anchors.push([at(`${node.dataset.year}-01-01`, '00:00:00'), bottom]);
  }
  const places = new Map([...nodes].map(([fact, node]) => [fact, lineOf(node)]));
  for (const [fact, y] of places) anchors.push([at(fact.date), y]);
  const { yOf, timeAt } = timeScale(anchors);
  const start = at(story.debut);
  const base = soilBox.top;
  const out = [];
  const path = (d, attrs) => out.push(`<path d="${d}" ${attrs}/>`);
  const T = g.trunk;

  // Le sol.
  const pad = g.small ? 14 : 0;
  const { rows, segments } = soilLayout(story.sol, ROOMS, width - 2 * pad);
  const rowHeight = Number(soil.dataset.row);
  const ground = soilBox.bottom - rows * (rowHeight + 6);
  const planks = [];
  const roomAt = new Map();
  for (const { salle, count, x, width: wide, step } of segments) {
    let d = '';
    for (let i = 0; i < count; i += 1) {
      const h = rowHeight * (0.7 + 0.28 * (((i * 7919) % 97) / 97));
      const left = pad + x + Math.floor(i / rows) * step;
      const bottom = ground + ((i % rows) + 1) * (rowHeight + 6) - 6;
      d += `M${f(left)} ${f(bottom)}v-${f(h)}h${f(Math.max(0.8, step * 0.78))}v${f(h)}z`;
    }
    path(d, hand.engraved ? `fill="url(#hatch-${salle})" stroke="${color(salle)}" stroke-width=".7"` : `fill="${color(salle)}"`);
    roomAt.set(salle, [pad + x, pad + x + wide]);
  }
  for (let row = 0; row < rows; row += 1) planks.push(`<rect x="${pad}" y="${f(ground + (row + 1) * (rowHeight + 6) - 6)}" width="${width - 2 * pad}" height="${hand.ribbon ? 6 : hand.engraved ? 1 : 3}" fill="${hand.ribbon ? 'var(--wood)' : 'var(--ink)'}"/>`);

  // Les bandes : contre le tronc, vers la gauche, dans l'ordre des salles.
  const totalAt = (time) => Object.values(countsAt(story, time)).reduce((a, b) => a + b, 0);
  const most = Math.max(1, totalAt(start), ...story.mouvements.filter((move, index, all) => move.at !== all[index + 1]?.at).map((move) => totalAt(move.at)));
  const scale = Math.min(g.small ? 1.5 : 4, g.bands / most);
  const edges = (time) => {
    const counts = countsAt(story, time);
    let left = T - bar / 2 - Object.values(counts).reduce((a, b) => a + b, 0) * scale;
    return ROOMS.map((salle) => { const from = left; left += counts[salle] * scale; return [from, left]; });
  };
  const steps = [];
  for (let y = head; y < base; y += 6) steps.push(y);
  steps.push(base);
  const rowsOf = steps.map((y) => [y, edges(y >= base ? start : timeAt(y))]);
  const bandFill = (salle) => (hand.engraved ? `fill="url(#hatch-${salle})" stroke="${color(salle)}" stroke-width=".8"` : `fill="${color(salle)}"`);
  ROOMS.forEach((salle, index) => {
    if (!rowsOf.some(([, list]) => list[index][1] - list[index][0] > 0.05)) return;
    // Sans épaisseur, une bande n'a pas de trait : une salle naît à son premier volume.
    const seen = rowsOf.filter(([, list], i) => [i - 1, i, i + 1].some((k) => rowsOf[k] && rowsOf[k][1][index][1] - rowsOf[k][1][index][0] > 0.05));
    path(`M${seen.map(([y, list]) => `${f(list[index][0])} ${f(y)}`).join('L')}L${seen.toReversed().map(([y, list]) => `${f(list[index][1])} ${f(y)}`).join('L')}Z`, bandFill(salle));
    const room = roomAt.get(salle);
    if (!room) return;
    const [bl, br] = rowsOf.at(-1)[1][index];
    const half = (ground - base) / 2;
    const top = ground - 2;
    path(`M${f(bl)} ${f(base - 1)}V${f(base)}C${f(bl)} ${f(base + half)} ${f(room[0])} ${f(top - half)} ${f(room[0])} ${f(top)}H${f(room[1])}C${f(room[1])} ${f(top - half)} ${f(br)} ${f(base + half)} ${f(br)} ${f(base)}V${f(base - 1)}Z`, bandFill(salle));
  });
  out.push(...planks);

  // Le tronc.
  const foot = base + 16;
  if (hand.engraved) {
    path(`M${T - bar / 2} ${f(foot)}L${T - 1} ${f(head)}H${T + 1}L${T + bar / 2} ${f(foot)}Z`, 'fill="var(--ink)"');
    if (!g.small) path(`M${T + bar} ${f(foot)}L${T + bar * 0.7} ${f(head + 30)}`, 'fill="none" stroke="var(--ink)" stroke-width=".7"');
  } else out.push(`<rect x="${f(T - bar / 2)}" y="${f(head)}" width="${f(bar)}" height="${f(foot - head)}" fill="${hand.trunk}"/>`);
  if (hand.ribbon) out.push(`<rect x="${f(T + bar / 2 - 3)}" y="${f(head)}" width="3" height="${f(foot - head)}" fill="var(--wood-edge)"/>`);

  // Les fils.
  const threads = [];
  for (const [fact, y] of places) {
    if (fact.fil?.perles) continue;
    if (fact.ouvert) threads.push({ id: fact, top: head, bottom: y, open: true, length: base - y });
    else if (fact.fil) {
      const from = at(fact.fil.de);
      const bottom = from <= start ? base : yOf(from);
      threads.push({ id: fact, top: y, bottom: Math.max(bottom, y + 2), open: false, length: fact.fil.jours });
    }
  }
  const lanes = assignLanes(threads, g.lanes.length);
  for (const { id: fact, top, bottom, open } of threads) {
    if (!lanes.has(fact)) continue;
    const X = g.lanes[lanes.get(fact)];
    const c = Math.min(g.small ? 26 : 46, (bottom - top) / 2);
    const turn = Math.max(4, (X - T) * 0.8);
    const end = open ? `V${f(top)}` : `V${f(top + c)}C${X} ${f(top + c / 3)} ${f(X - turn * 0.2)} ${f(top)} ${T} ${f(top)}`;
    const d = `M${T} ${f(bottom)}C${f(X - turn * 0.2)} ${f(bottom)} ${X} ${f(bottom - c / 3)} ${X} ${f(bottom - c)}${end}`;
    path(d, `class="life-thread" fill="none" stroke="${color(fact.salle)}" stroke-width="${thick}"${open && hand.dash ? ` stroke-dasharray="${g.small ? '7 6' : hand.dash}"` : ''}`);
    if (hand.ribbon) {
      path(d, `fill="none" stroke="var(--vie-couture)" stroke-width="1" stroke-dasharray="${open ? '3 5' : '6 4'}"`);
      // Ouvert : le signet dépasse, coupé en queue d'aronde.
      if (open) path(`M${X - thick / 2} ${f(top + 0.5)}v-${f(thick)}l${f(thick / 2)} ${f(thick * 0.6)}l${f(thick / 2)} -${f(thick * 0.6)}v${f(thick)}z`, `fill="${color(fact.salle)}"`);
    }
  }
  // Une campagne : une perle par partie, ni close ni ouverte.
  let pearlFree = Infinity;
  for (const [fact, y] of places) {
    if (!fact.fil?.perles) continue;
    const ys = fact.fil.perles.map((day) => (at(day) <= start ? base : yOf(at(day))));
    const bottom = Math.max(ys[0], y + (g.small ? 9 : 16) * Math.min(ys.length - 1, 12));
    if (Math.max(...[y, bottom]) > pearlFree) continue; // deux campagnes de front : la seconde se lit dans sa phrase
    pearlFree = y - 20;
    const r = g.small ? 3.5 : hand.engraved ? 4 : 7;
    const shown = Math.min(ys.length, Math.max(3, Math.floor((bottom - y) / (r * 2.4)) + 1));
    for (const end of [y, bottom]) path(`M${T} ${f(end)}H${g.pearl}`, `fill="none" stroke="${color(fact.salle)}" stroke-width="${g.small ? 1.5 : 2.5}"`);
    for (let i = 0; i < shown; i += 1) out.push(`<circle cx="${g.pearl}" cy="${f(bottom - (bottom - y) * i / (shown - 1))}" r="${r}" fill="${color(fact.salle)}"/>`);
  }

  // Un nœud sur le tronc pour chaque fait.
  for (const [fact, y] of places) {
    const hollow = fact.ouvert || fact.genre === 'catalogue';
    const tint = fact.genre === 'trophee' ? 'var(--vie-trophee)' : fact.genre === 'gardien' ? 'var(--gardien-corps)' : color(fact.salle);
    const r = (fact.genre === 'trophee' ? (g.small ? 9 : 17) : g.small ? (fact.grand ? 6 : 4.5) : fact.grand ? 14 : 9) * (hand.engraved ? 0.6 : 1);
    out.push(`<circle cx="${T}" cy="${f(y)}" r="${f(r)}" fill="${hollow ? 'var(--bg)' : tint}" stroke="${hollow ? tint : fact.genre === 'trophee' ? 'var(--ink)' : fact.genre === 'gardien' ? 'var(--gardien-objet)' : 'var(--bg)'}" stroke-width="${g.small ? 2 : 3}"/>`);
  }

  // Les racines racontées, chacune reliée au sol.
  for (const node of tree.querySelectorAll('.life-root')) {
    const { left } = boxOf(node);
    out.push(`<rect x="${f(left - (g.small ? 12 : 16))}" y="${f(lineOf(node) - 8)}" width="${g.small ? 4 : 6}" height="${f(boxOf(node).bottom - lineOf(node))}" fill="${color(node.dataset.salle)}"/>`);
  }

  const hatches = hand.engraved ? `<defs>${ROOMS.map((salle, index) => `<pattern id="hatch-${salle}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(${[45, -45, 0, 90, 20, -20][index]})"><rect width="4" height="4" fill="var(--bg)"/><path d="M0 1h4" stroke="${color(salle)}" stroke-width="1.5"/></pattern>`).join('')}</defs>` : '';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.innerHTML = hatches + out.join(''); // des nombres et des noms de salle seulement, aucun texte de fiche
  tree.prepend(svg);
}
