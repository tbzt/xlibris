// La marée, tant qu'elle bouge : la carte dessinée sur une seule image (S202). Animer les centaines de boutons de la carte faisait
// recalculer leur style à chaque image (7 à 9 images par seconde sur un processeur de téléphone). La vraie carte, avec ses boutons et
// ses noms, reste dessous, transparente, et revient dès que les îles se posent (js/ui/tide-view.js).
//
// Couleurs, polices et couvertures sont relevées sur la vraie carte au départ : rien n'est décidé ici.

import { coastPath, neckPath, radiusAt } from '../tide-map.js';
import { SHOALS } from '../sea.js';

const SHARP = 2; // points par pixel, au plus : au-delà, le téléphone remplit pour rien
const SWELL = 2400; // ms : une houle, comme dans css/shelf.css
const shapes = new WeakMap(); // forme → son rivage, gardé tant qu'elle ne change pas

function shapeOf(form) {
  if (!shapes.has(form)) shapes.set(form, new Path2D(coastPath(form.radii)));
  return shapes.get(form);
}

/** Ce qu'il faut savoir de la vraie carte pour la redessiner, relevé d'un coup. */
function lookOf(view) {
  const { sea, parts, map } = view;
  const root = getComputedStyle(sea);
  const colour = (name) => root.getPropertyValue(`--${name}`).trim();
  const far = sea.classList.contains('is-overview');
  const measure = document.createElement('canvas').getContext('2d');
  const isles = new Map(map.islands.map(({ id, nom, cells }) => {
    const part = parts.isles.get(id);
    const shore = getComputedStyle(part.coast);
    const name = getComputedStyle(part.name);
    const font = `${name.fontStyle} ${name.fontWeight} ${name.fontSize} ${name.fontFamily}`;
    measure.font = font;
    return [id, {
      fill: shore.fill, stroke: shore.stroke, line: parseFloat(shore.strokeWidth) || 1, dash: shore.strokeDasharray === 'none' ? [] : shore.strokeDasharray.split(/[ ,]+/).map(parseFloat),
      cells: new Map(cells.map(({ item }) => {
        const node = parts.isles.get(id).cells.get(item.id).cell;
        const style = far ? getComputedStyle(node) : null;
        return [item.id, { node, fill: far ? style.backgroundColor : node.style.getPropertyValue('--c'), alpha: far ? Number(style.opacity) : 1 }];
      })),
      name: { text: nom, font, size: parseFloat(name.fontSize), width: measure.measureText(nom).width, pad: [parseFloat(name.paddingLeft), parseFloat(name.paddingTop)], ink: name.color, ground: name.backgroundColor },
    }];
  }));
  return {
    far, isles,
    bands: Object.entries(SHOALS).map(([name, distance]) => [colour(`sea-${name}`), 2 * distance]),
    sea: colour('sea'), wave: colour('sea-wave'), ink: colour('ink'),
    waves: [...sea.querySelectorAll('.sea-wave')].map((node) => new Path2D(node.getAttribute('d'))),
    rose: [...sea.querySelectorAll('.sea-rose > *')].map((node) => {
      const style = getComputedStyle(node);
      const path = new Path2D();
      const number = (name) => Number(node.getAttribute(name));
      if (node.tagName === 'circle') path.arc(number('cx'), number('cy'), number('r'), 0, 2 * Math.PI);
      if (node.tagName === 'path') path.addPath(new Path2D(node.getAttribute('d')));
      return { path, fill: style.fill, stroke: style.stroke, text: node.tagName === 'text' ? [node.textContent, number('x'), number('y'), `700 ${node.getAttribute('font-size')}px ${style.fontFamily}`] : null };
    }),
    dense: sea.classList.contains('is-dense'),
  };
}

/** Couvre le cadre d'une image et cache la vraie carte. */
export function openCanvas(view) {
  if (view.canvas) return;
  const node = document.createElement('canvas');
  node.className = 'isle-canvas';
  node.setAttribute('aria-hidden', 'true');
  view.canvas = { node, pen: node.getContext('2d', { alpha: false }), look: lookOf(view), zoom: view.zoom, quiet: null };
  view.frame.after(node);
}

/** Rend la vraie carte. */
export function closeCanvas(view) {
  view.canvas?.node.remove();
  view.canvas = null;
}

/** Les noms qui ne se recouvrent pas, les plus grandes îles d'abord ; revu à chaque étape, pas à chaque image. */
function namesShown(boxes) {
  const kept = [];
  const shown = new Set();
  for (const [id, box] of boxes) {
    if (kept.some((other) => box[0] < other[2] && other[0] < box[2] && box[1] < other[3] && other[1] < box[3])) continue;
    kept.push(box);
    shown.add(id);
  }
  return shown;
}

/** Dessine une image ; wakes : sillages [[{ x, y }]], step : le rang de l'étape, islet : rayon sous lequel un nom se pose dessous. */
export function drawFrame(view, frame, { wakes = [], step = 0, islet = 0, time = 0 } = {}) {
  const { canvas, map } = view;
  if (canvas.look.far !== view.sea.classList.contains('is-overview') || Math.abs(canvas.zoom - view.zoom) > 0.001) { // zoom pendant la marée
    canvas.look = lookOf(view);
    canvas.zoom = view.zoom;
    canvas.quiet = null;
  }
  const { node, pen, look } = canvas;
  const { clientWidth: wide, clientHeight: tall, clientLeft: left, clientTop: top, scrollLeft, scrollTop } = view.frame;
  const sharp = Math.min(SHARP, window.devicePixelRatio || 1);
  const size = [Math.round(wide * sharp), Math.round(tall * sharp)];
  if (node.width !== size[0] || node.height !== size[1]) {
    [node.width, node.height] = size;
    node.style.cssText = `left:${left}px;top:${top}px;width:${wide}px;height:${tall}px`;
  }
  const { zoom, offset } = view;
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.globalAlpha = 1;
  pen.fillStyle = look.sea;
  pen.fillRect(0, 0, wide, tall);
  const [ox, oy] = [(offset[0] - scrollLeft) * sharp, (offset[1] - scrollTop) * sharp];
  const scale = zoom * sharp;
  const place = (x = 0, y = 0) => pen.setTransform(scale, 0, 0, scale, ox + x * scale, oy + y * scale);
  const [x0, y0, x1, y1] = [(scrollLeft - offset[0]) / zoom, (scrollTop - offset[1]) / zoom, (scrollLeft - offset[0] + wide) / zoom, (scrollTop - offset[1] + tall) / zoom];
  const up = [...frame.isles].filter(([, { x, y, alpha, form }]) => {
    const reach = form.reach + SHOALS.slope;
    return alpha > 0.02 && x + reach > x0 && x - reach < x1 && y + reach > y0 && y - reach < y1;
  });
  pen.lineJoin = 'round';
  pen.lineCap = 'round';

  // L'eau : un fond, l'écume, le haut-fond, la plage ; toutes les côtes d'une bande avant la suivante, elles se fondent
  const necks = [...frame.ties].map(([key, force]) => {
    const [a, b] = key.split('\u0000');
    const d = neckPath(frame.isles.get(a), frame.isles.get(b), force);
    return d ? new Path2D(d) : null;
  }).filter(Boolean);
  for (const [colour, width] of look.bands) {
    pen.strokeStyle = colour;
    pen.fillStyle = colour;
    pen.lineWidth = width;
    for (const [, isle] of up) {
      place(isle.x, isle.y);
      pen.globalAlpha = isle.alpha;
      pen.stroke(shapeOf(isle.form));
    }
    place();
    pen.globalAlpha = 1;
    for (const neck of necks) {
      pen.stroke(neck);
      pen.fill(neck);
    }
  }

  pen.strokeStyle = look.wave;
  pen.lineWidth = 2 / zoom;
  look.waves.forEach((waves, side) => {
    place(Math.sin((time / SWELL) * 2 * Math.PI) * (side ? -16 : 16));
    pen.stroke(waves);
  });
  place();
  pen.lineWidth = 3 / zoom;
  pen.setLineDash([0, 9 / zoom]);
  for (const wake of wakes) {
    pen.beginPath();
    wake.forEach(({ x, y }, index) => (index ? pen.lineTo(x, y) : pen.moveTo(x, y)));
    pen.stroke();
  }
  pen.setLineDash([]);
  pen.lineWidth = 1 / zoom;
  pen.textAlign = 'center';
  for (const { path, fill, stroke, text } of look.rose) {
    pen.fillStyle = fill;
    pen.strokeStyle = stroke;
    if (text) {
      [, , , pen.font] = text;
      pen.textBaseline = 'alphabetic';
      pen.fillText(text[0], text[1], text[2]);
    } else {
      if (fill !== 'none') pen.fill(path);
      if (stroke !== 'none') pen.stroke(path);
    }
  }

  if (!look.dense) {
    pen.strokeStyle = look.ink;
    pen.globalAlpha = 0.5;
    map.links.forEach(({ a, b, poids }, index) => {
      if (frame.weights && !frame.weights[index]) return;
      const [one, other] = [frame.isles.get(a), frame.isles.get(b)];
      pen.lineWidth = Math.min(6, 1.5 + Math.log2(poids));
      pen.beginPath();
      pen.moveTo(one.x, one.y);
      pen.lineTo(other.x, other.y);
      pen.stroke();
    });
  }

  for (const [id, isle] of up) {
    const own = look.isles.get(id);
    place(isle.x, isle.y);
    pen.globalAlpha = isle.alpha;
    pen.fillStyle = own.fill;
    pen.strokeStyle = own.stroke;
    pen.lineWidth = own.line;
    pen.setLineDash(own.dash);
    pen.fill(shapeOf(isle.form));
    pen.stroke(shapeOf(isle.form));
    pen.setLineDash([]);
    for (const [item, [x, y, grown]] of isle.form.at) {
      const { node: cell, fill, alpha } = own.cells.get(item);
      const image = look.far ? null : cell.querySelector('img');
      const side = map.cell * grown;
      const inset = (map.cell - side) / 2;
      if (image?.complete && image.naturalWidth) { // de près : la couverture, recadrée en carré comme sur la carte
        const crop = Math.min(image.naturalWidth, image.naturalHeight);
        pen.drawImage(image, (image.naturalWidth - crop) / 2, (image.naturalHeight - crop) / 2, crop, crop, x + inset, y + inset, side, side);
        continue;
      }
      pen.globalAlpha = isle.alpha * alpha;
      pen.fillStyle = fill;
      pen.fillRect(x + inset, y + inset, side, side);
      pen.globalAlpha = isle.alpha;
    }
  }

  const boxes = new Map(up.map(([id, isle]) => {
    const { width, size: text, pad } = look.isles.get(id).name;
    const [half, high] = [width / 2 + pad[0], text * 1.2 + 2 * pad[1]];
    const [bx, by, full, deep] = view.whole.isles.get(id).form.box;
    const x = isle.x + bx + full / 2;
    const y = !look.far ? isle.y + isle.form.box[1] - 3
      : isle.form.reach < islet ? isle.y + radiusAt(isle.form.radii, Math.PI / 2) + 3 / zoom
        : isle.y + by + deep / 2 - high / 2;
    return [id, [x - half, y, x + half, y + high]];
  }));
  if (canvas.quiet?.step !== step || canvas.quiet.count !== up.length) canvas.quiet = { step, count: up.length, shown: namesShown(boxes) };
  place();
  pen.textBaseline = 'middle';
  for (const [id, isle] of up) {
    if (!canvas.quiet.shown.has(id)) continue;
    const { name } = look.isles.get(id);
    const [x, y, right, bottom] = boxes.get(id);
    pen.globalAlpha = isle.alpha;
    pen.fillStyle = name.ground;
    pen.fillRect(x, y, right - x, bottom - y);
    pen.fillStyle = name.ink;
    pen.font = name.font;
    pen.fillText(name.text, (x + right) / 2, (y + bottom) / 2);
  }
  pen.globalAlpha = 1;
}
