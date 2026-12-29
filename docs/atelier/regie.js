// La régie de l'atelier : quelle proposition, dans quel style ; une seule en grand, ou les trois côte à côte, chacune jouable.
(() => {
  const { moteurs, node } = ATELIER;
  const root = document.documentElement, plateau = document.querySelector('#plateau'), bar = document.querySelector('.annonce');
  const CHOIX = {
    p: { prendre: 'Prendre', lire: 'Lire', disposer: 'Disposer', trois: 'Côte à côte' },
    s: { cabinet: 'Cabinet', rayonnage: 'Rayonnage', classique: 'Classique' },
  };
  const AMBIANCES = { cabinet: { cabinet: 'Couleur', 'cabinet-clair': 'Clair', 'cabinet-nuit': 'Nuit' }, rayonnage: { rayonnage: 'Jour', 'rayonnage-nuit': 'Nuit' }, classique: { velin: 'Vélin', acajou: 'Acajou', nuit: 'Nuit' } };
  const EMPLOI = {
    prendre: 'Longez une tablette, puis tirez un dos vers vous sans lâcher ; ou cliquez. En main : de côté on tourne le volume, vers le haut on le repose. Clavier : flèches, Entrée, Échap.',
    lire: 'Promenez la loupe, cliquez une ligne. Ouvert, la molette ou les flèches passent au voisin. Clavier : tapez les premières lettres d\'un nom.',
    disposer: 'Cliquez une couverture : ses voisins viennent. Tirez-la (au doigt, appui long) pour la prendre, d\'autres ensuite, puis posez-les sur un lieu. Clavier : Espace prend.',
  };
  const read = () => Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  const state = { p: 'prendre', s: 'rayonnage', a: '', ...read() };
  let live = [];
  let timer = 0;
  function say(text, undo) {
    clearTimeout(timer);
    bar.replaceChildren(node('<span></span>'), node('<button type="button">Annuler</button>'));
    bar.firstChild.textContent = text; bar.hidden = false;
    bar.lastChild.onclick = () => { undo(); bar.hidden = true; };
    timer = setTimeout(() => { bar.hidden = true; }, 7000);
  }
  function mount() {
    live.forEach((one) => one.end()); live = []; bar.hidden = true;
    if (!AMBIANCES[state.s][state.a]) [state.a] = Object.keys(AMBIANCES[state.s]);
    root.dataset.style = state.s; root.dataset.theme = state.a; root.dataset.vue = state.p;
    root.dataset.calme = document.querySelector('#calme').checked ? 'oui' : '';
    const grand = document.querySelector('#grand').checked;
    document.querySelector('.grand').hidden = !['lire', 'trois'].includes(state.p);
    const shown = state.p === 'trois' ? Object.keys(moteurs) : [state.p];
    plateau.replaceChildren(...shown.map((p) => {
      const block = node(`<section class="essai" data-p="${p}"><div class="scene"><p class="barre"><strong>Xlibris</strong></p></div><p class="emploi"><strong>${CHOIX.p[p]}.</strong> ${EMPLOI[p]}</p></section>`);
      return block;
    }));
    for (const block of plateau.children) live.push(moteurs[block.dataset.p](block.firstElementChild, { say, style: state.s, grand }));
    document.querySelectorAll('[data-choix]').forEach((set) => {
      const key = set.dataset.choix, options = key === 'a' ? AMBIANCES[state.s] : CHOIX[key];
      set.replaceChildren(set.firstElementChild, ...Object.entries(options).map(([value, label]) => { const el = node(`<label><input type="radio" name="${key}" value="${value}"><span>${label}</span></label>`); el.firstElementChild.checked = state[key] === value; return el; }));
    });
    history.replaceState(null, '', `#p=${state.p}&s=${state.s}&a=${state.a}`);
    globalThis.__live = live;
  }
  document.querySelector('.regie').addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (name) state[name] = value;
    mount();
    if (name) document.querySelector(`[name="${name}"][value="${value}"]`)?.focus();
  });
  document.fonts.load('850 1em Piazzolla').catch(() => {}).finally(mount);
})();
