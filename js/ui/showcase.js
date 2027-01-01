// Écran « Vitrine » (S64) : choisir ce qui est montré, voir la page telle qu'un visiteur la verra, publier, mettre à jour, fermer.

import { titleWithTome } from '../issues.js';
import { localDay } from '../day.js';
import { TITLE_MAX, buildShowcase, fingerprint, readShowcase, wishes } from '../showcase.js';
import { getItems, getLibrary, getShowcase, getSignature, getUser, publishShowcase, revokeShowcase, subscribe } from '../store.js';
import { countOf } from '../words.js';
import { el } from './dom.js';
import { ask } from './question.js';
import { showcaseView } from './showcase-view.js';
import { formatDay } from './view-helpers.js';

const today = () => localDay();
const addressOf = (id) => new URL(`vitrine.html#${id}`, location.href.split('#')[0]).toString();

/**
 * Mise en ligne d'une vitrine, commune à la wishlist (S64) et aux florilèges (S66). key : sa clé dans l'espace personnel ;
 * build(signature) : document public, ou une erreur lisible, avec l'ex-libris si l'on signe (S81) ; choices() : choix à garder ; changed : phrase quand le contenu a changé.
 */
export function createShowcasePanel({ key, build, choices = () => ({}), changed }) {
  let message = '';
  let busy = false;
  let signs = getShowcase(key)?.signature === true; // jamais sans accord : l'ex-libris porte un nom
  const signing = el('div');
  const make = () => build(signs ? getSignature() : null);
  const live = el('div');
  const status = el('p', { role: 'status' });
  const preview = el('div', { className: 'showcase-preview' });
  const main = el('button', { type: 'button', className: 'primary' });

  async function run(waiting, action) {
    if (busy) return;
    busy = true;
    message = waiting;
    refresh();
    try {
      message = await action();
    } catch (error) {
      message = error.message;
    }
    busy = false;
    refresh();
  }

  main.addEventListener('click', () => run('Envoi…', async () => {
    const showcase = make();
    const already = Boolean(getShowcase(key));
    await publishShowcase(key, showcase, { ...choices(), signature: signs && Boolean(getSignature()), titre: showcase.titre, publieLe: showcase.publieLe, empreinte: fingerprint(showcase) });
    return already ? 'Vitrine mise à jour.' : 'Vitrine publiée : son adresse est ci-dessus.';
  }));

  function published(record) {
    if (!record) return el('p', {}, 'Rien n\'est en ligne pour l\'instant.');
    const address = addressOf(record.id);
    const field = el('input', { id: 'show-address', readOnly: true, value: address, onfocus: () => field.select() });
    const copy = el('button', { type: 'button', onclick: () => run('', async () => {
      try {
        await navigator.clipboard.writeText(address);
        return 'Adresse copiée.';
      } catch {
        field.focus();
        return 'Copie refusée par le navigateur : l\'adresse est sélectionnée, copiez-la à la main.';
      }
    }) }, 'Copier l\'adresse');
    const share = navigator.share ? el('button', { type: 'button', onclick: () => navigator.share({ title: record.titre, url: address }).catch(() => {}) }, 'Envoyer…') : '';
    const close = el('button', { type: 'button', className: 'danger', onclick: async () => {
      if (!await ask('Fermer la vitrine ?', { from: close, yes: 'Fermer la vitrine', no: 'La laisser ouverte', note: 'L\'adresse ne s\'ouvrira plus. Si vous en publiez une autre, elle aura une nouvelle adresse.' })) return;
      run('Fermeture…', async () => {
        await revokeShowcase(key);
        return 'Vitrine fermée : son adresse ne s\'ouvre plus.';
      });
    } }, 'Fermer la vitrine');
    for (const button of [copy, close]) button.disabled = busy;
    return el('div', { className: 'field' },
      el('label', { htmlFor: field.id }, `En ligne depuis le ${formatDay(record.publieLe)}, à cette adresse`), field,
      el('div', { className: 'actions' }, copy, share, el('a', { className: 'button', href: address, target: '_blank', rel: 'noopener' }, 'Ouvrir'), close));
  }

  /** Signer ou non ; le nom qui sera public est écrit en toutes lettres. */
  function showSigning() {
    const mark = getSignature();
    if (!mark) {
      signing.replaceChildren(el('p', { className: 'note' }, 'Pour signer cette page, ', el('a', { href: '#/ex-libris' }, 'composez d\'abord votre ex-libris'), '.'));
      return;
    }
    const box = el('input', { type: 'checkbox', id: 'show-sign', checked: signs, onchange: () => { signs = box.checked; message = ''; refresh(); document.getElementById('show-sign')?.focus(); } });
    signing.replaceChildren(el('div', { className: 'check' }, box, el('label', { htmlFor: box.id }, `Signer de mon ex-libris : ${[`« ${mark.nom} »`, mark.devise && 'la devise'].filter(Boolean).join(' et ')} ${mark.devise ? 'seront publics' : 'sera public'}`)));
  }

  function refresh() {
    const record = getShowcase(key);
    showSigning();
    live.replaceChildren(published(record));
    let current = null;
    let problem = '';
    try {
      current = make();
    } catch (error) {
      problem = error.message;
    }
    const same = current && record?.empreinte === fingerprint(current);
    main.disabled = busy || !current || same;
    main.textContent = !record ? 'Publier cette vitrine' : same ? 'Vitrine à jour' : 'Mettre à jour la vitrine';
    status.textContent = message || problem || (record && !same ? changed : '');
    preview.replaceChildren(current ? showcaseView(readShowcase(current), { heading: 'h2' }) : el('p', { className: 'note' }, problem));
  }

  return { live, actions: el('div', {}, signing, el('div', { className: 'actions' }, main), status), preview, refresh, busy: () => busy, forget: () => { message = ''; } };
}

export function renderShowcase(root) {
  const library = getLibrary();
  const back = el('p', {}, el('a', { href: '#/' }, 'Retour à la collection'));
  if (library?.proprietaire !== getUser()?.uid) {
    root.replaceChildren(el('h1', {}, 'Vitrine'), el('p', {}, `« ${library?.nom ?? ''} » appartient à quelqu'un d'autre : seule la personne propriétaire peut en publier la wishlist.`), back);
    return () => {};
  }

  const saved = getShowcase(library.id);
  const options = { titre: saved?.titre ?? 'Mes envies', prix: saved?.prix ?? false, liens: saved?.liens ?? false, exclus: new Set(saved?.exclus ?? []) };
  let unfolded = false;

  const title = el('input', { id: 'show-title', value: options.titre, maxLength: TITLE_MAX, autocomplete: 'off', oninput: () => { options.titre = title.value; panel.forget(); refresh(); } });
  const check = (id, label, key) => {
    const box = el('input', { type: 'checkbox', id, checked: options[key], onchange: () => { options[key] = box.checked; panel.forget(); refresh(); } });
    return el('div', { className: 'check' }, box, el('label', { htmlFor: id }, label));
  };
  const list = el('ul', { className: 'showcase-choice local-list' });
  const chooser = el('details', { ontoggle: () => { unfolded = chooser.open; } }, el('summary', {}), list);
  const panel = createShowcasePanel({
    key: library.id,
    build: (signature) => buildShowcase(getItems(), { ...options, exclus: [...options.exclus], signature }, today()),
    choices: () => ({ prix: options.prix, liens: options.liens, exclus: [...options.exclus] }),
    changed: 'Votre wishlist ou vos choix ont changé depuis : la page publique montre encore l\'ancienne version.',
  });

  function refresh() {
    const all = wishes(getItems());
    chooser.firstChild.textContent = `Volumes montrés : ${all.filter(({ id }) => !options.exclus.has(id)).length} sur ${all.length}`;
    panel.refresh();
  }

  /** Liste à cocher, redessinée seulement quand la wishlist change : le focus reste en place. */
  let shownKey = '';
  function showList() {
    const all = wishes(getItems());
    const key = JSON.stringify(all.map(({ id, meta }) => [id, meta.titre, meta.tome]));
    if (key === shownKey) return;
    shownKey = key;
    list.replaceChildren(...all.map(({ id, type, meta }) => {
      const box = el('input', { type: 'checkbox', id: `show-${id}`, checked: !options.exclus.has(id), onchange: () => { options.exclus[box.checked ? 'delete' : 'add'](id); panel.forget(); refresh(); } });
      return el('li', {}, box, el('label', { htmlFor: box.id }, `${titleWithTome(meta, type)}${meta.sousTitre ? ` — ${meta.sousTitre}` : ''}`));
    }));
    chooser.open = unfolded;
  }

  root.replaceChildren(
    el('p', {}, el('a', { href: '#/' }, 'Retour à la collection')),
    el('h1', { tabIndex: -1 }, 'Vitrine de la wishlist'),
    el('p', {}, `Une page à part, lisible sans compte par toute personne qui en a l'adresse. Elle montre une copie de la wishlist de « ${library.nom} » : couverture, titre, auteurice, éditeur, année, catégorie et envie. Vos photos de couverture et le reste de votre bibliothèque n'y sont pas.`),
    panel.live,
    el('div', { className: 'showcase-form' },
      el('div', { className: 'field' }, el('label', { htmlFor: title.id }, 'Titre, visible de tous'), title),
      check('show-price', 'Montrer mes prix visés', 'prix'),
      check('show-links', 'Montrer les liens « vu chez »', 'liens'),
      chooser),
    panel.actions,
    el('p', { className: 'note' }, 'La vitrine ne change que lorsque vous la mettez à jour. La fermer la retire aussitôt, mais une copie que quelqu\'un aurait enregistrée ne peut pas être reprise.'),
    el('h2', {}, 'Aperçu de la page publique'),
    panel.preview);
  showList();
  refresh();
  return subscribe(() => {
    showList();
    if (!panel.busy()) refresh();
  });
}

/** Lien vers la vitrine, sous la wishlist et dans les Réglages : « En ligne » ou « Partager ». */
export function showcaseLink() {
  const library = getLibrary();
  if (!library || library.proprietaire !== getUser()?.uid) return '';
  const count = wishes(getItems()).length;
  const record = getShowcase(library.id);
  if (!count && !record) return '';
  return el('a', { href: '#/vitrine', className: 'showcase-entry' }, record ? `Vitrine en ligne depuis le ${formatDay(record.publieLe)}` : `Partager ${countOf(count, 'envie')} par un lien`);
}
