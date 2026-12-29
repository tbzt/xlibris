// Proposition 2, « Lire » : le texte se déplace. Toute la bibliothèque tient sur une page, sans défiler ; une loupe suit le doigt ; ouvrir
// un volume, c'est pousser la loupe jusqu'à ce que sa ligne devienne la page. Les autres se serrent en tranche, au-dessus et au-dessous.
ATELIER.moteurs.lire = (stage, { say, grand = false }) => {
  const { VOLUMES, SALLES, STATUTS, cover, esc, famille, ressort, lerp, clamp, node, faits, statuts } = ATELIER;
  const root = node('<div class="lire"><ol class="lignes" aria-label="Toute la bibliothèque"></ol><section class="page-l" hidden aria-label="Fiche"></section><div class="mots" aria-hidden="true"></div></div>');
  stage.append(root);
  const [list, page, mots] = root.children;
  const renvois = (v) => VOLUMES.filter((o) => o !== v && (o.auteur === v.auteur || (v.univers && o.univers === v.univers) || (v.serie && o.serie === v.serie))).slice(0, 5);
  // Grande collection : la même liste répétée, pour juger de la tenue à plusieurs centaines de volumes
  const items = (grand ? Array.from({ length: 10 }, (_, copy) => VOLUMES.map((v) => ({ v, copy }))).flat().sort((a, b) => Object.keys(SALLES).indexOf(a.v.salle) - Object.keys(SALLES).indexOf(b.v.salle) || famille(a.v).localeCompare(famille(b.v), 'fr') || a.v.titre.localeCompare(b.v.titre, 'fr')) : VOLUMES.map((v) => ({ v, copy: 0 })))
    .map((one, n, all) => ({ ...one, n, first: one.v.salle !== all[n - 1]?.v.salle, letter: famille(one.v)[0] !== (all[n - 1] && all[n - 1].v.salle === one.v.salle ? famille(all[n - 1].v)[0] : '') ? famille(one.v)[0] : '' }));
  const N = items.length;
  const FS = 40; // px : corps des lignes avant réduction
  let H = 0, W = 0, opened = null, closing = false, words = [];
  const reading = () => opened !== null && !closing; // pendant la fermeture, la liste répond déjà
  const line = ({ v, n, first, letter }) => node(`<li class="ligne" data-salle="${v.salle}" data-statut="${v.statut ?? ''}"${first ? ' data-first' : ''}${letter ? ' data-lettre' : ''}><button type="button" tabindex="-1" data-n="${n}"><span class="texte"><span class="num">${n + 1}</span><span class="aut">${esc(famille(v))}</span> <span class="tit">${v.titre.split(' ').map((w) => `<span class="mot">${esc(w)}</span>`).join(' ')}</span>${v.tome ? ` <span class="an">${esc(v.serie)}, ${v.tome}</span>` : ''} <span class="an">${v.annee}</span>${v.statut || v.pret ? ` <span class="marque">${v.pret ? `chez ${v.pret.a}` : STATUTS[v.statut].toLowerCase()}</span>` : ''}</span></button></li>`);
  const strips = items.map((it) => { const el = line(it); return { el, text: el.querySelector('.texte'), y: 0, h: 0, s: 0 }; });
  list.append(...strips.map(({ el }) => el));

  // Repères : les salles au bord droit, les initiales au bord gauche ; ceux qui se gêneraient s'effacent
  const marks = items.flatMap(({ v, n, first, letter }) => [first && { n, el: node(`<span class="repere r-salle" data-salle="${v.salle}">${SALLES[v.salle]}</span>`), room: 20 }, letter && { n, el: node(`<span class="repere r-lettre" data-salle="${v.salle}">${letter}</span>`), room: 15 }].filter(Boolean));
  const guides = node('<div class="reperes" aria-hidden="true"></div>'); guides.append(...marks.map(({ el }) => el)); page.before(guides);
  let natural = [];
  const inset = () => (W < 640 ? 34 : 92);
  const measure = () => { H = root.clientHeight; W = root.clientWidth; natural = strips.map(({ text }) => text.offsetWidth); strips.forEach(({ el }, n) => el.style.setProperty('--long', `${Math.min(natural[n] * (W < 640 ? .3 : .5), W - inset() - 90).toFixed(0)}px`)); };
  /** Hauteurs : une base, plus une cloche autour de f ; o ouvre la cloche jusqu'à ne laisser aux autres qu'une tranche. */
  function layout(f, o) {
    const reach = lerp(grand ? 2.6 : W < 640 ? 2 : 1.7, .28, o), lens = lerp(W < 640 || grand ? 50 : 66, H - Math.min(H * .15, N * 1.7 + 24), o);
    let sum = 0;
    const from = Math.max(0, Math.floor(f - reach * 4)), to = Math.min(N - 1, Math.ceil(f + reach * 4)), g = [];
    for (let n = from; n <= to; n += 1) { g[n] = Math.exp(-(((n - f) / reach) ** 2)); sum += g[n]; }
    const base = Math.max(0, (H - lens * sum) / (N - sum));
    let y = 0;
    for (let n = 0; n < N; n += 1) {
      const one = strips[n], h = base + (lens - base) * (g[n] ?? 0);
      one.y = y; one.h = h; y += h;
      one.el.style.transform = `translateY(${one.y.toFixed(2)}px)`;
      const near = g[n] ?? 0, big = clamp((h - 5) / 6);
      one.s = Math.min(Math.min(h, lerp(66, 40, o)) * .7 / FS, (W - inset() - 14) / (natural[n] || 1));
      if (big > 0) { one.text.style.transform = `translate(${inset()}px, ${(Math.min(h, 90) / 2).toFixed(2)}px) translateY(-50%) scale(${one.s.toFixed(4)})`; }
      one.text.style.opacity = n === Math.round(f) && o > 0 ? 0 : big * lerp(.88 + .12 * near, clamp(1 - o * 1.6), o > 0 ? 1 : 0);
      one.el.style.setProperty('--pres', near.toFixed(3));
      one.el.style.setProperty('--gris', (1 - big).toFixed(2)); // trop fine pour être lue, la ligne reste un trait de sa longueur : le gris de la page
      const here = n === Math.round(f);
      if (one.el.classList.contains('est-lu') !== here) { one.el.classList.toggle('est-lu', here); one.el.firstElementChild.tabIndex = here ? 0 : -1; }
    }
    const last = { 15: -99, 20: -99 };
    for (const m of marks) { const top = strips[m.n].y, fits = top - last[m.room] >= m.room && top < H - 14; m.el.style.transform = `translateY(${top.toFixed(1)}px)`; m.el.style.visibility = fits ? '' : 'hidden'; if (fits) last[m.room] = top; }
    const at = strips[Math.round(f)];
    root.style.setProperty('--o', o);
    page.style.transform = `translateY(${at.y}px)`; page.style.height = `${at.h}px`;
    for (const w of words) w.el.style.transform = `translate(${lerp(w.x0, w.x1, o)}px, ${lerp(w.y0, w.y1, o)}px) scale(${lerp(w.s0, 1, o)})`;
  }
  const focus = ressort(8, (x) => layout(x, open.x), { force: 320, frein: 34 });
  const open = ressort(0, (x) => layout(focus.x, x), { force: 130, frein: 22 });
  const current = () => Math.round(focus.to);

  function write(n) {
    const { v, copy } = items[n];
    page.dataset.salle = v.salle; page.dataset.statut = v.statut ?? '';
    page.innerHTML = `<div class="feuillet"><p class="courant"><span>${SALLES[v.salle]}</span><span>${n + 1} sur ${N}</span></p>
      <p class="qui">${esc(v.auteur)}</p><h2>${v.titre.split(' ').map((w) => `<span class="mot">${esc(w)}</span>`).join(' ')}</h2>
      <p class="edition">${esc(v.editeur)}, ${v.annee}</p>
      <figure style="--ratio:${v.w / v.h}">${cover(v)}<figcaption>${faits(v)}</figcaption></figure>
      <div class="corps"><p>${v.tome ? `${esc(v.serie)}, tome ${v.tome}. ` : ''}${v.univers && v.univers !== v.serie ? `${esc(v.univers)}. ` : ''}Au catalogue depuis le ${v.ajout}${copy ? `, exemplaire ${copy + 1}` : ''}.${v.pret ? ` Chez ${v.pret.a} depuis le ${v.pret.depuis}.` : ''}</p>${renvois(v).length ? `<p class="renvois">Voir aussi ${renvois(v).map((o) => `<button type="button" data-vers="${items.findIndex((one) => one.v === o)}"><cite>${esc(o.titre)}</cite> <small>${items.findIndex((one) => one.v === o) + 1}</small></button>`).join(', ')}.</p>` : ''}${statuts(v)}</div>
      <p class="voisins"><button type="button" data-act="avant">${n ? `↑ ${esc(items[n - 1].v.titre)}` : ''}</button><button type="button" data-act="apres">${n < N - 1 ? `↓ ${esc(items[n + 1].v.titre)}` : ''}</button><button type="button" data-act="fermer">Refermer</button></p></div>`;
    page.hidden = false;
    // Le titre prend le corps qui remplit sa page, sans couper un mot
    const h2 = page.querySelector('h2'), sheet = page.firstElementChild;
    const roomH = (H - Math.min(H * .15, N * 1.7 + 24)), box = h2.clientWidth;
    let size = Math.min(roomH * .24, 190);
    for (let k = 0; k < 24; k += 1) { h2.style.fontSize = `${size}px`; if (h2.scrollWidth <= box + 1 && h2.offsetHeight < roomH * (W < 640 ? .3 : .38)) break; size *= .92; }
    sheet.style.height = `${roomH}px`;
  }
  /** Chaque mot du titre part de sa place dans la ligne et va à sa place dans la page. */
  function carry(n) {
    const one = strips[n], o = open.x, f = focus.x;
    layout(n, 0);
    const zero = root.getBoundingClientRect(), from = [...one.el.querySelectorAll('.tit .mot')].map((w) => w.getBoundingClientRect());
    layout(n, 1);
    const h2 = page.querySelector('h2'), size = parseFloat(getComputedStyle(h2).fontSize);
    mots.dataset.salle = items[n].v.salle; mots.style.fontSize = `${size}px`;
    mots.replaceChildren();
    words = [...h2.querySelectorAll('.mot')].map((w, k) => {
      const to = w.getBoundingClientRect(), a = from[k], el = document.createElement('span');
      el.textContent = w.textContent; mots.append(el);
      return { el, x0: a.left - zero.left, y0: a.top - zero.top, x1: to.left - zero.left, y1: to.top - zero.top, s0: a.height / to.height };
    });
    layout(f, o);
  }
  function openAt(n) {
    focus.set(n); write(n); carry(n);
    opened = n; closing = false; root.dataset.ouvert = '';
    list.inert = true; page.inert = false;
    open.go(1, () => { page.dataset.posee = ''; });
    page.querySelector('[data-act="fermer"]').focus({ preventScroll: true });
  }
  function close() {
    delete page.dataset.posee; carry(opened);
    page.inert = true; list.inert = false; closing = true;
    const n = opened;
    open.go(0, () => { opened = null; closing = false; words = []; mots.replaceChildren(); page.hidden = true; delete root.dataset.ouvert; });
    strips[n].el.firstElementChild.focus({ preventScroll: true });
  }
  /** Volume voisin : la loupe glisse d'une ligne, page ouverte ; la tranche du dessus gagne une feuille, celle du dessous en perd une. */
  function step(by) {
    const n = clamp(opened + by, 0, N - 1);
    if (n === opened) return;
    delete page.dataset.posee; mots.replaceChildren(); words = [];
    opened = n; write(n); page.dataset.sens = by; page.dataset.posee = ''; page.classList.remove('tourne'); void page.offsetWidth; page.classList.add('tourne');
    focus.go(n);
    page.querySelector(`[data-act="${by > 0 ? 'apres' : 'avant'}"]`).focus({ preventScroll: true });
  }
  function status(key) {
    const { v } = items[opened], was = v.statut;
    const put = (value) => {
      v.statut = value;
      strips.forEach((s, n) => { if (items[n].v !== v) return; const next = line(items[n]); s.el.dataset.statut = value ?? ''; s.text.innerHTML = next.querySelector('.texte').innerHTML; });
      measure(); page.dataset.statut = value ?? '';
      page.querySelectorAll('[data-statut]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.statut === value)));
    };
    put(was === key ? null : key);
    say(`${v.titre} : ${v.statut ? STATUTS[v.statut].toLowerCase() : 'aucun statut'}.`, () => put(was));
  }

  /* La loupe : le pointeur la mène ; au doigt aussi, puisque rien ne défile. Lever le doigt la laisse où elle est, toucher la ligne l'ouvre. */
  const lineAt = (y) => { let n = strips.findIndex((s) => y < s.y + s.h); if (n < 0) n = N - 1; return n; };
  const aim = (e) => clamp((e.clientY - root.getBoundingClientRect().top) / H * N - .5, 0, N - 1);
  let press = null;
  list.addEventListener('pointerdown', (e) => { if (reading()) return; press = { x: e.clientX, y: e.clientY, moved: false }; if (e.pointerType !== 'mouse') list.setPointerCapture(e.pointerId); });
  list.addEventListener('pointermove', (e) => {
    if (reading()) return;
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.moved = true;
    if (e.pointerType === 'mouse' || press?.moved) focus.go(aim(e));
  });
  list.addEventListener('pointerup', (e) => {
    if (!press || reading()) return;
    const { moved } = press; press = null;
    if (moved && e.pointerType !== 'mouse') { focus.go(Math.round(focus.to)); return; }
    const n = lineAt(e.clientY - root.getBoundingClientRect().top);
    if (e.pointerType !== 'mouse' && strips[n].h < 26) { focus.go(n); return; } // ligne trop fine : un premier toucher y mène la loupe
    openAt(n);
  });
  list.addEventListener('click', (e) => { if (e.detail === 0 && !reading()) openAt(+e.target.closest('button').dataset.n); }); // clavier
  let typed = '', typing = 0;
  root.addEventListener('keydown', (e) => {
    if (reading()) { if (e.key === 'Escape') close(); else if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); step(1); } else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); step(-1); } return; }
    const to = { ArrowDown: current() + 1, ArrowUp: current() - 1, PageDown: current() + 10, PageUp: current() - 10, Home: 0, End: N - 1 }[e.key];
    let n = to === undefined ? -1 : clamp(to, 0, N - 1);
    if (n < 0 && e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey) { // taper un nom y mène
      clearTimeout(typing); typing = setTimeout(() => { typed = ''; }, 900); typed += e.key.toLowerCase();
      n = items.findIndex(({ v }) => famille(v).toLowerCase().startsWith(typed) || v.titre.toLowerCase().startsWith(typed));
    }
    if (n < 0) return;
    e.preventDefault(); focus.go(n); strips[n].el.firstElementChild.tabIndex = 0; strips[n].el.firstElementChild.focus({ preventScroll: true });
  });
  let wheel = 0;
  root.addEventListener('wheel', (e) => { e.preventDefault(); if (!reading()) { focus.go(clamp(focus.to + e.deltaY / 60, 0, N - 1)); return; } wheel += e.deltaY; if (Math.abs(wheel) > 90) { step(Math.sign(wheel)); wheel = 0; } }, { passive: false });
  page.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.vers) { step(b.dataset.vers - opened); return; } if (b.dataset.statut) status(b.dataset.statut); else ({ avant: () => step(-1), apres: () => step(1), fermer: close })[b.dataset.act](); });
  let pull = null;
  page.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !e.target.closest('button')) pull = e.clientY; });
  page.addEventListener('pointerup', (e) => { if (pull === null) return; const d = e.clientY - pull; pull = null; if (Math.abs(d) > 50) step(d < 0 ? 1 : -1); });
  const watch = new ResizeObserver(() => { measure(); if (opened !== null) { write(opened); carry(opened); } layout(focus.x, open.x); });
  watch.observe(root); measure(); layout(focus.x, 0);
  document.fonts.ready.then(() => { measure(); layout(focus.x, open.x); });
  return { open: (id) => openAt(items.findIndex(({ v }) => v.id === id)), close: () => opened !== null && close(), geste: () => focus.go(Math.round(N * .62)), end: () => watch.disconnect() };
};
