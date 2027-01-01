// Formulaire de modification d'une fiche : champs, couverture (photo ou adresse), suppression.

import { parseArrival } from '../arrival.js';
import { localDay } from '../day.js';
import { MEDIA_FIELDS, comesFirst, editionLabel, endWord, fieldFits, genreHint, hasStyles, printedPriceHint, seriesLabel, styleHint, tomeLabel } from '../media.js';
import { periodText } from '../issues.js';
import { leatherFromCover } from '../cover-color.js';
import { rangeText } from '../games.js';
import { applyBulk } from '../bulk.js';
import { PAGE_FIELDS, applyEdit, knownUniverses, pageFormPlan, parseTags, seriesKey, seriesSiblings, withPageProvenance, withUniverse } from '../item-edit.js';
import { genreSuggestions, styleSuggestions } from '../genre.js';
import { knownPlaces, knownTags } from '../search.js';
import { photoToDataUrl } from '../photo.js';
import { ACTIVITY_LABELS, BOOK_FORM_LABELS, CATEGORIES, RAYON_LABELS, SUPPORTS_BY_RAYON, activityOfType, formOf, isMusicType, peopleLabel, publisherLabel, rayonOfType, resolveKind, statusChoicesFor, statusLabelsFor } from '../catalog.js';
import { POSSESSION_LABELS, SUPPORT_LABELS, validateItem } from '../schema.js';
import { deletePhoto, getItems, getLibrary, getPhoto, getUser, saveItem, savePhoto } from '../store.js';
import { sharesLibrary } from '../family.js';
import { BORROW_DAYS, DEFAULT_LENDER, addDays, knownLenders } from '../borrow.js';
import { SOURCE_LABELS, activeSources, currentKeys } from '../sources/index.js';
import { getRelay } from '../keys.js';
import { coversOfVolume, isDrawn } from '../sources/bedetheque-series.js';
import { SITE_LABELS, fromClip, fromUrl as fromProductPage, isKnownPage } from '../sources/productpage.js';
import { canReadClipboard, clipFromClipboard, isClip, parseClip } from '../pageclip.js';
import { capitalize, countOf } from '../words.js';
import { ROLE_WORDS, othersText } from '../roles.js';
import { el } from './dom.js';
import { departureForm } from './departure-form.js';
import { deleteWithUndo } from './undo.js';
import { HANDS_MAX, HAND_LINKS, HAND_NAME_MAX, withHands } from '../hands.js';
import { ownNotes, resumeOf } from '../summary.js';

let formCount = 0; // identifiants uniques si plusieurs formulaires coexistent

const today = () => localDay();

function textField(prefix, name, label, value, props = {}, ...more) {
  const id = `${prefix}-${name}`;
  const tag = props.multiline ? 'textarea' : 'input';
  const { multiline, hint, ...rest } = props;
  return el('div', { className: 'field' },
    el('label', { htmlFor: id }, label),
    el(tag, { id, name, value: value ?? '', autocomplete: 'off', ...rest }),
    hint && el('p', { className: 'note' }, hint), ...more);
}

/**
 * Ex-libris (S91) : offert, acheté d'occasion, hérité — par qui, quand, tout facultatif. Nomme des tiers : jamais montré
 * hors de la bibliothèque (vitrines, florilèges et cercle ne recopient que des champs nommés).
 */
function handsFields(prefix, item) {
  let made = 0;
  const list = el('div', { className: 'hand-rows' });
  const add = el('button', { type: 'button', className: 'link' }, 'Ajouter une mention');
  const sync = () => { add.hidden = list.children.length >= HANDS_MAX; };
  const row = ({ lien = 'offert', nom = '', date = '' } = {}) => {
    const n = (made += 1);
    const id = (name) => `${prefix}-hand-${name}-${n}`;
    const node = el('div', { className: 'hand-row' },
      el('label', { htmlFor: id('lien'), className: 'visually-hidden' }, 'Comment'),
      el('select', { id: id('lien'), name: 'mainLien' }, ...Object.entries(HAND_LINKS).map(([value, label]) => el('option', { value, selected: value === lien }, label))),
      el('label', { htmlFor: id('nom'), className: 'visually-hidden' }, 'Par qui, ou où'),
      el('input', { id: id('nom'), name: 'mainNom', value: nom, maxLength: HAND_NAME_MAX, autocomplete: 'off', placeholder: 'Par qui, ou où' }),
      el('label', { htmlFor: id('date'), className: 'visually-hidden' }, 'Quand'),
      el('input', { id: id('date'), name: 'mainDate', type: 'date', value: date, max: localDay() }),
      el('button', { type: 'button', className: 'link', 'aria-label': 'Retirer cette mention', onclick: () => { node.remove(); sync(); add.focus(); } }, 'Retirer'));
    return node;
  };
  for (const hand of item.mains ?? []) list.append(row(hand));
  add.addEventListener('click', () => { list.append(row()); sync(); list.lastElementChild.querySelector('select').focus(); });
  sync();
  return el('fieldset', { className: 'hands-fields' }, el('legend', {}, 'Ex-libris'),
    el('p', { className: 'note' }, 'Ex-dono (volume offert), acheté d\'occasion, hérité : seulement si vous voulez le garder. Jamais montré hors de la bibliothèque.'),
    list, add);
}

/** Emprunt à une médiathèque (S29) : lieu et dates ; visible quand la possession est « Emprunté ». */
function borrowFields(prefix, item) {
  const borrowed = item.emprunt ?? {};
  const today = localDay();
  const start = borrowed.depuis ?? today;
  return el('fieldset', { className: 'borrow', hidden: item.possession !== 'emprunte' }, el('legend', {}, 'Emprunt'),
    el('div', { className: 'edit-grid' },
      textField(prefix, 'empruntLieu', 'Emprunté à', borrowed.lieu ?? knownLenders(getItems())[0] ?? DEFAULT_LENDER, { list: `${prefix}-lenders` }),
      textField(prefix, 'empruntDepuis', 'Le', start, { type: 'date', max: today }),
      textField(prefix, 'empruntRetour', 'À rendre le', borrowed.retour ?? addDays(start, BORROW_DAYS), { type: 'date' }),
      textField(prefix, 'empruntRendu', 'Rendu le', borrowed.rendu, { type: 'date', max: today, hint: 'Vide : encore chez vous.' })),
    el('datalist', { id: `${prefix}-lenders` }, ...knownLenders(getItems()).map((value) => el('option', { value }))));
}

/** Genre (S22) : saisie libre, genres déjà utilisés et propositions en liste ; styles, à saisir ou à toucher (S118). */
function genreField(prefix, item, toSeries) {
  const listId = `${prefix}-genres`;
  return el('div', { className: 'edit-grid' },
    selectField(prefix, 'forme', 'Forme', Object.fromEntries(BOOK_FORM_LABELS.map((label) => [label, label])), item.meta.forme, { empty: 'D\'après le genre' }), // S122
    textField(prefix, 'genre', 'Genre', item.meta.genre, {
      list: listId, hint: genreHint(item.type),
    }),
    el('datalist', { id: listId }, ...genreSuggestions(getItems(), item.type).map((value) => el('option', { value }))),
    textField(prefix, 'styles', 'Styles', item.meta.styles?.join(', '), { hint: styleHint(item.type) }),
    el('div', { className: 'style-picks', role: 'group', 'aria-label': 'Styles proposés' }), toSeries);
}

/** Styles proposés, à toucher : remplis d'après la catégorie, cochés d'après la case. */
function fillStylePicks(form, type) {
  const input = form.elements.styles;
  const box = form.querySelector('.style-picks');
  const key = (style) => style.toLocaleLowerCase('fr');
  const chosen = () => parseTags(input.value);
  const show = () => { for (const button of box.children) button.setAttribute('aria-pressed', String(chosen().some((style) => key(style) === key(button.textContent)))); };
  box.replaceChildren(...styleSuggestions(getItems(), type).slice(0, 12).map((style) => el('button', { type: 'button', onclick: () => {
    const kept = chosen().filter((other) => key(other) !== key(style));
    input.value = (kept.length === chosen().length ? [...kept, style] : kept).join(', ');
    show();
  } }, style)));
  box.hidden = !box.children.length;
  input.oninput = show;
  show();
}

function selectField(prefix, name, label, labels, value, { empty } = {}) {
  const id = `${prefix}-${name}`;
  return el('div', { className: 'field' },
    el('label', { htmlFor: id }, label),
    el('select', { id, name },
      empty && el('option', { value: '' }, empty),
      ...Object.entries(labels).map(([key, text]) => el('option', { value: key, selected: key === value }, text))));
}

/** Catégorie (S27) : rangée par rayon (Livres, Musique, Films, Ludothèque). */
function categoryField(prefix, type) {
  const id = `${prefix}-type`;
  return el('div', { className: 'field' },
    el('label', { htmlFor: id }, 'Catégorie'),
    el('select', { id, name: 'type' },
      ...Object.entries(RAYON_LABELS).map(([rayon, label]) => el('optgroup', { label },
        ...Object.entries(CATEGORIES).filter(([, category]) => category.rayon === rayon)
          .map(([key, category]) => el('option', { value: key, selected: key === type }, category.label))))));
}

/** Cases des supports du rayon, plus ceux déjà cochés ailleurs ; aucun coché → celui du rayon par défaut. */
function supportChecks(prefix, type, checked) {
  const offered = SUPPORTS_BY_RAYON[rayonOfType(type)];
  const kept = checked.filter((value) => SUPPORT_LABELS[value]);
  const chosen = kept.length ? kept : resolveKind(type).supports;
  return [...new Set([...offered, ...kept])].map((value) => {
    const id = `${prefix}-support-${value}`;
    return el('span', { className: 'check' },
      el('input', { type: 'checkbox', id, name: 'supports', value, checked: chosen.includes(value) }),
      el('label', { htmlFor: id }, SUPPORT_LABELS[value]));
  });
}

function supportsField(prefix, item) {
  return el('fieldset', { className: 'field checks supports' }, el('legend', {}, 'Supports'), ...supportChecks(prefix, item.type, item.supports));
}

/** Remplace le contenu de root par le formulaire ; onDone(item) revient à la fiche, onDeleted() la ferme. */
export function renderEditForm(root, item, { onDone, onDeleted }) {
  const prefix = `edit${(formCount += 1)}`;
  const { meta, ids, manuel } = item;
  const statuses = statusLabelsFor(item); // S27 : à lire, à voir, à jouer ; rien pour la musique
  // Couverture : 'keep' (inchangée), une data URL (nouvelle photo) ou 'remove'.
  let photoChange = 'keep';

  const preview = el('img', { className: 'cover cover-preview', alt: 'Couverture actuelle', hidden: true });
  const showPreview = (src) => {
    preview.hidden = !src;
    if (src) preview.src = src;
  };
  // Image que son site ne sert plus, ou pas d'ici : pas d'icône cassée, et la suivante proposée est retenue d'office.
  let broken = false;
  preview.addEventListener('error', () => { broken = true; preview.hidden = true; });
  preview.addEventListener('load', () => { broken = false; });
  if (manuel?.photoCouverture) getPhoto(item.id).then((src) => photoChange === 'keep' && showPreview(src));
  else showPreview(meta.couvertureUrl);

  const photoInput = el('input', { type: 'file', id: `${prefix}-photo`, accept: 'image/*', className: 'visually-hidden' });
  const removePhoto = el('button', { type: 'button', hidden: !manuel?.photoCouverture }, 'Retirer la photo');
  const coverStatus = el('p', { className: 'note', role: 'status' });
  const searchQuery = [meta.titre, meta.auteurs?.[0], meta.editeur, 'couverture'].filter(Boolean).join(' ');

  photoInput.addEventListener('change', async () => {
    const [file] = photoInput.files;
    photoInput.value = '';
    if (!file) return;
    coverStatus.textContent = 'Préparation de la photo…';
    try {
      photoChange = await photoToDataUrl(file);
      showPreview(photoChange);
      removePhoto.hidden = false;
      summarize();
      coverStatus.textContent = `Photo prête (${Math.round(photoChange.length / 1024)} Ko), enregistrée avec la fiche.`;
    } catch (error) {
      coverStatus.textContent = error.message;
    }
  });
  removePhoto.addEventListener('click', () => {
    photoChange = 'remove';
    removePhoto.hidden = true;
    showPreview(form.elements.couvertureUrl.value.trim());
    coverStatus.textContent = 'La photo sera retirée à l\'enregistrement.';
    summarize();
  });

  // Couvertures proposées : sources interrogées par l'ISBN, page déjà connue de la fiche (relue par le relais),
  // ou page dont l'utilisateur colle l'adresse (GRoG, Black Book, Philibert).
  const relay = getRelay();
  let pageImport = null; // { source, fields } de la dernière page lue (S34)
  const found = el('div', { className: 'cover-choices' });
  const offerCovers = (covers) => found.replaceChildren(...choicesOf(covers));
  const choicesOf = (covers) => covers.map(([src, { source, title }]) => el('button', {
    type: 'button',
    className: 'cover-choice',
    'aria-label': `Choisir la couverture de ${SOURCE_LABELS[source] ?? source} (« ${title} »)`,
    title: title ?? '',
    onclick: () => {
      if (src.startsWith('data:')) { // jointe par le favori « Copier la fiche »
        usePhoto(src);
        return;
      }
      form.elements.couvertureUrl.value = src;
      if (photoChange === 'keep' && !manuel?.photoCouverture) showPreview(src);
      coverStatus.textContent = `Couverture de ${SOURCE_LABELS[source] ?? source} retenue, enregistrée avec la fiche.`;
    },
  }, el('img', { src, alt: '' }), el('span', {}, SOURCE_LABELS[source] ?? source), el('small', {}, title ?? '')));
  function usePhoto(src) {
    photoChange = src;
    showPreview(src);
    removePhoto.hidden = false;
    summarize();
    coverStatus.textContent = 'Couverture de la fiche copiée retenue, enregistrée avec la fiche.';
  }
  /** Candidats → [[adresse de l'image, { source, title }]], sans doublon d'image. */
  const coversOf = (candidates) => [...new Map(candidates
    .filter(({ fields }) => fields.meta?.couvertureUrl)
    .map(({ source, fields }) => [fields.meta.couvertureUrl, { source, title: fields.meta.titre }])).entries()];

  const knownPage = ids?.pageUrl && relay && isKnownPage(ids.pageUrl) ? ids.pageUrl : null;
  // S177 : une BD, un comics ou un manga se cherche aussi à la Bédéthèque, par sa série ; sa page d'album, si la fiche la garde, suffit.
  const askSeries = Boolean(relay) && isDrawn({ type: item.type }) && !(knownPage && new URL(knownPage).hostname === 'www.bedetheque.com');
  const findCovers = el('button', { type: 'button', hidden: !ids?.isbn && !knownPage && !askSeries }, 'Chercher une couverture');
  findCovers.addEventListener('click', async () => {
    const isbn = form.elements.isbn.value.trim() || ids?.isbn;
    findCovers.disabled = true;
    coverStatus.textContent = 'Recherche dans les sources…';
    found.replaceChildren();
    const keys = currentKeys();
    const lookups = isbn ? activeSources(keys).map((source) => source.lookupByCode(isbn, keys)) : [];
    if (knownPage) lookups.push(fromProductPage(knownPage, relay));
    const outcomes = await Promise.allSettled(lookups);
    const covers = coversOf(outcomes.flatMap((outcome) => outcome.value ?? []));
    offerCovers(covers);
    const count = (list) => `${countOf(list.length, 'couverture trouvée', 'couvertures trouvées')} : choisissez-en une.`;
    let refusal = '';
    if (askSeries) { // plus lente (plusieurs pages) : les autres se choisissent déjà
      const waiting = `${covers.length ? count(covers) : ''} La Bédéthèque est interrogée…`.trim();
      coverStatus.textContent = waiting;
      try {
        const value = (name) => form.elements[name]?.value?.trim();
        const asked = { ...item, ids: { ...ids, isbn }, meta: { ...meta, titre: value('titre') || meta.titre, serie: value('serie') ?? meta.serie, tome: value('tome') ?? meta.tome } };
        const more = coversOf(await coversOfVolume(asked, relay, { pause: () => new Promise((resolve) => { setTimeout(resolve, 2000); }) })).filter(([src]) => !covers.some(([known]) => known === src));
        covers.push(...more);
        found.append(...choicesOf(more));
      } catch (error) {
        refusal = ` ${error.message}.`;
      }
      if (coverStatus.textContent !== waiting) { // une couverture a été choisie entre-temps : on ne l'efface pas
        findCovers.disabled = false;
        return;
      }
    }
    findCovers.disabled = false;
    const keyHint = keys.googlebooks ? '' : ' Une clé Google Books (Menu → Avancé) élargit la recherche.';
    coverStatus.textContent = (covers.length ? count(covers) : `Aucune couverture trouvée : collez l'adresse d'une page, prenez une photo ou collez l'adresse d'une image.${keyHint}`) + refusal;
  });

  const pageInput = el('input', {
    id: `${prefix}-page`, type: relay ? 'url' : 'text', inputMode: 'url', autocomplete: 'off',
    placeholder: relay ? 'https://www.legrog.org/jeux/… ou fiche copiée' : 'Fiche copiée par le favori',
  });
  const readPage = el('button', { type: 'button' }, 'Lire la page');
  const pageReport = el('div', { className: 'page-report', role: 'status' });
  const say = (...content) => pageReport.replaceChildren(...content.filter(Boolean));
  const short = (text) => (text.length > 80 ? `${text.slice(0, 79)}…` : text);
  const labelOf = (name) => (name === 'auteurs' ? peopleLabel(item) : PAGE_FIELDS[name]);
  // S34 : la page remplit la fiche (champs vides d'office, autres valeurs sur demande) ; la couverture reste à choisir.
  // S36 : fiche copiée par le favori « Copier la fiche » ; collée, seule son adresse s'affiche dans le champ.
  let pastedClip = null;
  // S36 (1.20.2) : presse-papiers lu directement (le clavier d'Android peut couper une fiche collée dans le champ).
  const pasteClip = canReadClipboard() ? el('button', { type: 'button', onclick: async () => {
    try {
      const text = await clipFromClipboard();
      pageInput.value = parseClip(text).url;
      pastedClip = { url: pageInput.value, text };
      readPage.click();
    } catch (error) {
      say(el('p', {}, error.message));
    }
  } }, 'Coller la fiche') : null;
  pageInput.addEventListener('paste', (event) => {
    const text = event.clipboardData?.getData('text') ?? '';
    if (!isClip(text)) return;
    event.preventDefault();
    try {
      pageInput.value = parseClip(text).url;
    } catch {
      pageInput.value = '';
    }
    pastedClip = { url: pageInput.value, text };
    readPage.click();
  });
  readPage.addEventListener('click', async () => {
    const url = pageInput.value.trim();
    if (!url) return pageInput.focus();
    const clip = isClip(url) ? url : pastedClip?.url === url ? pastedClip.text : null;
    if (!clip && !relay) {
      say(el('p', {}, 'Sans relais de lecture, collez la fiche copiée par le favori « Copier la fiche » (Menu → Avancé).'));
      return;
    }
    if (!clip && !isKnownPage(url)) {
      say(el('p', {}, 'Pages lisibles par le relais : GRoG, Black Book Éditions, Philibert, Bédéthèque (un album), SensCritique, Letterboxd. Pour un autre site, collez la fiche copiée par le favori « Copier la fiche ».'));
      return;
    }
    readPage.disabled = true;
    say(el('p', {}, clip ? 'Lecture de la fiche copiée…' : 'Lecture de la page…'));
    try {
      // S36 : une page non reconnue lève une erreur qui la décrit.
      const [page] = clip ? fromClip(clip) : await fromProductPage(url, relay);
      pageImport = page;
      const site = SITE_LABELS[page.source] ?? 'la page';
      const { fill, differ } = pageFormPlan(page.fields, (name) => form.elements[name]?.value);
      for (const [name, value] of fill) form.elements[name].value = value;
      fitFields(); // un champ que la page vient de remplir se voit
      // Catégorie (Philibert : rubrique « Jeux de rôle ») : proposée, jamais changée d'office.
      const type = page.fields.type && page.fields.type !== form.elements.type.value ? page.fields.type : null;
      const typeLabel = type ? CATEGORIES[resolveKind(type).type]?.label : null;
      const covers = page.photo ? [[page.photo, { source: page.source, title: page.fields.meta.titre }]] : coversOf([page]);
      offerCovers(covers);
      const taken = Boolean(page.photo) && photoChange === 'keep' && !manuel?.photoCouverture && (broken || !form.elements.couvertureUrl.value.trim());
      if (taken) usePhoto(page.photo);
      const takeAll = differ.length || type ? el('button', { type: 'button', onclick: () => {
        for (const [name, shown, value] of differ) form.elements[name].value = value;
        if (type) {
          form.elements.type.value = resolveKind(type).type;
          form.elements.type.dispatchEvent(new Event('change'));
        }
        fitFields();
        takeAll.disabled = true;
        takeAll.textContent = 'Valeurs de la page reprises : enregistrez pour les garder.';
      } }, 'Reprendre les valeurs de la page') : null;
      say(
        el('p', {}, fill.length
          ? `Repris de ${site} : ${fill.map(([name]) => (/^[A-Z]+$/.test(labelOf(name)) ? labelOf(name) : labelOf(name).toLowerCase())).join(', ')}.`
          : `${site} n'apporte rien aux champs vides.`),
        page.rappel ? el('p', { className: 'note' }, page.rappel) : null,
        covers.length ? el('p', { className: 'note' }, taken ? 'Sa couverture est retenue.' : 'Sa couverture est proposée plus bas : choisissez-la pour la retenir.') : null,
        differ.length || type ? el('ul', { className: 'page-differ' },
          ...(type ? [el('li', {}, `Catégorie : ${typeLabel}`)] : []),
          ...differ.map(([name, shown, value]) => el('li', {}, name === 'resume'
            ? `Résumé : celui de la page (${value.length.toLocaleString('fr')} caractères) remplacera celui de la fiche`
            : `${labelOf(name)} : « ${short(value)} » (fiche : « ${short(shown)} »)`))) : null,
        takeAll,
        el('p', { className: 'note' }, 'Rien n\'est enregistré avant « Enregistrer » ; la provenance garde le nom du site.'));
    } catch (error) {
      say(el('p', {}, error.message));
    } finally {
      readPage.disabled = false;
    }
  });
  // Entrée dans ce champ lit la page au lieu d'enregistrer toute la fiche.
  pageInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    readPage.click();
  });
  // S41 (D16) : aide repliée en bas de l'ouvrage ; le titre vient en premier.
  const pageField = el('details', { className: 'field page-field' },
    el('summary', {}, relay ? 'Remplir depuis une page ou une fiche copiée' : 'Remplir depuis une fiche copiée'),
    el('label', { htmlFor: pageInput.id, className: 'visually-hidden' }, relay ? 'Adresse d\'une page (GRoG, Black Book, Philibert) ou fiche copiée' : 'Fiche copiée'),
    el('div', { className: 'field-row' }, pageInput, readPage, pasteClip),
    el('p', { className: 'note' }, 'Sur la page de l\'ouvrage, cliquez sur le favori « Copier la fiche » (Menu → Avancé), puis collez ici.'),
    pageReport);

  // Univers : saisie libre, avec les univers déjà utilisés en suggestion ; application à la série d'un geste.
  const universes = knownUniverses(getItems());
  const universeList = el('datalist', { id: `${prefix}-universes` }, ...universes.map((value) => el('option', { value })));
  const siblings = seriesSiblings(getItems(), item);
  const seriesName = (meta.serie || meta.gamme || '').trim();
  const applyToSeries = el('input', { type: 'checkbox', id: `${prefix}-univers-serie`, name: 'universSerie' });
  // S118 : des styles saisis une fois pour toute la série ou la gamme.
  const stylesToSeries = el('input', { type: 'checkbox', id: `${prefix}-styles-serie`, name: 'stylesSerie' });
  const stylesField = siblings.length && hasStyles(item.type) ? el('div', { className: 'check' }, stylesToSeries, el('label', { htmlFor: stylesToSeries.id },
    siblings.length === 1 ? `Ajouter aussi ces styles à l'autre volume de « ${seriesName} »` : `Ajouter aussi ces styles aux ${siblings.length} autres volumes de « ${seriesName} »`)) : '';
  const universeInput = el('input', { id: `${prefix}-univers`, name: 'univers', value: item.univers?.valeur ?? '', autocomplete: 'off',
    placeholder: 'Disque-monde, Star Wars, Marvel…' });
  universeInput.setAttribute('list', universeList.id); // propriété en lecture seule : attribut
  const universeField = el('div', { className: 'field' },
    el('label', { htmlFor: `${prefix}-univers` }, 'Univers'),
    universeInput,
    universeList,
    el('p', { className: 'note' }, universes.length ? 'Les univers déjà utilisés sont proposés.' : 'Monde ou licence de l\'œuvre ; sert au rangement par univers.'),
    siblings.length ? el('div', { className: 'check' }, applyToSeries,
      el('label', { htmlFor: applyToSeries.id }, siblings.length === 1
        ? `Appliquer aussi à l'autre volume de « ${seriesName} »`
        : `Appliquer aussi aux ${siblings.length} autres volumes de « ${seriesName} »`)) : '');

  const tags = knownTags(getItems());
  const tagsHint = `Séparées par des virgules.${tags.length ? ` Déjà utilisées : ${tags.slice(0, 12).join(', ')}${tags.length > 12 ? '…' : ''}.` : ''}`;
  const status = el('p', { className: 'note', role: 'status' });
  const deleteButton = el('button', { type: 'button', className: 'danger' }, item.possession === 'possede' ? 'Supprimer une erreur' : 'Supprimer ce volume');
  // S143 : un volume possédé peut partir ; son histoire ne se supprime pas avec lui.
  const goneButton = item.possession === 'possede' ? el('button', { type: 'button', onclick: () => {
    const form = departureForm([item], { onDone: onDeleted, onCancel: () => { form.replaceWith(goneButton, deleteButton); goneButton.focus(); } });
    deleteButton.remove();
    goneButton.replaceWith(form);
    form.querySelector('select').focus();
  } }, 'Il est parti…') : '';
  // S34 : un emprunt rendu est la mémoire d'une lecture ; le Scanner s'en sert pour éviter un achat en double.
  const deleteNote = item.possession === 'emprunte' && item.emprunt?.rendu
    ? el('p', { className: 'note' }, 'Gardez plutôt cette fiche : rendue, elle rappelle, quand vous vérifiez un code, que vous avez déjà lu ce livre, même dans une autre édition.')
    : '';

  /**
   * S41 (revue design n° 4, D17-D18) : groupes repliables sans cadre ; l'ouvrage est ouvert, les autres fermés
   * avec un résumé de leurs valeurs (« Jeu de rôle · Possédé · Lu »).
   */
  const summaries = {};
  const group = (key, title, ...children) => {
    summaries[key] = el('span', { className: 'group-summary' });
    return el('details', { className: `edit-group edit-${key}`, open: key === 'ouvrage' },
      el('summary', {}, el('span', { className: 'group-title' }, title), summaries[key]),
      el('fieldset', {}, el('legend', { className: 'visually-hidden' }, title), ...children));
  };

  // S87 : une saga de films ou un disque de jeu vidéo peut avoir besoin d'un champ d'un autre média.
  // S196 : deux degrés. D'abord les champs vides de ce média, puis ceux des autres.
  let asked = 0;
  const workFields = () => [...form.querySelectorAll('.edit-ouvrage .edit-grid > .field')];
  const moreFields = el('button', { type: 'button', className: 'link more-fields', onclick: () => {
    const before = new Set(workFields().filter((field) => !field.hidden));
    asked += 1;
    fitFields();
    if (moreFields.hidden || asked === 1) workFields().find((field) => !field.hidden && !before.has(field))?.querySelector('input, textarea').focus();
  } });

  const dangerZone = el('div', { className: 'danger-zone' }, deleteNote, goneButton, deleteButton);
  const form = el('form', { className: 'edit-form', 'aria-label': `Modifier ${meta.titre}` },
    el('h2', {}, 'Modifier la fiche'),
    // S24 (U5) : dans une bibliothèque partagée, la fiche est commune ; statut, note et avis restent à part.
    sharesLibrary(getLibrary(), getUser()?.uid)
      ? el('p', { className: 'note' }, `Fiche commune : les modifications valent pour tous les membres de « ${getLibrary()?.nom ?? ''} ». Votre statut de lecture, votre note et votre avis restent à vous.`)
      : '',
    group('ouvrage', 'Ouvrage',
      el('div', { className: 'edit-grid' },
        textField(prefix, 'titre', 'Titre', meta.titre, { required: true }),
        textField(prefix, 'sousTitre', 'Sous-titre', meta.sousTitre),
        textField(prefix, 'titreOriginal', 'Titre original', meta.titreOriginal, { hint: 'Pour une traduction.' }), // S50
        textField(prefix, 'auteurs', peopleLabel(item), meta.auteurs?.join(', '), { hint: 'À séparer par des virgules.' }),
        textField(prefix, 'autres', 'Autres contributions', othersText(item), { hint: 'Avec leur rôle : « Jean Bonnefoy (traduction) ; … ».' }, // S131
          el('details', { className: 'note role-list' }, el('summary', {}, 'Rôles reconnus'), el('p', {}, `${ROLE_WORDS.join(', ')}.`))), // S183
        textField(prefix, 'serie', seriesLabel(item.type), meta.serie),
        textField(prefix, 'tome', tomeLabel(item.type), meta.tome),
        textField(prefix, 'parution', 'Parution', periodText(meta.parution), { placeholder: 'juin 2019' }), // S170
        textField(prefix, 'gamme', 'Gamme', meta.gamme),
        // S34, S35, S87 : tous les champs sont présents (pour une page lue) ; fitFields montre ceux du média, et ceux déjà remplis.
        textField(prefix, 'systeme', 'Système de jeu', meta.systeme, { placeholder: 'd20, Basic Role Playing, PbtA…' }),
        textField(prefix, 'typeOuvrage', 'Type d\'ouvrage', meta.typeOuvrage, { placeholder: 'Livre de base, supplément, scénario…' }),
        textField(prefix, 'joueurs', 'Joueureuses', rangeText(meta.joueursMin, meta.joueursMax), { placeholder: '2 à 4' }),
        textField(prefix, 'duree', 'Durée (min)', rangeText(meta.dureeMin, meta.dureeMax), { placeholder: '30 à 60, ou 1h' }),
        textField(prefix, 'ageMin', 'Âge minimum', meta.ageMin, { inputMode: 'numeric', placeholder: '10' }),
        textField(prefix, 'mecanismes', 'Mécanismes', meta.mecanismes?.join(', '), { placeholder: 'Cartes, placement…' }),
        textField(prefix, 'collection', 'Collection de l\'éditeur', meta.collection),
        textField(prefix, 'edition', editionLabel(item.type), meta.edition),
        textField(prefix, 'editeur', publisherLabel(item), meta.editeur),
        textField(prefix, 'annee', 'Année', meta.annee, { inputMode: 'numeric' }),
        textField(prefix, 'pages', 'Pages', meta.pages, { inputMode: 'numeric' }),
        textField(prefix, 'prixInitial', `Prix d'origine (${meta.prixInitial?.devise ?? 'EUR'})`, meta.prixInitial?.montant, {
          inputMode: 'decimal', hint: printedPriceHint(item.type),
        }),
        textField(prefix, 'langue', 'Langue', meta.langue, { hint: 'Code à deux lettres : fr, en…' }),
        textField(prefix, 'isbn', 'ISBN', ids?.isbn, { inputMode: 'numeric' }),
        textField(prefix, 'ean', 'EAN', ids?.ean, { inputMode: 'numeric' }),
        textField(prefix, 'issn', 'ISSN', ids?.issn, { placeholder: '0243-1327' })),
      moreFields,
      pageField),
    group('classement', 'Classement',
      el('div', { className: 'edit-grid' },
        categoryField(prefix, item.type),
        selectField(prefix, 'possession', 'Possession', POSSESSION_LABELS, item.possession),
        ...(!statuses ? [] : [
          selectField(prefix, 'statut', ACTIVITY_LABELS[activityOfType(item.type)], statuses, item.lecture?.statut, { empty: 'Non renseigné' }),
          textField(prefix, 'debut', 'Commencé le', item.lecture?.debut, { type: 'date', max: today() }),
          textField(prefix, 'fin', `${capitalize(endWord(item.type, item.lecture?.statut))} le`, item.lecture?.fin, { type: 'date', max: today() }),
        ])),
      universeField,
      genreField(prefix, item, stylesField),
      supportsField(prefix, item),
      borrowFields(prefix, item)),
    group('couverture', 'Couverture',
      el('div', { className: 'edit-cover' },
        preview,
        el('div', {},
          el('div', { className: 'actions' },
            el('label', { htmlFor: `${prefix}-photo`, className: 'button' }, 'Photo de la couverture'),
            photoInput,
            removePhoto,
            findCovers),
          coverStatus,
          found)),
      textField(prefix, 'couvertureUrl', 'Ou adresse d\'une image', meta.couvertureUrl, {
        type: 'url', inputMode: 'url', placeholder: 'https://…', hint: 'Une photo, si elle existe, est affichée en priorité.',
      }),
      el('p', {}, el('a', {
        href: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(searchQuery)}`, target: '_blank', rel: 'noopener noreferrer',
      }, 'Chercher une image de couverture'), el('span', { className: 'note' }, ' (nouvel onglet ; copiez l\'adresse de l\'image)'))),
    group('exemplaire', 'Mon exemplaire',
      el('div', { className: 'edit-grid' },
        textField(prefix, 'etat', 'État', manuel?.etat, { placeholder: 'Très bon, bon, usé…' }),
        textField(prefix, 'prixPaye', 'Prix payé (€)', manuel?.prixPaye, { inputMode: 'decimal' }),
        textField(prefix, 'dateAchat', 'Date d\'achat', manuel?.dateAchat, { type: 'date', max: today() }),
        textField(prefix, 'arrivee', 'Arrivé', manuel?.arrivee, { placeholder: '2008, mars 2008, 12/03/2008', hint: 'S\'il n\'a pas été acheté, ou si le jour est oublié : l\'année suffit.' }), // S141
        textField(prefix, 'pdf', 'Lien du PDF (cloud)', item.pdf?.lien, { type: 'url', inputMode: 'url', placeholder: 'https://…' }),
        textField(prefix, 'emplacement', 'Emplacement', manuel?.emplacement, {
          placeholder: 'Salon, bibliothèque 2, étagère haute…', list: `${prefix}-places`,
        }),
        textField(prefix, 'etiquettes', 'Étiquettes', item.etiquettes?.join(', '), {
          placeholder: 'à vendre, Noël…', hint: tagsHint,
        })),
      el('datalist', { id: `${prefix}-places` }, ...knownPlaces(getItems()).map((value) => el('option', { value }))),
      textField(prefix, 'notes', 'Notes', ownNotes(item), { multiline: true, rows: 3 }),
      textField(prefix, 'resume', 'Résumé', resumeOf(item), { multiline: true, rows: 3, hint: 'Le texte de l\'éditeur ou du catalogue.' }),
      handsFields(prefix, item)),
    el('div', { className: 'actions save-bar' },
      el('button', { className: 'primary' }, 'Enregistrer'),
      el('button', { type: 'button', className: 'edit-cancel', onclick: () => onDone(item) }, 'Annuler')),
    status,
    dangerZone);

  // S29 : les champs de l'emprunt suivent la possession.
  form.elements.possession.addEventListener('change', () => {
    form.querySelector('fieldset.borrow').hidden = form.elements.possession.value !== 'emprunte';
  });

  // S27 : changer de catégorie propose les supports du nouveau rayon et les mots de son activité (vu, joué…).
  const labelField = (name, text) => { form.elements[name].closest('.field').querySelector('label').textContent = text; };
  const hintField = (name, text) => { form.elements[name].closest('.field').querySelector('.note').textContent = text; };
  /** S87 : les champs et les mots du média ; un champ étranger est caché, sauf s'il est rempli ou si tout est demandé. */
  function fitFields() {
    const type = form.elements.type.value;
    const filled = ({ value, defaultValue }) => Boolean(value || defaultValue); // un champ que l'on vient de vider reste là
    let foreign = 0;
    for (const name of MEDIA_FIELDS) {
      const control = form.elements[name];
      if (!control || (name === 'debut' && !statusLabelsFor({ type }))) continue;
      const fits = fieldFits(name, type) || filled(control) || asked > 1;
      control.closest('.field').hidden = !fits;
      if (!fits) foreign += 1;
    }
    let waiting = 0;
    for (const field of workFields()) {
      const control = field.querySelector('input, textarea');
      if (!MEDIA_FIELDS.includes(control.name)) field.hidden = false; // caché au passage d'avant, rempli ou demandé depuis
      if (field.hidden || asked || filled(control) || comesFirst(control.name, type)) continue;
      field.hidden = true;
      waiting += 1;
    }
    moreFields.textContent = waiting ? `Montrer ${countOf(waiting, 'autre champ', 'autres champs')}` : 'Montrer les champs des autres catégories';
    if (!waiting && !asked && foreign) asked = 1;
    moreFields.hidden = !waiting && !foreign;
    labelField('auteurs', peopleLabel({ type }));
    labelField('editeur', publisherLabel({ type }));
    labelField('edition', editionLabel(type));
    labelField('serie', seriesLabel(type)); // S170
    labelField('tome', tomeLabel(type));
    hintField('prixInitial', printedPriceHint(type));
    hintField('genre', genreHint(type));
    hintField('styles', styleHint(type));
    if (hasStyles(type)) fillStylePicks(form, type);
    else form.querySelector('.style-picks').hidden = true;
    if (!form.elements.statut) return;
    labelField('fin', `${capitalize(endWord(type, form.elements.statut.value))} le`);
    const choices = statusChoicesFor({ type, lecture: { statut: form.elements.statut.value } });
    for (const option of form.elements.statut.options) option.hidden = option.disabled = Boolean(option.value && choices && !Object.hasOwn(choices, option.value));
  }
  fitFields();
  // S122 : ce que donnerait le genre, écrit dans le choix « D'après le genre ».
  const showForm = () => {
    const { label } = formOf({ type: 'livre', meta: { genre: form.elements.genre.value } });
    form.elements.forme.options[0].textContent = `D'après le genre (${label === 'Livre' ? 'inconnue' : label})`;
  };
  showForm();
  form.elements.genre.addEventListener('input', showForm);
  form.elements.statut?.addEventListener('change', fitFields);
  form.elements.type.addEventListener('change', () => {
    const type = form.elements.type.value;
    const fieldset = form.querySelector('fieldset.supports');
    const offered = SUPPORTS_BY_RAYON[rayonOfType(type)];
    const checked = [...form.querySelectorAll('input[name=supports]:checked')].map(({ value }) => value).filter((value) => offered.includes(value));
    fieldset.replaceChildren(fieldset.querySelector('legend'), ...supportChecks(prefix, type, checked));
    const select = form.elements.statut;
    if (!select) { fitFields(); return; }
    const labels = statusLabelsFor({ type });
    for (const name of ['statut', 'debut', 'fin']) form.elements[name].closest('.field').hidden = !labels;
    fitFields();
    if (!labels) return;
    select.closest('.field').querySelector('label').textContent = ACTIVITY_LABELS[activityOfType(type)];
    for (const option of select.options) if (option.value) option.textContent = labels[option.value];
  });

  const chosen = (select) => (select?.value && !select.closest('[hidden]') ? select.selectedOptions[0]?.textContent : '');
  const filled = (...names) => names.map((name) => form.elements[name]?.value?.trim()).filter(Boolean);
  const summarize = () => {
    const f = form.elements;
    const supports = [...form.querySelectorAll('input[name=supports]:checked')].map((input) => SUPPORT_LABELS[input.value]);
    summaries.ouvrage.textContent = '';
    summaries.classement.textContent = [chosen(f.type), chosen(f.possession), chosen(f.statut), supports.join(', ')].filter(Boolean).join(' · ');
    summaries.couverture.textContent = photoChange === 'remove' ? 'Photo retirée'
      : photoChange !== 'keep' || item.manuel?.photoCouverture ? 'Photo' : f.couvertureUrl.value ? 'Image en ligne' : 'Aucune';
    const price = f.prixPaye.value.trim();
    summaries.exemplaire.textContent = [f.etat.value.trim(), price && `${price} €`, f.emplacement.value.trim(), ...filled('etiquettes')].filter(Boolean).join(' · ') || 'Rien de noté';
  };
  summarize();
  form.addEventListener('change', summarize);
  // Un champ invalide dans un groupe fermé : ouvrir le groupe pour que le navigateur puisse le montrer.
  form.addEventListener('invalid', (event) => {
    const details = event.target.closest('details:not([open])');
    if (details) details.open = true;
  }, true);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const values = Object.fromEntries([...data.entries()].filter(([name]) => !['supports', 'universSerie', 'stylesSerie', 'mainLien', 'mainNom', 'mainDate'].includes(name)));
    values.supports = data.getAll('supports');
    if (!values.supports.length) {
      status.textContent = 'Cochez au moins un support.';
      return;
    }
    try {
      const date = today();
      values.arrivee = parseArrival(values.arrivee, date) ?? '';
      let next = applyEdit(item, values, date);
      const [liens, noms, dates] = ['mainLien', 'mainNom', 'mainDate'].map((name) => data.getAll(name));
      next = withHands(next, liens.map((lien, rank) => ({ lien, nom: noms[rank], date: dates[rank] }))); // S91
      const handErrors = validateItem(next);
      if (handErrors.length) throw new Error(`Modification refusée : ${handErrors.join(', ')}.`);
      if (pageImport) next = withPageProvenance(next, pageImport, date);
      if (photoChange === 'remove') {
        next = { ...next, manuel: { ...next.manuel }, dos: { ...next.dos } };
        delete next.manuel.photoCouverture;
        delete next.dos.couleur;
        deletePhoto(item.id);
      } else if (photoChange !== 'keep') {
        const color = await leatherFromCover(photoChange);
        next = { ...next, manuel: { ...next.manuel, photoCouverture: date }, dos: { ...next.dos, ...(color && { couleur: color }) } };
        savePhoto(item.id, photoChange);
      }
      for (const section of ['manuel', 'dos']) if (next[section] && !Object.keys(next[section]).length) delete next[section];
      saveItem(next);
      // Même série (d'après la fiche enregistrée) : même univers.
      if (applyToSeries.checked && seriesKey(next)) {
        for (const sibling of seriesSiblings(getItems(), next)) {
          const updated = withUniverse(sibling, next.univers?.valeur);
          if (updated !== sibling) saveItem(updated);
        }
      }
      if (stylesToSeries.checked && seriesKey(next) && next.meta.styles?.length) {
        for (const { after } of applyBulk(seriesSiblings(getItems(), next), 'styleAdd', next.meta.styles.join(', '), date).changed) saveItem(after);
      }
      onDone(next);
    } catch (error) {
      status.textContent = error.message;
    }
  });

  // Suppression immédiate, annulable quelques secondes (S20) : plus de double confirmation.
  deleteButton.addEventListener('click', async () => {
    deleteButton.disabled = true;
    await deleteWithUndo(item);
    onDeleted();
  });

  root.replaceChildren(form);
  form.elements.titre.focus({ preventScroll: true });
  root.scrollTop = 0;
}
