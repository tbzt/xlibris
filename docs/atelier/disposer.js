// Proposition 3, « Disposer » : l'espace se déplace. Les couvertures sont accrochées à l'échelle ; ouvrir un volume fait venir à lui ceux
// qui le touchent, chacun avec sa raison ; on en prend plusieurs en main, et on les pose quelque part : pile, prêt, florilège.
ATELIER.moteurs.disposer = (stage, { say, style }) => {
  const { VOLUMES, SALLES, STATUTS, cover, esc, node, faits, statuts, clamp, calm } = ATELIER;
  const root = node(`<div class="disposer"><div class="mur" tabindex="-1"><div class="toile"></div></div><section class="cartel" hidden aria-label="Fiche"></section>
    <div class="main-tenue" hidden><p class="main-dit" role="status"></p><div class="lieux"><button type="button" data-lieu="pile">À lire</button><button type="button" data-lieu="pret">Prêter à Maud</button><button type="button" data-lieu="florilege">Florilège <em>Villes</em></button><button type="button" data-lieu="rien">Remettre</button></div></div></div>`);
  stage.append(root);
  const [wall, card, tray] = root.children, canvas = wall.firstElementChild;
  const across = style === 'cabinet'; // l'exposition se traverse de gauche à droite ; la table et la planche se descendent
  const places = new Map();
  let picked = [], opened = null, k = 6, H = 0, W = 0;
  const florilege = [];
  const tiles = new Map(VOLUMES.map((v) => { const el = node(`<button type="button" class="piece" data-id="${v.id}" data-salle="${v.salle}">${cover(v)}<span class="piece-statut" aria-hidden="true"></span><span class="fig" aria-hidden="true">${v.n}</span></button>`); label(el, v); return [v.id, el]; }));
  function label(el, v) { el.setAttribute('aria-label', [v.titre, v.auteur, v.pret ? `chez ${v.pret.a}` : v.statut && STATUTS[v.statut].toLowerCase(), picked.includes(v) && 'en main'].filter(Boolean).join(', ')); el.dataset.statut = v.statut ?? ''; el.dataset.pret = v.pret ? 'oui' : ''; el.querySelector('.piece-statut').textContent = v.pret ? `Chez ${v.pret.a}` : STATUTS[v.statut] ?? ''; }

  /* ——— Accrochage : trois façons de poser les mêmes volumes, toutes à l'échelle ——— */
  const hang = {
    // Une ligne d'horizon ; de grandes pièces seules, des petites par deux, l'écart plus large quand l'auteur change
    cabinet() {
      const parts = [];
      const line = H * (W < 640 ? .42 : .43); k = clamp(H * (W < 640 ? .56 : .74) / 37, 5, 17);
      let x = 0;
      for (const [salle, nom] of Object.entries(SALLES)) {
        const start = x, own = VOLUMES.filter((v) => v.salle === salle);
        x += W < 640 ? 24 : 56; const head = x; x += W < 640 ? 0 : Math.min(W * .1, 130);
        for (let n = 0; n < own.length;) {
          const [a, b] = [own[n], own[n + 1]];
          const near = own[n - 1]?.auteur === a.auteur; x += n ? (near ? 14 : 46) : 0;
          if (b && a.h < 19 && b.h < 19 && a.auteur === b.auteur) { const top = line - (a.h + b.h) * k / 2 - 7; places.set(a.id, { x, y: top }); places.set(b.id, { x, y: top + a.h * k + 14 }); x += Math.max(a.w, b.w) * k; n += 2; } else { places.set(a.id, { x, y: line - a.h * k / 2 }); x += a.w * k; n += 1; }
        }
        x += W < 640 ? 24 : 64;
        parts.push(`<section class="salle" data-salle="${salle}" style="left:${start}px;width:${x - start}px"><h2 style="left:${head - start}px">${nom}</h2></section>`);
      }
      return { w: x, h: H, html: parts.join('') };
    },
    // La table : chaque auteur, série ou gamme en cascade, la tête de chaque couverture visible, comme on étale une suite
    rayonnage() {
      const parts = [], gap = W < 640 ? 18 : 34; k = W < 640 ? 4.6 : clamp(W / 160, 6, 9.5);
      let y = 14;
      for (const [salle, nom] of Object.entries(SALLES)) {
        const groups = Map.groupBy(VOLUMES.filter((v) => v.salle === salle), (v) => v.serie || v.auteur);
        const top = y; let x = gap, rowH = 0; y += 58;
        for (const [name, vs] of groups) {
          const cw = Math.max(...vs.map((v) => v.w)) * k, step = Math.max(26, k * 4.6);
          if (x + cw > W - gap) { x = gap; y += rowH + 46; rowH = 0; }
          vs.forEach((v, n) => places.set(v.id, { x: x + (cw - v.w * k) / 2, y: y + n * step, z: n }));
          const ch = (vs.length - 1) * step + vs.at(-1).h * k;
          parts.push(`<p class="nom-suite" style="left:${x}px;top:${y + ch + 6}px;width:${cw + gap - 8}px">${esc(name)}</p>`);
          rowH = Math.max(rowH, ch); x += cw + gap;
        }
        y += rowH + 52;
        parts.push(`<section class="salle" data-salle="${salle}" style="top:${top}px;height:${y - top}px"><h2 style="left:${gap}px">${nom}</h2></section>`);
      }
      return { w: W, h: y + 90, html: parts.join('') };
    },
    // La planche : des rangs centrés, justifiés à la même largeur, des numéros sous les figures et la légende au pied
    classique() {
      const parts = [], M = W < 640 ? 22 : Math.max(64, W * .09), inner = W - 2 * M; k = W < 640 ? 5.2 : clamp(W / 170, 6, 9);
      let y = 24, plate = 0;
      for (const [salle, nom] of Object.entries(SALLES)) {
        const own = VOLUMES.filter((v) => v.salle === salle), rows = [];
        for (const v of own) { const row = rows.at(-1); if (row && row.w + v.w * k + 22 <= inner) { row.vs.push(v); row.w += v.w * k + 22; } else rows.push({ vs: [v], w: v.w * k }); }
        for (let r = 0; r < rows.length; r += 2) {
          const page = rows.slice(r, r + 2), top = y; plate += 1; y += 62;
          for (const row of page) {
            const tall = Math.max(...row.vs.map((v) => v.h)) * k, free = inner - row.vs.reduce((sum, v) => sum + v.w * k, 0), gap = Math.min(free / Math.max(1, row.vs.length - 1), 60);
            let x = M + (free - gap * (row.vs.length - 1)) / 2;
            for (const v of row.vs) { places.set(v.id, { x, y: y + tall - v.h * k }); x += v.w * k + gap; }
            y += tall + 44;
          }
          const legend = page.flatMap((row) => row.vs).map((v) => `<span><b>${v.n}</b> <cite>${esc(v.titre)}</cite>, ${v.annee}.</span>`).join(' ');
          parts.push(`<section class="salle" data-salle="${salle}" style="top:${top}px;left:${M}px;width:${inner}px"><h2>${r ? '' : nom}</h2><p class="pl">Pl. ${plate}</p></section><p class="legende" style="top:${y}px;left:${M}px;width:${inner}px">${legend}</p>`);
          y += Math.ceil(legend.replace(/<[^>]+>/g, '').length * 7.4 / inner) * 24 + 74;
        }
      }
      return { w: W, h: y + 80, html: parts.join('') };
    },
  };
  function put(id, { x, y, s = 1, o = 1, z = 0 }) {
    const el = tiles.get(id);
    el.style.transform = `translate(${x}px, ${y}px) scale(${s})`; el.style.opacity = o; el.style.zIndex = z; el.style.visibility = o ? '' : 'hidden';
  }
  function draw() {
    H = wall.clientHeight; W = wall.clientWidth; places.clear();
    const { w, h, html } = hang[style]();
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; canvas.innerHTML = html;
    for (const v of VOLUMES) { const el = tiles.get(v.id); el.style.width = `${v.w * k}px`; el.style.height = `${v.h * k}px`; canvas.append(el); }
    settle();
  }
  const settle = () => { for (const v of VOLUMES) put(v.id, places.get(v.id)); };

  /* ——— La fiche : le mur se recompose autour du volume ——— */
  /** Voisins et leur raison, tirée des fiches ; un volume n'est montré qu'une fois, à son lien le plus fort. */
  function around(v) {
    const seen = new Set([v]);
    const group = (raison, test, max) => { const vs = VOLUMES.filter((o) => !seen.has(o) && test(o)).slice(0, max); vs.forEach((o) => seen.add(o)); return vs.length ? { raison, vs } : null; };
    return [v.serie && group(v.serie, (o) => o.serie === v.serie, 5), group(`${v.auteur}`, (o) => o.auteur === v.auteur, 4), v.univers && group(v.univers, (o) => o.univers === v.univers, 4), group(v.editeur, (o) => o.editeur === v.editeur, 4), group(`Parus vers ${v.annee}`, (o) => Math.abs(o.annee - v.annee) < 3, 4)].filter(Boolean).slice(0, W < 640 ? 2 : 4);
  }
  function open(id) {
    const v = VOLUMES.find((o) => o.id === id), [sx, sy] = [wall.scrollLeft, wall.scrollTop], small = W < 640;
    if (opened) tiles.get(opened.id).classList.remove('est-ouvert');
    opened = v; tiles.get(id).classList.add('est-ouvert'); root.dataset.ouvert = ''; root.dataset.salle = wall.dataset.salle = v.salle;
    const groups = around(v), out = new Set(VOLUMES);
    const cab = style === 'cabinet', side = small ? 20 : style === 'classique' ? Math.max(64, W * .09) : W * .06;
    const mainH = Math.min(small ? H * .36 : H * .8, (small ? W * .46 : W * .3) / v.w * v.h), mw = mainH * v.w / v.h;
    const own = cab && !small ? groups.shift() : null; // Cabinet : la famille proche à gauche, l'œuvre au centre
    const mx = small ? side : cab ? W * .2 + 30 : side, my = small ? 18 : (H - mainH) / 2 - 8, foot = small ? H - 34 : my + mainH;
    put(id, { x: sx + mx, y: sy + my, s: mainH / (v.h * k), z: 5 }); out.delete(v);
    const notes = [], room = small ? H - my - mainH - 250 : H * .3;
    /** Accroche des voisins par le pied, de x à limite ; retourne la largeur prise. */
    const row = (vs, x0, limit, high, over = 0) => { let x = x0; const z = Math.min(1.1, high / (Math.max(...vs.map((o) => o.h)) * k)); vs.forEach((o, n) => { const w = o.w * k * z; if (x + w > limit) return; put(o.id, { x: sx + x, y: sy + foot - o.h * k * z, s: z, z: 2 + n }); out.delete(o); x += over ? w * (1 - over) : w + 12; }); return x - x0; };
    if (own) { // du plus proche au plus lointain, en s'éloignant ; les plus loin sortent du mur
      const z = Math.min(1, H * .4 / (Math.max(...own.vs.map((o) => o.h)) * k)); let x = mx - 28;
      own.vs.forEach((o) => { x -= o.w * k * z; if (x > -o.w * k * z * .7) { put(o.id, { x: sx + x, y: sy + foot - o.h * k * z, s: z, z: 2 }); out.delete(o); } x -= 14; });
      notes.push({ x: 24, y: foot + 10, w: mx - 48, text: own.raison });
    }
    let x = small ? side : Math.max(mx + mw + 56, W * .44);
    for (const { raison, vs } of groups) {
      if (x > W - 90) break;
      const w = row(vs, x, W - 16, Math.max(70, room), style === 'rayonnage' ? .4 : 0);
      if (w > 0) notes.push({ x, y: foot + 10, w: Math.max(110, w), text: raison });
      x += Math.max(w + (style === 'rayonnage' ? 60 : 0), 110) + (small ? 14 : 44);
    }
    for (const o of out) { const p = places.get(o.id); const from = places.get(id); const d = Math.hypot(p.x - from.x, p.y - from.y) || 1; put(o.id, { x: p.x + (p.x - from.x) / d * 160, y: p.y + (p.y - from.y) / d * 160, s: .94, o: 0 }); }
    card.dataset.salle = v.salle; card.hidden = false;
    card.style.cssText = small ? `left:${mx + mw + 14}px;top:${my}px;right:16px` : `left:${Math.max(mx + mw + 56, W * .44)}px;top:${my}px;right:${W * .05}px`;
    card.innerHTML = `<h2 style="--long:${Math.max(...v.titre.split(' ').map((w) => w.length))}">${esc(v.titre)}</h2><p class="qui">${esc(v.auteur)}</p><p class="edition">${esc(v.editeur)}, ${v.annee}. ${faits(v)}</p>${statuts(v)}<p class="actes"><button type="button" data-act="main">Prendre en main</button><button type="button" data-act="fermer">Revenir au mur</button></p>`;
    root.querySelectorAll('.raison').forEach((n) => n.remove());
    for (const { x, y, w, text } of notes) wall.after(node(`<p class="raison" style="left:${x}px;top:${y}px;width:${w}px">${esc(text)}</p>`));
    card.querySelector('[data-act="fermer"]').focus({ preventScroll: true });
  }
  function close() { const { id } = opened; opened = null; tiles.get(id).classList.remove('est-ouvert'); delete root.dataset.ouvert; delete root.dataset.salle; delete wall.dataset.salle; card.hidden = true; root.querySelectorAll('.raison').forEach((n) => n.remove()); settle(); tiles.get(id).focus({ preventScroll: true }); }
  function status(key) { const v = opened, was = v.statut; const set = (value) => { v.statut = value; label(tiles.get(v.id), v); card.querySelectorAll('[data-statut]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.statut === value))); }; set(was === key ? null : key); say(`${v.titre} : ${v.statut ? STATUTS[v.statut].toLowerCase() : 'aucun statut'}.`, () => set(was)); }

  /* ——— En main : les volumes pris se tiennent en éventail au pied de l'écran ; les lieux sont des boutons, sur lesquels on peut aussi lâcher ——— */
  const inHand = (id) => picked.some((v) => v.id === id);
  function fan(at = null) {
    const n = picked.length, s = clamp(120 / (Math.max(...picked.map((v) => v.h), 1) * k), .3, 1);
    const spread = Math.min(46, (W * .4) / Math.max(1, n));
    picked.forEach((v, i) => {
      const x = at ? at.x - v.w * k * s * .5 + i * 7 : (W < 640 ? 16 : 40) + i * spread, y = at ? at.y - v.h * k * s * .35 + i * 5 : H - v.h * k * s * (W < 640 ? 1 : .8) - (W < 640 ? 112 : 0);
      put(v.id, { x: wall.scrollLeft + x, y: wall.scrollTop + y, s, z: 20 + i });
    });
  }
  function hand() {
    tray.hidden = !picked.length; root.toggleAttribute('data-main', Boolean(picked.length));
    for (const v of VOLUMES) { tiles.get(v.id).classList.toggle('en-main', inHand(v.id)); label(tiles.get(v.id), v); }
    if (picked.length) { tray.querySelector('.main-dit').textContent = picked.length === 1 ? `${picked[0].titre}, en main` : `${picked.length} volumes en main`; fan(); }
  }
  function pick(id) {
    if (opened) close();
    const v = VOLUMES.find((o) => o.id === id);
    if (inHand(id)) { picked = picked.filter((o) => o !== v); put(id, places.get(id)); } else picked.push(v);
    hand();
  }
  function drop(where) {
    const vs = picked; picked = [];
    const before = vs.map((v) => [v, v.statut, v.pret]), names = vs.length === 1 ? vs[0].titre : `${vs.length} volumes`;
    if (where === 'pile') vs.forEach((v) => { v.statut = 'pile'; });
    if (where === 'pret') vs.forEach((v) => { v.pret = { a: 'Maud', depuis: 'ce jour' }; });
    if (where === 'florilege') florilege.push(...vs);
    settle(); hand();
    if (where === 'rien') return;
    say({ pile: `${names} : à lire.`, pret: `${names} : chez Maud.`, florilege: `${names} : dans le florilège « Villes » (${florilege.length}).` }[where], () => { before.forEach(([v, statut, pret]) => { v.statut = statut; v.pret = pret; }); if (where === 'florilege') florilege.splice(-vs.length); hand(); });
    vs.forEach((v) => { const el = tiles.get(v.id); el.classList.add('vient-poser'); setTimeout(() => el.classList.remove('vient-poser'), 900); });
  }

  /* Gestes : à la souris, tirer une couverture la prend ; au doigt, appuyer longuement. Toucher ouvre ; en sélection, toucher ajoute. */
  let g = null, swallow = false;
  const at = (e) => { const r = root.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const over = (e) => document.elementsFromPoint(e.clientX, e.clientY).map((n) => n.closest?.('[data-lieu]')).find(Boolean);
  const carry = () => { if (!inHand(g.id)) picked.push(VOLUMES.find((v) => v.id === g.id)); g.on = true; root.dataset.porte = ''; hand(); };
  canvas.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.piece');
    if (!b || e.button || opened) return;
    g = { id: b.dataset.id, x: e.clientX, y: e.clientY, on: false, timer: e.pointerType === 'mouse' ? 0 : setTimeout(() => { if (g) { carry(); fan(at(e)); navigator.vibrate?.(15); } }, 380) };
  });
  const move = (e) => {
    if (!g) return;
    if (!g.on) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return; if (e.pointerType !== 'mouse') { clearTimeout(g.timer); g = null; return; } carry(); }
    fan(at(e)); const to = over(e);
    tray.querySelectorAll('[data-lieu]').forEach((b) => b.classList.toggle('est-vise', b === to));
  };
  const up = (e) => {
    if (!g) return;
    clearTimeout(g.timer);
    const { on } = g; g = null;
    if (!on) return;
    swallow = true; setTimeout(() => { swallow = false; }, 30); delete root.dataset.porte;
    const to = e.type === 'pointerup' && over(e);
    tray.querySelectorAll('.est-vise').forEach((b) => b.classList.remove('est-vise'));
    if (to) drop(to.dataset.lieu); else hand(); // lâché ailleurs : il reste en main
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  canvas.addEventListener('touchmove', (e) => { if (g?.on) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => { if (e.target.closest('.piece')) e.preventDefault(); });
  canvas.addEventListener('dragstart', (e) => e.preventDefault());
  canvas.addEventListener('click', (e) => {
    const b = e.target.closest('.piece');
    if (!b && opened && !swallow) { close(); return; } // toucher le mur nu : on y revient
    if (!b || swallow) return;
    if (opened) { if (b.dataset.id !== opened.id) open(b.dataset.id); return; }
    if (picked.length) pick(b.dataset.id); else open(b.dataset.id);
  });
  canvas.addEventListener('focusin', (e) => { if (e.target.matches('.piece:focus-visible') && !opened) e.target.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm() ? 'auto' : 'smooth' }); });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (opened) close(); else if (picked.length) drop('rien'); return; }
    const b = e.target.closest('.piece');
    if (!b || opened) return;
    if (e.key === ' ') { e.preventDefault(); pick(b.dataset.id); return; }
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (by) { e.preventDefault(); const n = VOLUMES.findIndex((v) => v.id === b.dataset.id) + by; tiles.get(VOLUMES[n]?.id)?.focus({ preventScroll: true }); }
  });
  canvas.addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); });
  card.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.statut) status(b.dataset.statut); else if (b.dataset.act === 'main') pick(opened.id); else close(); });
  tray.addEventListener('click', (e) => { const b = e.target.closest('[data-lieu]'); if (b && !swallow) drop(b.dataset.lieu); });
  if (across) wall.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !opened) { e.preventDefault(); wall.scrollLeft += e.deltaY; } }, { passive: false });
  const watch = new ResizeObserver(() => { if (Math.abs(wall.clientWidth - W) + Math.abs(wall.clientHeight - H) < 2) return; const was = opened; draw(); if (was) open(was.id); if (picked.length) fan(); });
  watch.observe(wall); draw();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('pret-a-bouger')));
  return { open, close: () => opened && close(), geste: () => { pick('la-fievre-d-urbicande'); pick('les-villes-invisibles'); }, end: () => { watch.disconnect(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); } };
};
