// Écran « Cercle » (S82) : « #/cercle », mes amis, les invitations et ce que je montre ; « #/cercle?ami=… », les rayons d'un ami.

import { titleWithTome } from '../issues.js';
import { localDay } from '../day.js';
import { asItem, friendVolume, searchVolumes, sharesNothing } from '../circle.js';
import { commonIsles, commonSentence, fromTheirShelves, genreKey } from '../common-isles.js';
import { categoryOf } from '../catalog.js';
import { requestText } from '../requests.js';
import { createColorLookup, spineTitle } from '../spine.js';
import {
  acceptFriend, askToBorrow, cancelRequest, circleOpen, dropLink, getAllowedEmails, getCircle, getCircleError, getFriendCatalogues, getItems, getLibrary, getMyRequest, getSharing, inviteFriend, isAdmin,
  ownsLibrary, removeFriend, requestsOpen, saveAllowedEmails, saveSharing, setRequestState, subscribe,
} from '../store.js';
import { SALLES, salleOf, toCloth } from '../style.js';
import { countOf } from '../words.js';
import { coverImage, plate } from './cover.js';
import { el, icon } from './dom.js';
import { emptyPlace } from './empty.js';
import { ask } from './question.js';
import { bookplate, exlibris } from './plate.js';
import { formatDay } from './view-helpers.js';

export const friendHref = (uid) => `#/cercle?ami=${encodeURIComponent(uid)}`;
const asked = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('ami');
const SHOWN = 60; // volumes dessinés d'emblée chez un ami
const titleOf = ({ titre, serie, tome, type }) => titleWithTome({ titre, serie, tome }, type);

export function renderCircle(root) {
  return asked() ? renderFriend(root, asked()) : renderIndex(root);
}

function renderIndex(root) {
  const status = el('p', { role: 'status', className: 'note' });
  const people = el('div');
  const sharing = el('div');
  const email = el('input', { id: 'friend-email', type: 'email', autocomplete: 'off', required: true, placeholder: 'courriel Google' });
  const act = async (action, done) => {
    status.textContent = '';
    try {
      status.textContent = (await action()) ?? done ?? '';
    } catch (error) {
      status.textContent = error.message;
    }
  };
  const form = el('form', { className: 'field', onsubmit: (event) => {
    event.preventDefault();
    act(async () => {
      const address = await inviteFriend(email.value);
      email.value = '';
      let note = '';
      if (isAdmin()) {
        const allowed = await getAllowedEmails();
        if (!allowed.includes(address)) {
          await saveAllowedEmails([...allowed, address]);
          note = ' Son compte peut maintenant se connecter.';
        }
      }
      return `Invitation prête pour ${address}. Prévenez cette personne : elle la verra en ouvrant l'application.${note}`;
    });
  } }, el('label', { htmlFor: email.id }, 'Inviter un·e ami·e'), el('div', { className: 'field-row' }, email, el('button', {}, 'Inviter')));

  function showPeople() {
    const { amis, recues, envoyees } = getCircle();
    const catalogues = getFriendCatalogues();
    people.replaceChildren(
      ...recues.map((link) => el('div', { className: 'invitation request' }, exlibris({ nom: link.nom, exlibris: link.exlibris }),
        el('div', {}, el('p', {}, `${link.nom || 'Quelqu\'un'} vous propose d'entrer dans son cercle. Accepter ne montre rien de votre bibliothèque : vous choisirez ensuite.`),
          el('div', { className: 'actions' }, el('button', { type: 'button', className: 'primary', onclick: () => act(() => acceptFriend(link), 'Vous êtes dans le même cercle.') }, 'Accepter'),
            el('button', { type: 'button', onclick: () => act(() => dropLink(link), 'Invitation refusée.') }, 'Refuser'))))),
      amis.length ? el('ul', { className: 'friend-list' }, ...amis.map((friend) => {
        const shown = catalogues.filter(({ de }) => de === friend.uid).reduce((sum, { volumes }) => sum + volumes.length, 0);
        return el('li', {}, el('a', { href: friendHref(friend.uid) }, bookplate(friend.profil), el('span', {}, friend.profil.nom)),
          el('span', { className: 'note' }, shown ? countOf(shown, 'volume montré', 'volumes montrés') : 'Ne montre rien pour l\'instant'));
      })) : emptyPlace('Votre cercle est vide. Invitez un·e ami·e par son courriel Google : une fois d\'accord, chaque personne choisit ce qu\'elle montre.', { label: 'Ami·es' }),
      envoyees.length ? el('ul', { className: 'record-list' }, ...envoyees.map((link) => el('li', {}, `${link.vers}, invitation en attente `,
        el('button', { type: 'button', className: 'link', onclick: () => act(() => dropLink(link), 'Invitation retirée.') }, 'Retirer')))) : '');
  }

  /** Ce que montre la bibliothèque affichée : rien d'avance ; le nombre dit tout de suite l'effet de chaque case. */
  let sharingKey = '';
  function showSharing() {
    const library = getLibrary();
    const mine = ownsLibrary(library);
    const choice = getSharing();
    const items = getItems();
    const error = getCircleError();
    const counts = Object.fromEntries(Object.keys(SALLES).map((salle) => [salle, items.filter((item) => item.possession === 'possede' && salleOf(item.type) === salle).length]));
    const wished = items.filter(({ possession }) => possession === 'wishlist').length;
    const hidden = items.filter(({ horsCercle }) => horsCercle).length;
    const total = items.filter((item) => friendVolume(item, choice)).length;
    const key = JSON.stringify([library?.id, mine, choice, counts, wished, hidden, total, error, getCircle().amis.length]);
    if (key === sharingKey) return;
    sharingKey = key;
    const focused = document.activeElement?.id;
    if (!mine) {
      sharing.replaceChildren(el('p', { className: 'note' }, `« ${library?.nom ?? ''} » appartient à quelqu'un d'autre : affichez une de vos bibliothèques pour choisir ce qu'elle montre.`));
      return;
    }
    const check = (id, label, count, checked, change) => (count || checked ? el('p', { className: 'check' },
      el('input', { type: 'checkbox', id, checked, onchange: ({ target }) => act(() => saveSharing(change(target.checked))) }), el('label', { htmlFor: id }, label, ' ', el('span', { className: 'note' }, count.toLocaleString('fr')))) : '');
    sharing.replaceChildren(el('p', {}, `Rayons de « ${library.nom} » visibles de tout votre cercle :`),
      ...Object.entries(SALLES).map(([salle, label]) => check(`share-${salle}`, label, counts[salle], choice.salles.includes(salle), (on) => ({ ...choice, salles: on ? [...choice.salles, salle] : choice.salles.filter((other) => other !== salle) }))),
      check('share-envies', 'Ma wishlist', wished, choice.envies, (on) => ({ ...choice, envies: on })),
      el('p', { role: 'status' }, sharesNothing(choice) ? 'Vous ne montrez rien.' : `${countOf(total, 'volume')} ${total > 1 ? 'seront montrés' : 'sera montré'}${hidden ? `, ${countOf(hidden, 'volume retiré', 'volumes retirés')} un à un` : ''}.${getCircle().amis.length ? '' : ' Personne ne les voit tant que votre cercle est vide.'}`),
      error ? el('p', { role: 'alert' }, error) : '',
      el('p', { className: 'note' }, 'Vos ami·es voient le titre, les auteurices, l\'éditeur, l\'année, le genre, la couverture et si le volume est prêté. Jamais les prix, la valeur, vos notes, vos lectures, l\'emplacement ni le nom de la personne qui emprunte. Un volume se retire du cercle depuis sa fiche. Ce qu\'un·e ami·e a déjà vu ne peut pas être repris.'));
    if (focused) document.getElementById(focused)?.focus();
  }

  root.replaceChildren(el('div', { className: 'circle-page' }, el('h1', {}, 'Cercle'),
    circleOpen() ? '' : el('p', { className: 'circle-closed' }, 'Le cercle n\'est pas encore ouvert : les règles Firebase version 8 sont à publier, ou cet appareil n\'a pas encore joint le serveur.'),
    people, form, status, el('h2', {}, 'Ce que je montre'), sharing));
  let wasOpen = circleOpen();
  const render = () => {
    if (wasOpen !== circleOpen()) {
      wasOpen = circleOpen();
      root.querySelector('.circle-closed')?.remove();
    }
    showPeople();
    showSharing();
    form.hidden = !circleOpen();
  };
  render();
  return subscribe(render);
}

/** Les rayons d'un ami : recherche, volumes par catégorie, demande d'emprunt sur place. */
function renderFriend(root, uid) {
  let query = '';
  let genre = null; // S98 : île jumelle choisie, { id, nom } : ses rayons réduits à ce genre
  let openId = null; // demande en cours de rédaction
  let all = false;
  const search = el('input', { type: 'search', id: 'friend-search', placeholder: 'Titre, auteurice, gamme', 'aria-label': 'Chercher dans ses rayons', oninput: () => { query = search.value; all = false; renderVolumes(); } });
  const head = el('div');
  const list = el('div');
  const status = el('p', { role: 'status', className: 'note' });
  const act = async (action) => {
    status.textContent = '';
    try {
      status.textContent = (await action()) ?? '';
    } catch (error) {
      status.textContent = error.message;
    }
  };
  const friend = () => getCircle().amis.find((one) => one.uid === uid);
  const volumes = () => getFriendCatalogues().filter(({ de }) => de === uid).flatMap((catalogue) => catalogue.volumes.map((volume) => ({ ...volume, bibliotheque: catalogue.bibliotheque })));

  function renderHead() {
    const who = friend();
    if (!who) {
      head.replaceChildren(el('h1', {}, 'Cercle'), el('p', {}, 'Cette personne n\'est plus dans votre cercle.'));
      return;
    }
    const catalogues = getFriendCatalogues().filter(({ de }) => de === uid);
    const count = catalogues.reduce((sum, catalogue) => sum + catalogue.volumes.length, 0);
    head.replaceChildren(el('div', { className: 'friend-head' }, bookplate(who.profil),
      el('div', {}, el('h1', {}, who.profil.nom),
        el('p', {}, count ? `${countOf(count, 'volume montré', 'volumes montrés')}, à jour du ${formatDay(catalogues.map(({ publie }) => publie).sort().at(-1))}.` : `${who.profil.nom} ne montre rien pour l'instant.`),
        el('button', { type: 'button', className: 'link', onclick: async ({ currentTarget: from }) => {
          if (!await ask(`Retirer ${who.profil.nom} de votre cercle ?`, { from, yes: 'Retirer', note: 'Chaque personne cessera aussitôt de voir ce que l\'autre montre.' })) return;
          act(async () => {
            await removeFriend(who);
            location.hash = '#/cercle';
          });
        } }, 'Retirer du cercle'))));
  }

  function requestTools(volume, item) {
    if (volume.voulu) return el('span', { className: 'note' }, 'Dans sa wishlist');
    if (volume.fichier) return el('span', { className: 'note' }, 'Fichier : ne se prête pas');
    const request = getMyRequest(volume.id, volume.bibliotheque);
    if (request) {
      const next = { demande: ['Retirer', () => cancelRequest(request)], plus_tard: ['Retirer', () => cancelRequest(request)], prete: ['Je l\'ai rendu', () => setRequestState(request, 'rend')], rend: ['Je l\'ai encore', () => setRequestState(request, 'prete')] }[request.etat];
      return el('div', {}, el('p', { className: 'note' }, requestText(request, friend()?.profil.nom ?? '', formatDay(localDay(request.cree)))),
        next ? el('button', { type: 'button', className: 'link', onclick: () => act(next[1]) }, next[0]) : '');
    }
    if (!requestsOpen(volume.bibliotheque)) return volume.prete ? el('span', { className: 'note' }, 'Prêté en ce moment') : '';
    if (openId !== volume.id) {
      return el('div', {}, volume.prete ? el('p', { className: 'note' }, 'Prêté en ce moment.') : '',
        el('button', { type: 'button', className: 'link', 'aria-label': `Demander à emprunter ${titleOf(volume)}`, onclick: () => { openId = volume.id; renderVolumes(); document.getElementById('friend-word')?.focus(); } }, 'Demander à l\'emprunter'));
    }
    const word = el('input', { id: 'friend-word', maxLength: 300, autocomplete: 'off', 'aria-label': 'Un mot (facultatif)', placeholder: 'Un mot (facultatif)' });
    return el('form', { className: 'friend-ask', onsubmit: (event) => {
      event.preventDefault();
      openId = null;
      act(async () => { askToBorrow(item, { mot: word.value }, volume.bibliotheque).catch((error) => { status.textContent = error.message; }); });
    } }, word, el('button', { className: 'primary' }, 'Demander'), el('button', { type: 'button', className: 'link', onclick: () => { openId = null; renderVolumes(); } }, 'Annuler'));
  }

  // S97 : nos îles communes — genre à genre, puis ce qu'il a et que l'on n'a pas, dans ses îles à soi.
  const common = el('section', { className: 'common-isles', 'aria-labelledby': 'common-isles-title' });
  const ISLES_SHOWN = 12;
  const size = (count) => (count ? Math.min(64, Math.round(14 + 10 * Math.sqrt(count))) : 0);
  function renderCommon() {
    const who = friend();
    const theirs = volumes().filter(({ voulu }) => !voulu);
    if (!who || !theirs.length) {
      common.replaceChildren();
      common.hidden = true;
      return;
    }
    common.hidden = false;
    const name = who.profil.nom;
    const mine = getItems().filter(({ possession }) => possession === 'possede');
    const wished = getItems().filter(({ possession }) => possession === 'wishlist');
    const isles = commonIsles(mine, theirs);
    const twin = ({ id, nom, moi, ami }) => {
      const label = `${nom} : ${moi ? countOf(moi, 'volume') : 'rien'} chez vous, ${ami ? countOf(ami, 'volume') : 'rien'} chez ${name}`;
      const disc = (side, count) => {
        const node = el('span', { className: `twin-disc is-${side}` });
        node.style.setProperty('--d', `${size(count)}px`);
        return count ? node : '';
      };
      const face = [el('span', { className: 'twin-discs', 'aria-hidden': 'true' }, disc('moi', moi), disc('ami', ami)),
        el('span', { className: 'twin-name', 'aria-hidden': 'true' }, nom),
        el('span', { className: 'twin-counts', 'aria-hidden': 'true' }, `${moi || '—'} · ${ami || '—'}`)];
      const className = `twin-isle${moi && ami ? ' is-shared' : ''}`;
      // S98 : une île où l'ami a quelque chose se touche : ses rayons, plus bas, ne montrent plus que ce genre.
      if (!ami) return el('li', {}, el('span', { className, role: 'img', 'aria-label': label, title: label }, ...face));
      const pressed = genre?.id === id;
      return el('li', {}, el('button', {
        type: 'button', className, 'data-genre': id, 'aria-pressed': String(pressed), 'aria-label': label,
        title: pressed ? 'Montrer tous ses volumes' : `Montrer ses volumes : ${nom}`,
        onclick: () => chooseGenre(pressed ? null : { id, nom }),
      }, ...face));
    };
    const found = fromTheirShelves(mine, theirs, { wished });
    const envies = found.filter(({ sorte }) => sorte === 'envie');
    const suggestions = found.filter(({ sorte }) => sorte !== 'envie');
    const colorOf = createColorLookup(theirs.map(asItem));
    const entry = ({ volume, raison }) => {
      const item = asItem(volume);
      return el('li', { 'data-salle': salleOf(item.type) }, coverImage(item, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(item)), spineTitle(item), item.meta.tome),
        el('div', {}, el('h3', {}, titleOf(volume)), el('p', { className: 'note' }, raison), requestTools(volume, item)));
    };
    common.replaceChildren(
      el('h2', { id: 'common-isles-title' }, 'Nos îles communes'),
      envies.length ? el('h3', {}, `Ce que vous cherchez, chez ${name}`) : '',
      envies.length ? el('ul', { className: 'friend-volumes' }, ...envies.map(entry)) : '',
      el('p', {}, commonSentence(isles, name)),
      isles.length ? el('p', { className: 'note twin-legend', 'aria-hidden': 'true' }, el('span', { className: 'twin-key is-moi' }), ' vous ', el('span', { className: 'twin-key is-ami' }), ` ${name}`) : '',
      isles.some(({ ami }) => ami) ? el('p', { className: 'note' }, `Touchez une île pour ne voir que ses volumes de ce genre.`) : '',
      isles.length ? el('ul', { className: 'twin-isles' }, ...isles.slice(0, ISLES_SHOWN).map(twin)) : '',
      isles.length > ISLES_SHOWN ? el('p', { className: 'note' }, `Et ${countOf(isles.length - ISLES_SHOWN, 'autre île', 'autres îles')}, plus petites.`) : '',
      suggestions.length ? el('h3', {}, `Chez ${name}, dans vos îles`) : '',
      suggestions.length ? el('ul', { className: 'friend-volumes' }, ...suggestions.map(entry))
        : (isles.some(({ moi, ami }) => moi && ami) ? el('p', { className: 'note' }, `Dans vos îles, ${name} n'a rien que vous n'ayez déjà.`) : ''));
  }

  /** S98 : choisir une île jumelle (ou null) ; le choix reste pressé, le titre du filtre reçoit le focus. */
  function chooseGenre(next) {
    const before = genre?.id;
    genre = next;
    all = false;
    renderVolumes();
    if (genre) document.getElementById('friend-genre')?.focus();
    else if (before != null) common.querySelector(`.twin-isle[data-genre="${CSS.escape(before)}"]`)?.focus();
  }

  function renderVolumes() {
    renderCommon();
    const everything = volumes();
    search.hidden = everything.length < 8;
    const inGenre = genre ? everything.filter((volume) => genreKey(volume.genre) === genre.id) : everything;
    const found = searchVolumes(inGenre, query);
    const shown = all ? found : found.slice(0, SHOWN);
    const colorOf = createColorLookup(everything.map(asItem));
    const groups = new Map();
    for (const volume of shown) {
      const item = asItem(volume);
      const { plural, rank } = categoryOf(item);
      const name = volume.voulu ? 'Sa wishlist' : plural;
      groups.set(name, { rank: volume.voulu ? 1e6 : rank, entries: [...(groups.get(name)?.entries ?? []), { volume, item }] });
    }
    const filter = genre ? el('div', { className: 'friend-genre' },
      el('h2', { id: 'friend-genre', tabIndex: -1 }, `${genre.nom} chez ${friend()?.profil.nom ?? ''} (${inGenre.length})`),
      el('button', { type: 'button', className: 'link', onclick: () => chooseGenre(null) }, 'Montrer tous ses volumes')) : '';
    list.replaceChildren(filter, ...[...groups].sort((a, b) => a[1].rank - b[1].rank).map(([name, { entries }]) => el('section', {}, el('h2', {}, name),
      el('ul', { className: 'friend-volumes' }, ...entries.map(({ volume, item }) => el('li', { 'data-salle': salleOf(item.type) }, coverImage(item, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(item)), spineTitle(item), item.meta.tome),
        el('div', {}, el('h3', {}, titleOf(volume)), el('p', { className: 'note' }, [volume.auteurs?.join(', '), volume.gamme, [volume.editeur, volume.annee].filter(Boolean).join(', ')].filter(Boolean).join(' · ')), requestTools(volume, item))))))),
    inGenre.length && !found.length ? el('p', {}, `Rien pour « ${query} » dans ses rayons${genre ? ` (${genre.nom})` : ''}.`) : '',
    found.length > shown.length ? el('div', { className: 'actions' }, el('button', { type: 'button', onclick: () => { all = true; renderVolumes(); } }, `Montrer les ${countOf(found.length - shown.length, 'autre volume', 'autres volumes')}`)) : '');
  }

  root.replaceChildren(el('div', { className: 'circle-page' }, el('p', { className: 'range-back' }, el('a', { href: '#/cercle' }, icon('previous'), 'Mon cercle')), head, common, search, status, list));
  let shownKey = '';
  const render = () => {
    const key = JSON.stringify([getItems().length, getItems().filter(({ possession }) => possession === 'wishlist').length, friend()?.profil, volumes().map(({ id, bibliotheque }) => [getMyRequest(id, bibliotheque)?.etat, requestsOpen(bibliotheque)]), getFriendCatalogues().map(({ de, publie, volumes: list }) => [de, publie, list.length])]);
    if (key === shownKey) return;
    shownKey = key;
    renderHead();
    if (!document.activeElement?.closest?.('.friend-ask')) renderVolumes();
  };
  render();
  return subscribe(render);
}

/** « Dans votre cercle : Camille l'a. » (mode Vérifier) ; '' si personne ne l'a. */
export function circleNote(found) {
  if (!found.length) return '';
  return el('div', { className: 'circle-note' }, ...found.map(({ catalogue, volume }) => el('p', {}, exlibris({ nom: catalogue.nom, exlibris: catalogue.exlibris }, 'is-small'), ' ',
    el('a', { href: friendHref(catalogue.de) }, `${catalogue.nom} l'a dans ses rayons`), volume.prete ? ', prêté en ce moment.' : '.')));
}
