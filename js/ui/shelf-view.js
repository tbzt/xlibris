// Vue étagère (S48, « le meuble ») : des dos posés sur une planche à chant, des porte-étiquettes sur le chant.
//
// Une étiquette nomme ce qui commence au-dessus d'elle : la catégorie (tablettes continues, elle la replie), puis la série,
// la gamme ou l'artiste. Elle ne prend pas de place dans la rangée ; pour qu'elle ne recouvre pas la suivante ni ne sorte
// de l'écran, elle est réunie à ses premiers dos dans une travée (.bay) qui ne se coupe pas et fait au moins sa largeur.

import { shelfRuns } from '../arrangement.js';
import { spineLook } from '../house.js';
import { currentLoan } from '../item-edit.js';
import { progressOf } from '../progress.js';
import { isMagazine, issueTitle } from '../issues.js';
import { describeItem, spineHeight, spineName, spineSize, spineTitle } from '../spine.js';
import { normalize } from '../search.js';
import { seriesId, withReserved } from '../series.js';
import { el } from './dom.js';
import { trueRatio } from '../cover-ratio.js';
import { facesOf, spineCloth, toCloth } from '../style.js';
import { coverImage } from './cover.js';
import { bandTotal, byRayon, foldSection, foldTag, foldTools, hasRayons, rayonTotal, repeatsRayon, syncFolds } from './fold-view.js';
import { tableTop } from './showpiece.js';
import { plural } from './view-helpers.js';

const SPINE_GAP = 3; // px, comme column-gap de .shelf ul
const RUN_GAP = 10; // px, comme .run-end
const SHELF_PADDING = 12;
const TAG_CHAR = 9; // px : largeur moyenne d'un caractère d'étiquette, pour choisir combien de dos la travée réunit
const TAG_PADDING = 24;
const BAY_MAX = 240; // px : une travée tient sur un téléphone
const CASE_SCALE = 1.25; // S137 : le meuble du Rayonnage, sur grand écran, montre des dos plus grands
const wideScreen = window.matchMedia('(min-width: 64rem)');
/** Taille d'un dos dans cette vue. ctx.scale : posé par renderShelves, 1 ailleurs. */
const sized = (item, ctx) => { const { width, height: usual } = spineSize(item); const height = ctx.style === 'rayonnage' ? spineHeight(item) : usual; return { width: Math.round(width * (ctx.scale ?? 1)), height: Math.round(height * (ctx.scale ?? 1)) }; };

const TITLE_MIN = 11; // px
const TITLE_MAX = 21;
const CHAR = .54; // largeur moyenne d'un caractère, en corps
// S170 : un numéro de magazine (« 4000 », « 4001-4002 ») ne tient pas en travers d'un dos étroit ; il s'écrit alors dans le sens du titre.
const isLong = (tome) => String(tome ?? '').length > 3;
const volumeRoom = (tome) => (!tome ? 0 : isLong(tome) ? 10 + String(tome).length * 8 : 22);
/** Titre au dos : un numéro sans accroche ne dit que son magazine, le numéro est au pied. */
const onSpine = (item) => (isMagazine(item) && item.meta.titre === issueTitle(item.meta.serie, item.meta.tome) ? item.meta.serie : spineTitle(item));
const LOOK_ROOM = { filets: .2, bande: .1, pied: .1, piece: .32, cadre: .12 }; // part de la hauteur prise par le dessin

/** Rayonnage (S154) : le dessin de la maison, le titre au corps qui tient dans le dos (deux lignes s'il est épais), le ruban à la page lue. */
function dress(node, item, { width, height, named }) {
  const { look, sans } = spineLook(item);
  Object.assign(node.dataset, { look, ...(sans ? { sans: '' } : {}) });
  const room = (height - 22) * (1 - (LOOK_ROOM[look] ?? 0)) - volumeRoom(item.meta.tome);
  const cap = Math.min(TITLE_MAX, look === 'cadre' ? width - 14 : width * .66); // dans le cadre, pas dessus
  let length = onSpine(item).length;
  const name = named ? spineName(item).length : 0;
  if (name && (room * (width >= 34 ? 1.6 : 1)) / ((length + name + 3) * CHAR) >= TITLE_MIN) length += name + 3;
  else if (name) node.querySelector('.spine-title').replaceChildren(onSpine(item)); // le nom ferait couper le titre
  let size = Math.min(cap, room / (length * CHAR));
  if (size < Math.min(cap, 15) && width >= 34) {
    const two = Math.min(cap, width * .36, (room * 2 * .82) / (length * CHAR)); // .82 : une ligne ne se remplit jamais tout à fait
    if (two > size) { size = two; node.dataset.lignes = '2'; }
  }
  node.style.setProperty('--dos', `${width}px`);
  node.style.setProperty('--title', `${Math.max(TITLE_MIN, size).toFixed(1)}px`);
  const part = item.lecture?.statut === 'en_cours' ? progressOf(item)?.part : null;
  if (part != null) node.style.setProperty('--lu', part.toFixed(2));
}

/** Un dos (S89 : exporté pour la scène « Ranger » du Scanner, dessiné à l'identique). */
export function spine(item, ctx, { withArtist = true } = {}) {
  const loan = ctx.style === 'rayonnage' ? currentLoan(item) : null; // S154 : prêté, une fiche garde sa place, le « fantôme » des bibliothèques
  const isFace = !loan && Boolean(ctx.faces?.has(item.id)); // S68 : tourné de face, comme chez un libraire
  const { width: thickness, height } = sized(item, ctx);
  const width = isFace ? Math.round(height * trueRatio(item)) : thickness;
  const common = { className: loan ? 'spine spine-ghost' : isFace ? 'spine spine-face' : 'spine', 'aria-label': describeItem(item), 'data-status': item.lecture?.statut ?? '', 'data-possession': item.possession ?? '' };
  const button = el(...(ctx.hrefOf // Bilan : le dos mène à la fiche, ou à rien si le volume n'est pas dans la bibliothèque affichée
    ? (ctx.hrefOf(item) ? ['a', { ...common, href: ctx.hrefOf(item), onclick: () => ctx.onPick(item.id) }] : ['span', { ...common, role: 'img' }])
    : ['button', {
      ...common, type: 'button', 'aria-expanded': String(item.id === ctx.selectedId), 'aria-controls': 'record', 'data-id': item.id, onclick: () => ctx.onPick(item.id),
    }]),
  ...(isFace ? [coverImage(item, { loading: 'lazy' })] : loan ? [el('span', { className: 'spine-title' }, el('strong', {}, `Chez ${loan.a}`), ` ${onSpine(item)}`)] : [
    // Disque, livre (S138) : l'artiste ou l'auteur est sur l'étiquette de sa suite ; seul, il précède le titre, en plus petit (S33, R6).
    el('span', { className: 'spine-title' },
      ...(withArtist && spineName(item) ? [el('span', { className: 'spine-artist' }, spineName(item)), '\u00a0— '] : []), onSpine(item)),
    el('span', { className: `spine-volume${isLong(item.meta.tome) ? ' is-long' : ''}` }, item.meta.tome),
  ]));
  if (ctx.style === 'rayonnage') {
    const { cloth, clair } = spineCloth(item, ctx.colorOf(item));
    button.style.setProperty('--leather', cloth);
    if (clair) button.style.setProperty('--spine-ink', 'var(--cloth-ink)');
    if (!isFace) dress(button, item, { width: thickness, height, named: withArtist });
  } else button.style.setProperty('--leather', ctx.style === 'cabinet' ? toCloth(ctx.colorOf(item)) : ctx.colorOf(item));
  Object.assign(button.style, { width: `${width}px`, height: `${height}px` });
  button.dataset.morph = `dos:${item.id}`;
  return { node: button, width };
}

/** Place réservée d'un tome manquant : au même format que ses voisins ; la toucher l'ajoute à la wishlist. */
function reserved({ manquant, modele }, ctx) {
  const { width, height } = sized({ ...modele, meta: { ...modele.meta, pages: null }, dos: { hauteur: modele.dos?.hauteur } }, ctx);
  const label = `${modele.meta.serie.trim()}, tome ${manquant}, manquant`;
  const content = [el('span', { className: 'spine-title' }, modele.meta.serie.trim()), el('span', { className: 'spine-volume' }, String(manquant))];
  const node = ctx.onMissing
    ? el('button', { type: 'button', className: 'spine spine-missing', 'aria-label': `${label} : ajouter en wishlist`, title: 'Manquant : ajouter en wishlist', onclick: () => ctx.onMissing(modele, manquant) }, ...content)
    : el('span', { className: 'spine spine-missing', role: 'img', 'aria-label': label }, ...content);
  Object.assign(node.style, { width: `${width}px`, height: `${height}px` });
  return { node, width };
}

/** Le nom de la suite est-il déjà écrit sur chacun de ses dos (« Cartographe » 1, 2, 3) ? L'étiquette le répéterait. */
const saysName = ({ name, items }) => items.every((item) => normalize(spineTitle(item)).startsWith(normalize(name)));

/** Étiquette d'une série, d'une gamme ou d'un artiste. */
const runTag = (name) => el('span', { className: 'shelf-tag run-tag', title: name }, name);

/**
 * Éléments de liste d'un groupe et largeur qu'ils réclament. lead : étiquette de catégorie ({ node, text }), posée sous le
 * premier dos ; inKey marque ce qui se replie avec la catégorie (tablettes continues, S38).
 */
function layOut(items, ctx, { lead = null, inKey = null, runs: given = null } = {}) {
  const fold = (node) => {
    if (inKey) node.dataset.in = inKey;
    return node;
  };
  const runs = (given ?? shelfRuns(items)).map((run, runIndex) => {
    const parts = []; // la suite d'un auteur peut réunir plusieurs séries (S138) : chacune a ses places réservées
    for (const item of run.items) {
      if (parts.length && parts.at(-1).id === seriesId(item)) parts.at(-1).items.push(item);
      else parts.push({ id: seriesId(item), items: [item] });
    }
    const spines = parts.flatMap(({ id, items: members }) => {
      const places = id ? ctx.reserved?.get(id) : null;
      if (places) ctx.reserved.delete(id); // une série répartie en plusieurs groupes : une seule fois
      return withReserved(members, places);
    }).map((entry) => (entry.manquant ? reserved(entry, ctx) : spine(entry, ctx, { withArtist: !run.name })));
    const tags = [runIndex === 0 && lead, run.name && !saysName(run) && { node: fold(runTag(run.name)), text: run.name }].filter(Boolean);
    return spines.map((entry, index) => ({ ...entry, tags: index ? [] : tags }));
  });
  // Un écart isole une suite de ce qui l'entoure ; deux volumes seuls se touchent.
  runs.forEach((run, index) => { run.at(-1).last = run.length > 1 || (runs[index + 1]?.length ?? 0) > 1; });
  const entries = runs.flat();

  let fill = SHELF_PADDING;
  const nodes = [];
  for (let index = 0; index < entries.length;) {
    const { tags } = entries[index];
    if (!tags.length) {
      const { node, width, last } = entries[index];
      const next = entries[index + 1];
      nodes.push(fold(el('li', { className: next && (last || next.tags.length) ? 'run-end' : '' }, node)));
      fill += width + SPINE_GAP;
      index += 1;
      continue;
    }
    const wanted = Math.min(BAY_MAX, tags.reduce((sum, { text }) => sum + text.length * TAG_CHAR + TAG_PADDING, 0));
    const bay = [];
    let width = 0;
    do {
      const entry = entries[index];
      const ends = entry.last && width + entry.width < wanted && entries[index + 1] && !entries[index + 1].tags.length;
      bay.push(fold(el('div', { role: 'listitem', className: ends ? 'run-end' : '' }, entry.node)));
      width += entry.width + SPINE_GAP;
      index += 1;
    } while (index < entries.length && width < wanted && !entries[index].tags.length);
    const node = el('li', { className: 'bay', role: 'presentation' },
      el('div', { className: 'bay-tags', role: 'listitem' }, ...tags.map((tag) => tag.node)), el('div', { className: 'bay-spines', role: 'presentation' }, ...bay));
    if (index < entries.length && (entries[index].tags.length || entries[index - 1].last)) node.classList.add('run-end');
    nodes.push(tags.includes(lead) ? node : fold(node)); // l'étiquette de catégorie reste quand ses volumes se replient
    fill += Math.max(width, wanted) + RUN_GAP;
  }
  return { nodes, fill };
}

/** La rangée est haute comme le plus haut de ses dos (S48) : plus de vide au-dessus des romans. */
function board(nodes, items, ctx) {
  const list = el('ul', {}, ...nodes);
  list.style.setProperty('--tall', `${Math.max(...items.map((item) => sized(item, ctx).height))}px`);
  return list;
}

/** Au-dessus de la fiche du Rayonnage (S137) : le rayon d'où vient le volume, et sa place laissée vide. */
export function shelfStrip(items, currentId, label, ctx) {
  const strip = { scale: 1.2, ...ctx, faces: null, selectedId: null };
  const tallest = Math.max(...items.map((item) => sized(item, { ...strip, scale: 1 }).height));
  strip.scale = Math.min(strip.scale, (strip.scale < 1 ? 118 : 200) / tallest); // la bande a une hauteur fixe : le plus grand y tient debout
  const list = el('ul', {}, ...items.map((item) => {
    if (item.id !== currentId) return el('li', {}, spine(item, strip).node);
    const { width, height } = sized(item, strip);
    const place = el('li', { className: 'strip-place' }, el('span', {}, currentLoan(item) ? `chez ${currentLoan(item).a}` : 'sa place'));
    Object.assign(place.firstChild.style, { width: `${Math.max(strip.scale < 1 ? 64 : 88, width)}px`, height: `${height}px` });
    return place;
  }));
  return el('section', { className: 'record-shelf', 'aria-label': 'Sur l\'étagère' }, list, el('p', { className: 'strip-tag' }, label));
}

/** Tablettes continues (S34, S38) : les catégories se suivent sur une même étagère, chacune ouverte par son étiquette. */
function continuousShelf(groups, ctx, { withRayon }) {
  const items = groups.flatMap((group) => group.items);
  return el('section', { className: 'shelf shelf-continuous', 'aria-label': 'Étagère' },
    withRayon ? el('div', { className: 'shelf-head' }, el('span', {}, plural(items.length, 'volume'))) : '',
    board(groups.flatMap((group) => {
      const key = ctx.folding?.keyOf(group) ?? null;
      const rayon = withRayon ? group.rayon : null;
      const node = foldTag({ key, name: group.name, rayon, count: group.items.length }, ctx);
      return layOut(group.items, ctx, { inKey: key, lead: { node, text: `${rayon ?? ''} ${group.name} ${group.items.length}` } }).nodes;
    }), items, ctx));
}

/**
 * Étagère du Bilan (S49) : des groupes dans leur ordre ([{ name, items }]), une étiquette chacun, sans repli ni séries.
 * ctx : { colorOf, hrefOf(item), onPick(id) }.
 */
export function periodShelf(groups, ctx, label) {
  const nodes = groups.flatMap(({ name, items }) => layOut(items, ctx, {
    runs: [{ name: null, items }],
    lead: { node: el('span', { className: 'shelf-tag' }, name, el('span', { className: 'fold-count' }, String(items.length))), text: `${name} ${items.length}` },
  }).nodes);
  return el('section', { className: 'shelf', 'aria-label': label }, board(nodes, groups.flatMap(({ items }) => items), ctx));
}

/** Étagère d'une catégorie ; level : 3 sous un rayon, 2 sinon (avec le rayon en surtitre). */
function shelfSection(group, ctx, level, bare = false) {
  const { name, rayon, items } = group;
  const label = level === 2 && rayon ? [el('span', { className: 'kicker' }, rayon), name] : [name];
  const { nodes, fill } = layOut(items, ctx);
  return foldSection({
    key: ctx.folding?.keyOf(group), className: 'shelf', level, label, count: level === 2 ? bandTotal(items.length, ctx) : plural(items.length, 'volume'),
    content: [board(nodes, items, ctx)], fill: `${fill}px`, bare,
  }, ctx);
}

/**
 * Tablettes continues (par défaut depuis S48) ou séparées, une par catégorie ; sur grand écran, celles qui sont peu remplies
 * se partagent alors une rangée (S21) : --fill donne la largeur que réclament leurs dos.
 * Rangement par rayon (S38) : les catégories d'un rayon sous un en-tête qui les replie toutes.
 */
export function renderShelves(container, groups, options) {
  const ctx = { ...options, scale: options.style === 'rayonnage' && wideScreen.matches ? CASE_SCALE : 1, faces: options.style === 'rayonnage' ? facesOf(groups.flatMap(({ items }) => items)) : null };
  const body = (members, { withRayon, level }) => (ctx.continuous && members.length > 1
    ? el('div', { className: 'groups-continuous' }, continuousShelf(members, ctx, { withRayon }))
    : el('div', { className: 'groups' }, ...members.map((group) => shelfSection(group, ctx, level, level === 3 && repeatsRayon(members)))));
  const parts = hasRayons(groups)
    ? byRayon(groups).map(({ rayon, groups: members }) => foldSection({
      key: ctx.folding?.rayonKeyOf(rayon), className: 'rayon', level: 2, label: [rayon], count: rayonTotal(members, ctx), salle: members[0].salle,
      content: [body(members, { withRayon: false, level: 3 })],
    }, ctx))
    : [body(groups, { withRayon: true, level: 2 })];
  const view = el('div', { className: 'folding-view' }, foldTools(groups, ctx), ...parts);
  if (ctx.folding) syncFolds(view, ctx.folding.folded);
  const table = ctx.style === 'rayonnage' && ctx.folding ? tableTop(groups.flatMap(({ items }) => items), ctx) : '';
  container.replaceChildren(...[table, view].filter(Boolean));
}
