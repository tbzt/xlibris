// Proposition 1, « Prendre » : l'objet se déplace. Un volume a trois faces et des centimètres ; il quitte le rayon par le dos, se tourne,
// et c'est lui, le même, qui est sur la fiche. Tout tient à une valeur (0 rangé, 1 en main) : le doigt la tient, le clic et le clavier l'envoient.
ATELIER.moteurs.prendre = (stage, { say }) => {
  const { VOLUMES, SALLES, STATUTS, cover, dos, esc, famille, ressort, lerp, clamp, node, faits, statuts, calm } = ATELIER;
  const root = node(`<div class="prendre"><div class="rayons" tabindex="-1"></div><section class="fiche-p" hidden aria-label="Fiche"></section><div class="scene-3d" aria-hidden="true"></div></div>`);
  stage.append(root);
  const [rayons, fiche, scene] = root.children;
  const byId = new Map(VOLUMES.map((v) => [v.id, v]));
  let k = 8, K = 14, tabs = [], held = null, shift = 0, offset = 0;
  const order = () => VOLUMES.filter((v) => !v.pret);
  const btn = (id) => rayons.querySelector(`[data-id="${id}"]`);
  const phone = () => stage.clientWidth < 640;

  /* Le rayon : des tablettes remplies à la largeur, à l'échelle ; un volume prêté laisse un fantôme à sa place */
  function draw() {
    k = phone() ? 6.6 : clamp(stage.clientWidth / 138, 7.5, 12);
    const room = stage.clientWidth - (phone() ? 32 : 80);
    tabs = [];
    const gap = document.documentElement.dataset.style === 'classique' ? 5 : 2;
    for (const salle of Object.keys(SALLES)) {
      let tab = null;
      for (const v of VOLUMES.filter((one) => one.salle === salle)) {
        const size = dos(v, k);
        if (!tab || tab.fill + (v.pret ? 26 : size.w) + gap > room) { tab = { salle, items: [], fill: 0, tall: 0, first: !tab }; tabs.push(tab); }
        tab.items.push({ v, size }); tab.fill += (v.pret ? 26 : size.w) + gap; tab.tall = Math.max(tab.tall, size.h);
      }
    }
    rayons.replaceChildren(...tabs.map((tab, n) => {
      const names = [famille(tab.items[0].v), famille(tab.items.at(-1).v)];
      const total = VOLUMES.filter((v) => v.salle === tab.salle).length;
      const range = names[0] === names[1] ? names[0] : names.join(' à ');
      const el = node(`<section class="tablette" data-salle="${tab.salle}" data-tab="${n}"${tab.first ? ' data-first' : ''}>
        <header>${tab.first ? `<h2>${SALLES[tab.salle]}</h2>` : ''}<p class="etiquette" data-repos="${esc(tab.first ? `${total} volumes, ${range}` : range)}"></p></header>
        <ul style="--tall:${tab.tall}px">${tab.items.map(({ v, size }) => (v.pret
    ? `<li><button type="button" class="dos fantome" data-id="${v.id}" style="width:26px;height:${Math.round(size.h * .92)}px" aria-label="${esc(v.titre)}, prêté à ${v.pret.a} depuis le ${v.pret.depuis} : marquer comme rendu"><span>${v.pret.a}, ${v.pret.depuis}</span></button></li>`
    : `<li><button type="button" class="dos" data-id="${v.id}" data-statut="${v.statut ?? ''}" style="width:${size.w}px;height:${size.h}px;--signet:${v.signet ?? .5}" aria-label="${esc(v.titre)}, ${esc(v.auteur)}${v.statut ? `, ${STATUTS[v.statut].toLowerCase()}` : ''}">${size.html}<span class="cote">${v.n}</span></button></li>`)).join('')}</ul></section>`);
      rest(el);
      return el;
    }));
  }
  const rest = (tab) => { const tag = tab.querySelector('.etiquette'); tag.textContent = tag.dataset.repos; tag.classList.remove('parle'); };
  function speak(tab, v) {
    const tag = tab.querySelector('.etiquette');
    tag.innerHTML = `<strong>${esc(v.titre)}</strong> ${esc(v.auteur)}, ${v.annee}${v.pret ? `. Chez ${v.pret.a}` : v.statut ? `. ${STATUTS[v.statut]}` : ''}`;
    tag.classList.add('parle');
  }

  /* Longer le rayon : les dos s'avancent sous le doigt, l'étiquette de la tablette dit lequel */
  let swept = null;
  function sweep(ul, x) {
    const width = phone() ? 26 : 34;
    let best = null, near = Infinity;
    for (const b of ul.querySelectorAll('.dos')) {
      const c = b.offsetLeft + b.offsetWidth / 2, d = Math.abs(c - x);
      const inside = Math.max(0, d - b.offsetWidth / 2);
      b.style.translate = `0 ${(-18 * Math.exp(-((inside / width) ** 2))).toFixed(1)}px`;
      if (inside < near || (inside === near && d < near)) { near = inside; best = b; }
    }
    if (swept && swept !== ul) leave(swept);
    swept = ul;
    ul.querySelector('.est-vise')?.classList.remove('est-vise');
    if (best) { best.classList.add('est-vise'); speak(ul.parentElement, byId.get(best.dataset.id)); }
    return best;
  }
  function leave(ul) { ul.querySelectorAll('.dos').forEach((b) => { b.style.translate = ''; b.classList.remove('est-vise'); }); rest(ul.parentElement); if (swept === ul) swept = null; }

  /* Le volume : une boîte à quatre faces, dessinée à l'échelle de la fiche puis réduite à celle du rayon */
  function box(v) {
    const size = dos(v, k), [W, H, T] = [v.w * K, v.h * K, size.w / k * K];
    const el = node(`<div class="boite" style="width:${W}px;height:${H}px;--w:${W}px;--h:${H}px;--t:${T}px;--c:${v.c};--i:${v.i}">
      <div class="face f-plat">${cover(v)}<span class="bandeau">À lire</span><span class="ruban" style="--signet:${v.signet ?? .5}"></span></div>
      <div class="face f-dos">${dos(v, K).html}</div><div class="face f-tranche"></div>
      <div class="face f-verso"><div class="garde"><p class="garde-ex">Ex-libris<br><strong>C. Aubin</strong></p><p>Au catalogue depuis le ${v.ajout}</p><p class="tampon">Lu</p></div></div></div>`);
    el.dataset.statut = v.statut ?? '';
    scene.append(el);
    return { el, v, H };
  }
  function hold(id) {
    const b = btn(id), v = byId.get(id);
    b.style.translate = '';
    const [a, r] = [b.getBoundingClientRect(), root.getBoundingClientRect()];
    const it = { ...box(v), from: { x: a.left - r.left + a.width / 2, y: a.top - r.top + a.height / 2 - shift }, turn: 0 };
    b.classList.add('est-sorti');
    it.p = ressort(0, () => pose(it));
    it.r = ressort(0, (x) => { it.turn = x; pose(it); }, { force: 150, frein: 21 });
    pose(it);
    return it;
  }
  function pose(it) {
    const p = it.p?.x ?? 0, spot = fiche.querySelector('.objet');
    const r = root.getBoundingClientRect(), t = spot?.getBoundingClientRect();
    const to = t ? { x: t.left - r.left + t.width / 2, y: t.top - r.top + t.height / 2 } : it.from;
    const out = clamp(p / .3), go = clamp((p - .12) / .88); // d'abord il sort, ensuite il se tourne et vient
    const x = lerp(it.from.x, to.x, go), y = lerp(it.from.y + shift - 26 * out * (1 - go), to.y, go);
    const s = lerp(k / K, 1, go), turn = lerp(90, 0, go) + it.turn * 180 * go;
    it.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s}) rotateY(${turn}deg)`;
    it.el.style.zIndex = it === held ? 2 : 1;
  }
  /* Le reste de l'écran suit la même valeur : la tablette monte en tête, la fiche vient dessous */
  const panel = ressort(0, (x) => {
    shift = -offset * x; rayons.style.transform = `translateY(${shift}px)`;
    fiche.style.setProperty('--p', x); if (held) pose(held); for (const it of going) pose(it);
  });
  const going = new Set();

  function write(v) {
    const tab = btn(v.id).closest('.tablette');
    const top = Math.min(tab.offsetHeight, root.clientHeight * (phone() ? .32 : .36)); // on ne garde du rayon que ce qu'il faut pour voir la place
    offset = tab.offsetTop - rayons.scrollTop + tab.offsetHeight - top;
    const room = stage.clientHeight - root.offsetTop - top;
    K = phone() ? Math.min(clamp(room * .4 / v.h, 5, 12), stage.clientWidth * .5 / v.w) : clamp(Math.min((room - 70) / v.h, stage.clientWidth * .34 / v.w), 6, 24);
    fiche.dataset.salle = v.salle;
    fiche.style.setProperty('--haut', `${top}px`);
    fiche.innerHTML = `<div class="objet" style="width:${v.w * K}px;height:${v.h * K}px"></div>
      <span class="mesure m-h" style="height:${v.h * K}px">${String(v.h).replace('.', ',')} cm</span>
      <div class="notice-p"><p class="qui">${esc(v.auteur)}</p><h2 style="--long:${Math.max(...v.titre.split(' ').map((w) => w.length))}">${esc(v.titre)}</h2>
      <p class="edition">${esc(v.editeur)}, ${v.annee}</p><p class="faits">${faits(v)}${v.univers ? `. ${esc(v.univers)}` : ''}</p>${statuts(v)}
      <p class="actes"><button type="button" data-act="tourner" aria-pressed="false">Voir le dos</button><button type="button" data-act="preter">Prêter à Maud</button></p>
      <p class="verso-dit" hidden>Au dos : ex-libris de C. Aubin, au catalogue depuis le ${v.ajout}.</p></div>
      <p class="voisins"><button type="button" data-act="avant" aria-label="Volume précédent">←</button><button type="button" data-act="apres" aria-label="Volume suivant">→</button><button type="button" data-act="reposer">Reposer</button></p>`;
    fiche.hidden = false;
  }
  function take(id, { drag = false } = {}) {
    const v = byId.get(id);
    write(v);
    held = hold(id);
    rayons.classList.add('est-fige');
    if (!drag) settle(true);
  }
  function settle(open) {
    const it = held;
    if (open) { it.p.go(1); panel.go(1); rayons.inert = true; fiche.inert = false; fiche.querySelector('[data-act="reposer"]').focus({ preventScroll: true }); return; }
    fiche.inert = true; rayons.inert = false;
    const { id } = it.v;
    it.r.go(0); panel.go(0);
    it.p.go(0, () => { drop(it); if (held === it) { held = null; fiche.hidden = true; rayons.classList.remove('est-fige'); } });
    btn(id)?.focus({ preventScroll: true });
  }
  const drop = (it) => { it.el.remove(); going.delete(it); btn(it.v.id)?.classList.remove('est-sorti'); };
  function step(by) {
    const list = order(), next = list[list.indexOf(held.v) + by];
    if (!next) { held.r.v = by * 1.5; held.r.go(held.r.x); return; } // au bout du rayon : il oscille, rien d'autre
    const old = held;
    going.add(old); old.r.go(0); old.p.go(0, () => drop(old));
    const before = offset;
    write(next);
    if (offset !== before) { const to = offset; offset = before; const slide = ressort(before, (x) => { offset = x; shift = -x * panel.x; rayons.style.transform = `translateY(${shift}px)`; }); slide.go(to); }
    if (going.size > 2) drop([...going][0]);
    held = hold(next.id); held.p.go(1);
    fiche.querySelector(`[data-act="${by > 0 ? 'apres' : 'avant'}"]`).focus({ preventScroll: true });
  }
  const turn = () => { const back = Math.round(held.r.to) % 2 === 0; held.r.go(back ? 1 : 0); fiche.querySelector('[data-act="tourner"]').textContent = back ? 'Voir le plat' : 'Voir le dos'; fiche.querySelector('[data-act="tourner"]').setAttribute('aria-pressed', String(back)); fiche.querySelector('.verso-dit').hidden = !back; };
  function status(key) {
    const { v } = held, was = v.statut;
    v.statut = was === key ? null : key;
    const show = () => { fiche.querySelectorAll('[data-statut]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.statut === v.statut))); if (held?.v === v) held.el.dataset.statut = v.statut ?? ''; const b = btn(v.id); if (b) { b.dataset.statut = v.statut ?? ''; b.querySelector('.dos-corps').outerHTML = dos(v, k).html; } };
    show();
    say(`${v.titre} : ${v.statut ? STATUTS[v.statut].toLowerCase() : 'aucun statut'}.`, () => { v.statut = was; show(); });
  }
  function lend() {
    const it = held, { v } = it;
    v.pret = { a: 'Maud', depuis: 'ce jour' };
    const [W] = [stage.clientWidth];
    const leave = ressort(0, (x) => { it.el.style.translate = `${x * W}px 0`; }, { force: 90, frein: 19 });
    leave.go(1, () => { it.el.remove(); });
    fiche.inert = true; rayons.inert = false; panel.go(0, () => { fiche.hidden = true; rayons.classList.remove('est-fige'); }); held = null;
    draw(); btn(v.id).classList.add('arrive'); btn(v.id).focus({ preventScroll: true });
    say(`${v.titre} : chez Maud. Un fantôme garde sa place.`, () => giveBack(v));
  }
  function giveBack(v) { v.pret = null; draw(); const b = btn(v.id); b.classList.add('arrive'); b.focus({ preventScroll: true }); }

  /* Gestes. Au doigt : de côté on longe, puis on tire vers soi sans lever le doigt ; vers le bas d'emblée, la page défile. */
  let g = null;
  rayons.addEventListener('pointermove', (e) => {
    if (g || rayons.inert || e.pointerType === 'touch') return;
    const ul = e.target.closest('ul');
    if (ul) sweep(ul, e.clientX - ul.getBoundingClientRect().left); else if (swept) leave(swept);
  });
  rayons.addEventListener('pointerleave', () => { if (!g && swept) leave(swept); });
  rayons.addEventListener('pointerdown', (e) => {
    const ul = e.target.closest('ul');
    if (!ul || e.button || held) return;
    g = { ul, x: e.clientX, y: e.clientY, y0: e.clientY, id: null, moved: false };
    sweep(ul, e.clientX - ul.getBoundingClientRect().left);
  });
  const pull = (e) => {
    if (!g) return;
    if (!g.id) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 6) g.moved = true;
      const dy = e.clientY - g.y0;
      const at = g.ul.querySelector('.est-vise');
      if (dy > 14 && at && !at.classList.contains('fantome')) { g.id = at.dataset.id; g.y0 = e.clientY; const { ul } = g; take(g.id, { drag: true }); ul.querySelectorAll('.dos').forEach((b) => { b.style.translate = ''; }); return; }
      if (dy < 0) g.y0 = e.clientY;
      sweep(g.ul, e.clientX - g.ul.getBoundingClientRect().left);
      return;
    }
    const p = clamp((e.clientY - g.y0) / 190);
    held.p.set(p); panel.set(p);
  };
  addEventListener('pointermove', pull);
  const end = (e) => {
    if (!g) return;
    const { id, moved, ul } = g; g = null;
    if (id) { swallow = true; setTimeout(() => { swallow = false; }); settle(e.type !== 'pointercancel' && held.p.x > .32); }
    else if (e.pointerType === 'touch') { if (e.type === 'pointercancel') leave(ul); else if (moved) swallow = true, setTimeout(() => { swallow = false; }); } // doigt levé : le dos reste avancé, un toucher le prend
  };
  let swallow = false;
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  rayons.addEventListener('click', (e) => {
    if (swallow || held) return;
    const b = e.target.closest('.dos');
    if (!b) return;
    const v = byId.get(b.dataset.id);
    if (v.pret) { const was = v.pret; giveBack(v); say(`${v.titre} : revenu à sa place.`, () => { v.pret = was; draw(); }); return; }
    if (swept) leave(swept);
    take(b.dataset.id);
  });
  rayons.addEventListener('focusin', (e) => { const b = e.target.closest('.dos'); if (!b || !b.matches(':focus-visible')) return; const ul = b.closest('ul'); sweep(ul, b.offsetLeft + b.offsetWidth / 2); });
  rayons.addEventListener('focusout', () => { if (swept && !g) leave(swept); });
  rayons.addEventListener('keydown', (e) => {
    const all = [...rayons.querySelectorAll('.dos')], at = all.indexOf(e.target);
    if (at < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    all[{ ArrowLeft: Math.max(0, at - 1), ArrowRight: Math.min(all.length - 1, at + 1), Home: 0, End: all.length - 1 }[e.key]].focus();
  });
  fiche.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !held) return;
    if (b.dataset.statut) status(b.dataset.statut);
    else ({ reposer: () => settle(false), avant: () => step(-1), apres: () => step(1), tourner: turn, preter: lend })[b.dataset.act]();
  });
  fiche.addEventListener('keydown', (e) => { if (!held) return; if (e.key === 'Escape') settle(false); if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
  /* En main : de côté on le tourne, vers le haut on le repose */
  let d = null;
  fiche.addEventListener('pointerdown', (e) => { if (e.target.closest('.objet') && held) { d = { x: e.clientX, y: e.clientY, r: held.r.x, axis: null }; fiche.setPointerCapture(e.pointerId); } });
  fiche.addEventListener('pointermove', (e) => {
    if (!d || !held) return;
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    d.axis ??= Math.hypot(dx, dy) < 6 ? null : Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (d.axis === 'x') held.r.set(clamp(d.r + dx / 260, -.15, 1.15));
    if (d.axis === 'y') { const p = clamp(1 + dy / 260); held.p.set(p); panel.set(p); }
  });
  const letGo = () => {
    if (!d || !held) return;
    const { axis } = d; d = null;
    if (axis === 'y') settle(held.p.x > .7);
    else if (axis === 'x') { const back = held.r.x > .5; if (back !== (Math.round(held.r.to) === 1 && fiche.querySelector('[data-act="tourner"]').getAttribute('aria-pressed') === 'true')) { held.r.to = back ? 0 : 1; turn(); } else held.r.go(back ? 1 : 0); }
    else turn();
  };
  fiche.addEventListener('pointerup', letGo); fiche.addEventListener('pointercancel', letGo);

  draw();
  let width = stage.clientWidth;
  const watch = new ResizeObserver(() => { if (Math.abs(stage.clientWidth - width) < 2) return; width = stage.clientWidth; if (held) { scene.replaceChildren(); held = null; going.clear(); panel.set(0); fiche.hidden = true; rayons.inert = false; rayons.classList.remove('est-fige'); } draw(); });
  watch.observe(stage);
  return {
    open: (id) => take(id), close: () => held && settle(false),
    geste: () => { const ul = rayons.querySelector('ul'); sweep(ul, ul.clientWidth * .42); },
    end: () => { watch.disconnect(); removeEventListener('pointermove', pull); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); },
  };
};
