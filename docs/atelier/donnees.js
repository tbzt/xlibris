// Atelier de direction (2026-12-29) : volumes d'essai et leurs dessins. Titres et noms réels ; formats approchés ; statuts, prêts et
// couvertures inventés (aucune image d'éditeur). Script classique : la page s'ouvre aussi sans serveur.
(() => {
  const CREAM = '#F1E8D6', INK = '#1D1A16';
  // titre | auteur | éditeur | année | pages | hauteur | largeur (cm) | fond | encre | dessin | statut | univers
  const RAW = `
Le Guide du voyageur galactique|Douglas Adams|Denoël|1982|272|18|11|#1F3C4D|#F2C14B|nuit|lu|
Les Villes invisibles|Italo Calvino|Seuil|1974|189|20.5|14|#EFE6D5|#23201C|sobre|en_cours|
Si par une nuit d'hiver un voyageur|Italo Calvino|Seuil|1981|288|20.5|14|#E4DAC3|#8C2F22|sobre|pile|
La Horde du Contrevent|Alain Damasio|La Volte|2004|521|21|15|#E6E0D2|#23201C|onde|lu|
La Zone du Dehors|Alain Damasio|La Volte|2007|490|21|15|#D9482B|#FBF1E0|bloc||
Les Furtifs|Alain Damasio|La Volte|2019|688|21|15|#23201C|#E9DFC9|trame|pile|
Neuromancien|William Gibson|J'ai lu|1988|320|17.8|11|#2B2A4C|#EFB9A0|trame|lu|La Conurb
Comte Zéro|William Gibson|J'ai lu|1988|320|17.8|11|#7A2438|#F0DCC4|trame||La Conurb
La Main gauche de la nuit|Ursula K. Le Guin|Le Livre de poche|2006|352|17.8|11|#C9D8DB|#1D3441|onde|lu|
Les Dépossédés|Ursula K. Le Guin|Le Livre de poche|2006|448|17.8|11|#B3471F|#FBEBD3|bloc|en_cours|
Terremer|Ursula K. Le Guin|Le Livre de poche|2007|703|23|15.5|#1D5256|#F2D9A0|onde|pile|
Dans l'abîme du temps|H. P. Lovecraft|Denoël|1991|250|18|11|#2F4A3A|#E8D9A8|nuit||Mythe de Cthulhu
L'Appel de Cthulhu illustré|H. P. Lovecraft|Bragelonne|2017|64|35|26|#14232B|#C8D8CB|nuit|lu|Mythe de Cthulhu
Les Montagnes hallucinées|H. P. Lovecraft|Bragelonne|2019|64|35|26|#DDE3E3|#1B3342|ville||Mythe de Cthulhu
Espèces d'espaces|Georges Perec|Galilée|1974|128|21.5|13.5|#F0E4C8|#23201C|sobre|lu|
Penser/Classer|Georges Perec|Hachette|1985|185|20|12|#A32B3A|#FBF1EA|bloc||
La Vie mode d'emploi|Georges Perec|Hachette|1978|700|24|15.5|#E8DFCB|#A32B3A|sobre|pile|
Malpertuis|Jean Ray|Alma|2017|280|19|12.5|#4A2F55|#EBD8EE|trame||
Les Murailles de Samaris|Schuiten et Peeters|Casterman|1983|48|30|22.5|#C9A45C|#2B1D12|ville|lu|Les Cités obscures|Les Cités obscures|1
La Fièvre d'Urbicande|Schuiten et Peeters|Casterman|1985|96|30|22.5|#33415C|#EADFC6|ville|lu|Les Cités obscures|Les Cités obscures|2
La Tour|Schuiten et Peeters|Casterman|1987|112|30|22.5|#7A5A2C|#F6E7C8|ville||Les Cités obscures|Les Cités obscures|3
Brüsel|Schuiten et Peeters|Casterman|1992|120|30|22.5|#2F5D50|#F0DDB6|ville||Les Cités obscures|Les Cités obscures|5
L'Incal noir|Jodorowsky et Moebius|Les Humanoïdes associés|1981|48|32|24|#1C1B22|#F2C14B|nuit|lu||L'Incal|1
L'Incal lumière|Jodorowsky et Moebius|Les Humanoïdes associés|1982|48|32|24|#F2C14B|#1C1B22|nuit|lu||L'Incal|2
Arzach|Moebius|Les Humanoïdes associés|1976|64|32|24|#E9B7A0|#3A1D3A|onde||
Le Garage hermétique|Moebius|Les Humanoïdes associés|1979|120|32|24|#4F8FA8|#FFF6E0|bloc|pile|
From Hell|Alan Moore et Eddie Campbell|Delcourt|2000|576|27|19.5|#EDE8DD|#7A1420|trame||
Watchmen|Alan Moore et Dave Gibbons|Zenda|1987|400|26|17|#F0C23C|#1C1B22|bloc|lu|
L'Appel de Cthulhu|Sandy Petersen|Edge|2015|448|28|21.5|#24332B|#D9C68C|cadre|lu|Mythe de Cthulhu|L'Appel de Cthulhu
Les Masques de Nyarlathotep|Sandy Petersen|Edge|2017|660|28|21.5|#5E1C22|#EBCF8F|cadre|en_cours|Mythe de Cthulhu|L'Appel de Cthulhu
Terres de Lovecraft|Sandy Petersen|Edge|2018|224|28|21.5|#33415C|#E3D5B0|cadre||Mythe de Cthulhu|L'Appel de Cthulhu
Shadowrun, 6e édition|Collectif|Black Book|2020|320|28|21.5|#1C1B22|#E2573A|cadre||Sixième Monde|Shadowrun
Berlin 2080|Collectif|Black Book|2021|192|28|21.5|#D8D2C6|#1C1B22|cadre|pile|Sixième Monde|Shadowrun
Tir Tairngire|Nigel D. Findley|Descartes|1996|160|27|20.5|#2F6B4C|#F4E9C9|cadre||Sixième Monde|Shadowrun
Ptolus|Monte Cook|Black Book|2009|672|28.5|22|#6B3A2E|#F2D9A0|cadre||
Mezzanine|Massive Attack|Virgin|1998||31.5|31.5|#E7E2D8|#1C1B22|disque||
Kid A|Radiohead|Parlophone|2000||31.5|31.5|#A9C3CF|#8E2318|disque||
In Rainbows|Radiohead|XL|2007||12.5|14|#1C1B22|#E2873A|disque||
Dummy|Portishead|Go! Beat|1994||12.5|14|#1D4F73|#DDE8EC|disque||`;
  const slug = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w]+/g, '-').toLowerCase();
  const VOLUMES = RAW.trim().split('\n').map((line, n) => {
    const [titre, auteur, editeur, annee, pages, h, w, c, i, dessin, statut, univers = '', serie = '', tome = ''] = line.split('|');
    const salle = n < 18 ? 'livres' : n < 28 ? 'bd' : n < 35 ? 'jdr' : 'musique';
    return { id: slug(titre), n: n + 1, titre, auteur, editeur, annee: +annee, pages: +pages || 0, h: +h, w: +w, c, i, dessin, statut: statut || null, univers, serie, tome, salle, pret: null,
      ajout: `${(n * 7) % 27 + 1} ${['mars', 'avril', 'juin', 'octobre'][n % 4]} 2026`, genre: { livres: 'Roman', bd: 'Bande dessinée', jdr: 'Jeu de rôle', musique: 'Disque' }[salle] };
  });
  VOLUMES.find((v) => v.id === 'comte-zero').pret = { a: 'Julien', depuis: '2 août' };
  VOLUMES.find((v) => v.id === 'les-villes-invisibles').signet = 0.35;
  VOLUMES.find((v) => v.id === 'les-depossedes').signet = 0.7;
  VOLUMES.find((v) => v.id === 'les-masques-de-nyarlathotep').signet = 0.5;
  const SALLES = { livres: 'Livres', bd: 'Bandes dessinées', jdr: 'Jeux de rôle', musique: 'Musique' };
  const STATUTS = { pile: 'À lire', en_cours: 'En cours', lu: 'Lu' };
  /** Nom de famille, pour les listes. */
  const famille = (v) => (/ et |^(Collectif|Massive|Radiohead|Portishead)/.test(v.auteur) ? v.auteur : v.auteur.replace(/^(.*?)\s((?:Le )?\S+)$/, '$2'));

  /* ——— Couvertures dessinées ——— */
  const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function wrap(text, max) {
    const lines = [''];
    for (const word of text.split(' ')) {
      if (lines.at(-1) && (lines.at(-1) + ' ' + word).length > max) lines.push(word);
      else lines[lines.length - 1] = (lines.at(-1) + ' ' + word).trim();
    }
    return lines;
  }
  function title(v, { x, y, W, max, size, family, weight = 700, anchor = 'start', fill = v.i, lead = 1.02, upper = false, up = false, ratio = .59 }) {
    const lines = wrap(upper ? v.titre.toUpperCase() : v.titre, max);
    const longest = Math.max(...lines.map((line) => line.length));
    const s = Math.min(size, W / (longest * ratio));
    const top = up ? y - (lines.length - 1) * s * lead : y + s * .8;
    return { h: lines.length * s * lead, svg: `<text font-family="${family}" font-weight="${weight}" font-size="${s.toFixed(1)}" fill="${fill}" text-anchor="${anchor}">${lines.map((line, n) => `<tspan x="${x}" y="${(top + n * s * lead).toFixed(1)}">${esc(line)}</tspan>`).join('')}</text>` };
  }
  const small = (text, x, y, size, fill, anchor = 'start', family = 'Instrument Sans', weight = 600) => `<text x="${x}" y="${y}" font-family="${family}" font-weight="${weight}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${esc(text)}</text>`;
  const DRAW = {
    sobre(v, W, H) {
      const t = title(v, { x: W / 2, y: H * .27, W: W * .74, max: 13, size: W * .15, family: 'Cormorant Garamond', weight: 600, anchor: 'middle', ratio: .47 });
      return `<rect x="${W * .06}" y="${W * .06}" width="${W * .88}" height="${H - W * .12}" fill="none" stroke="${v.i}" stroke-width="1.6"/><rect x="${W * .075}" y="${W * .075}" width="${W * .85}" height="${H - W * .15}" fill="none" stroke="${v.i}" stroke-width=".6"/>
        ${small(v.auteur, W / 2, H * .19, W * .062, v.i, 'middle', 'Cormorant Garamond')}${t.svg}<path d="M${W * .44} ${H * .32 + t.h}h${W * .12}" stroke="${v.i}" stroke-width="1"/>${small(v.editeur, W / 2, H * .9, W * .05, v.i, 'middle', 'Cormorant Garamond')}`;
    },
    bloc(v, W, H) {
      const t = title(v, { x: W * .08, y: H * .06, W: W * .84, max: 10, size: W * .22, family: 'Piazzolla', weight: 850, lead: .9, ratio: .57 });
      const r = W * .34;
      return `${v.n % 2 ? `<circle cx="${W * .62}" cy="${H * .72}" r="${r}" fill="${v.i}"/><circle cx="${W * .62 - r * .4}" cy="${H * .72}" r="${r * .6}" fill="${v.c}"/>` : `<path d="M0 ${H}V${H * .82}L${W * .55} ${H * .5}L${W} ${H * .74}V${H}Z" fill="${v.i}"/><path d="M0 ${H}L${W * .55} ${H * .5}V${H}Z" fill="${v.c}" opacity=".55"/>`}${t.svg}${small(v.auteur, W * .08, H * .09 + t.h, W * .055, v.i)}`;
    },
    nuit(v, W, H) {
      const rings = [.42, .33, .24, .15].map((r, n) => `<circle cx="${W / 2}" cy="${H * .4}" r="${W * r}" fill="${n % 2 ? v.c : v.i}" opacity="${n ? 1 : .9}"/>`).join('');
      return `${rings}<path d="M0 ${H * .4}H${W}" stroke="${v.c}" stroke-width="${W * .02}"/>${title(v, { x: W / 2, y: H * .95, W: W * .82, max: 14, size: W * .115, family: 'Literata', weight: 700, anchor: 'middle', up: true }).svg}${small(v.auteur, W / 2, H * .07, W * .05, v.i, 'middle')}`;
    },
    onde(v, W, H) {
      const waves = Array.from({ length: 15 }, (_, n) => { const y = H * .36 + n * H * .043; const a = H * .012 * (1 + n * .22); return `<path d="M0 ${y}C${W * .25} ${y - a * 2} ${W * .3} ${y + a * 2} ${W * .5} ${y}S${W * .8} ${y - a * 2.4} ${W} ${y + a}" fill="none" stroke="${v.i}" stroke-width="${1 + n * .5}"/>`; }).join('');
      const t = title(v, { x: W * .08, y: H * .1, W: W * .84, max: 15, size: W * .13, family: 'Literata', weight: 600 });
      return `${waves}${small(v.auteur, W * .08, H * .075, W * .052, v.i)}${t.svg}`;
    },
    trame(v, W, H) {
      let dots = '';
      const step = W / 13;
      for (let y = 0; y * step < H * .7; y += 1) for (let x = 0; x < 13; x += 1) {
        const d = Math.hypot((x - 6) / 6.5, (y - 7) / 8.5) * (1 + .3 * Math.sin(v.n + x * .9));
        const r = Math.max(0, .62 - d * .52) * step;
        if (r > .4) dots += `<circle cx="${((x + .5) * step).toFixed(1)}" cy="${((y + .5) * step).toFixed(1)}" r="${r.toFixed(1)}"/>`;
      }
      return `<g fill="${v.i}">${dots}</g>${title(v, { x: W * .08, y: H * .92, W: W * .84, max: 11, size: W * .17, family: 'Instrument Sans', weight: 700, up: true, lead: .98 }).svg}${small(v.auteur, W * .08, H * .965, W * .05, v.i)}`;
    },
    ville(v, W, H) {
      let towers = '';
      for (let n = 0; n < 11; n += 1) {
        const k = ((v.n * 37 + n * 53) % 97) / 97;
        const tw = W * (.07 + k * .09), th = H * (.22 + ((v.n * 11 + n * 29) % 61) / 61 * .4), x = n * W / 10.4 - W * .03;
        towers += `<rect x="${x.toFixed(1)}" y="${(H - th).toFixed(1)}" width="${tw.toFixed(1)}" height="${th.toFixed(1)}" fill="${v.i}" opacity="${n % 3 === 0 ? 1 : n % 3 === 1 ? .62 : .34}"/>${n % 3 === 0 ? `<path d="M${(x + tw / 2).toFixed(1)} ${(H - th).toFixed(1)}v${(-H * .06).toFixed(1)}" stroke="${v.i}" stroke-width="2"/>` : ''}`;
      }
      return `${towers}<circle cx="${W * .76}" cy="${H * .31}" r="${W * .075}" fill="${v.i}"/>${title(v, { x: W * .06, y: H * .055, W: W * .88, max: 14, size: W * .13, family: 'Literata', weight: 700 }).svg}${v.serie ? small(`${v.serie}, ${v.tome}`, W * .06, H * .045, W * .038, v.i) : ''}`;
    },
    cadre(v, W, H) {
      const points = (r, k, turn = 0) => Array.from({ length: k }, (_, n) => `${(W / 2 + r * Math.sin(turn + n * 2 * Math.PI / k)).toFixed(1)},${(H * .38 - r * Math.cos(turn + n * 2 * Math.PI / k)).toFixed(1)}`).join(' ');
      const k = 3 + v.n % 4;
      return `<rect x="${W * .04}" y="${W * .04}" width="${W * .92}" height="${H - W * .08}" fill="none" stroke="${v.i}" stroke-width="${W * .012}"/><g fill="none" stroke="${v.i}" stroke-width="${W * .014}"><polygon points="${points(W * .32, k)}"/><polygon points="${points(W * .32, k, Math.PI / k)}"/><circle cx="${W / 2}" cy="${H * .38}" r="${W * .32}"/></g><circle cx="${W / 2}" cy="${H * .38}" r="${W * .07}" fill="${v.i}"/>
        ${title(v, { x: W / 2, y: H * .7, W: W * .8, max: 15, size: W * .12, family: 'Piazzolla', weight: 800, anchor: 'middle', ratio: .58 }).svg}${small(v.serie || v.genre, W / 2, H * .92, W * .042, v.i, 'middle')}`;
    },
    disque(v, W, H) {
      const art = v.n % 2 ? Array.from({ length: 7 }, (_, n) => `<rect x="${W * .1}" y="${H * (.12 + n * .085)}" width="${W * (.2 + ((n * 5 + v.n) % 7) * .1)}" height="${H * .05}" fill="${v.i}"/>`).join('') : `<path d="M${W * .1} ${H * .72}L${W * .38} ${H * .2}L${W * .55} ${H * .5}L${W * .7} ${H * .3}L${W * .9} ${H * .72}Z" fill="${v.i}"/>`;
      return `${art}${small(v.titre, W * .1, H * .9, H * .062, v.i, 'start', 'Instrument Sans', 700)}${small(v.auteur, W * .9, H * .9, H * .05, v.i, 'end')}`;
    },
  };
  const cover = (v) => { const [W, H] = [v.w * 10, v.h * 10]; return `<svg class="couv" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false"><rect width="${W}" height="${H}" fill="${v.c}"/>${DRAW[v.dessin](v, W, H)}</svg>`; };

  /* ——— Dos : chaque maison a sa grammaire (caractère, place du titre, filets, marque) ——— */
  const MAISONS = {
    'Denoël': ['Source Sans 3', 700, 'bande', 'rond'], Seuil: ['Cormorant Garamond', 600, 'filets', 'losange'], 'La Volte': ['Piazzolla', 800, 'nu', 'barres'], "J'ai lu": ['Instrument Sans', 700, 'pied', 'carre'],
    'Le Livre de poche': ['Literata', 700, 'tete', 'rond'], Bragelonne: ['Literata', 600, 'nu', 'losange'], 'Galilée': ['Cormorant Garamond', 600, 'nu', 'aucune'], Hachette: ['Instrument Sans', 600, 'piece', 'carre'], Alma: ['Literata', 600, 'nu', 'barres'],
    Casterman: ['Literata', 700, 'piece', 'carre'], 'Les Humanoïdes associés': ['Instrument Sans', 700, 'pied', 'rond'], Delcourt: ['Piazzolla', 700, 'filets', 'carre'], Zenda: ['Instrument Sans', 700, 'bande', 'barres'],
    Edge: ['Piazzolla', 800, 'bande', 'losange'], 'Black Book': ['Piazzolla', 700, 'pied', 'losange'], Descartes: ['Source Sans 3', 700, 'filets', 'rond'],
  };
  const maison = (v) => MAISONS[v.editeur] ?? ['Instrument Sans', 600, 'nu', 'aucune'];
  /** Épaisseur en cm : le papier (0,0066 cm la page), grossie d'un tiers pour rester lisible ; un disque a la sienne. */
  const epaisseur = (v) => (v.pages ? .45 + v.pages * .0066 : v.h > 20 ? .5 : 1) * 1.33;
  function dos(v, k) {
    const [family, weight, look, mark] = maison(v);
    const w = Math.max(15, Math.round(epaisseur(v) * k)), h = Math.round(v.h * k);
    const room = h * (v.statut === 'pile' ? .52 : look === 'piece' ? .66 : .8) - (look === 'piece' ? 8 : 24);
    const size = Math.max(8, Math.min(w * .58, k * 2.6, room / (v.titre.length * (family === 'Cormorant Garamond' ? .45 : .56))));
    return { w, h, html: `<span class="dos-corps" data-look="${look}" style="--c:${v.c};--i:${v.i};--f:'${family}';--fw:${weight};--fs:${size.toFixed(1)}px"><span class="dos-titre">${esc(v.titre)}</span><span class="dos-marque" data-m="${mark}"></span></span>` };
  }
  globalThis.ATELIER = { VOLUMES, SALLES, STATUTS, cover, dos, esc, famille, epaisseur, moteurs: {} };

  /* ——— Mouvement : une valeur qui va vers son but ; le même ressort pour le doigt, le clic et le clavier, et on peut toujours la reprendre ——— */
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => media.matches || document.documentElement.dataset.calme === 'oui';
  function ressort(value, paint, { force = 190, frein = 25 } = {}) {
    const s = { x: value, v: 0, to: value, raf: 0, done: null };
    let last = 0;
    const tick = (now) => {
      let dt = Math.min(.032, (now - last) / 1000 || .016); last = now;
      for (const step = dt / 4; dt > 1e-6; dt -= step) { s.v += (force * (s.to - s.x) - frein * s.v) * step; s.x += s.v * step; }
      if (Math.abs(s.to - s.x) < .0008 && Math.abs(s.v) < .01) { s.x = s.to; s.v = 0; s.raf = 0; paint(s.x); const { done } = s; s.done = null; done?.(); return; }
      paint(s.x); s.raf = requestAnimationFrame(tick);
    };
    s.go = (to, done = null) => { s.to = to; s.done = done; if (calm()) { cancelAnimationFrame(s.raf); s.raf = 0; s.x = to; s.v = 0; paint(to); s.done = null; done?.(); return; } if (!s.raf) { last = performance.now(); s.raf = requestAnimationFrame(tick); } };
    s.set = (x) => { cancelAnimationFrame(s.raf); s.raf = 0; s.x = x; s.to = x; s.v = 0; paint(x); };
    s.stop = () => { cancelAnimationFrame(s.raf); s.raf = 0; };
    return s;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  Object.assign(ATELIER, { ressort, lerp, clamp, calm });

  /* ——— Morceaux communs aux trois propositions : le texte d'une notice, les statuts, l'annulation ——— */
  const node = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const faits = (v) => [v.pages && `${v.pages} pages`, `${String(v.h).replace('.', ',')} cm`].filter(Boolean).join(', ');
  const statuts = (v) => (v.salle === 'musique' ? '' : `<div class="statuts" role="group" aria-label="Lecture">${Object.entries(STATUTS).map(([key, label]) => `<button type="button" data-statut="${key}" aria-pressed="${v.statut === key}">${label}</button>`).join('')}</div>`);
  Object.assign(ATELIER, { node, faits, statuts });
})();
