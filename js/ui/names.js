// L'Index (S131) : « #/index » l'index alphabétique de la collection, comme à la fin d'un beau livre ; « #/index?sorte=…&nom=… » la page d'un
// nom, ce qu'il a fait volume après volume, dans l'ordre des années, et avec qui. Rien d'autre que ce que disent les fiches.

import { tomeText } from '../issues.js';
import { localDay } from '../day.js';
import { newAnthology } from '../anthology.js';
import { categoryOf } from '../catalog.js';
import { markManual } from '../item-edit.js';
import { KINDS, alphabet, gatherNames, nameHref, namePage, namesIndex, rolesText } from '../names.js';
import { printed } from '../media.js';
import { ROLES } from '../roles.js';
import { coverRatio, createColorLookup, describeItem, spineTitle } from '../spine.js';
import { applyRule, closePeople, pairKey, rulesOf, withRule, withoutRule } from '../spellings.js';
import { canEditLibrary, getItems, getLibrary, getUpkeep, newAnthologyId, putItems, saveAnthology, saveUpkeep, subscribe } from '../store.js';
import { salleOf, toCloth } from '../style.js';
import { isLeft, leaveAsIs } from '../upkeep.js';
import { capitalize, countOf, longestWord } from '../words.js';
import { queueCollectionSearch } from './collection.js';
import { volumeHref } from '../volume-link.js';
import { coverImage, plate } from './cover.js';
import { el, icon } from './dom.js';
import { factsBlock } from './facts.js';
import { personFacts, universeFacts } from '../sources/wikidatafacts.js';
import { rangeHref } from './range.js';
import { seriesHref } from './series-album.js';
import { offerUndo } from './undo.js';

const asked = () => new URLSearchParams(location.hash.split('?')[1] ?? '');
const SHORT = 60; // au-delà, l'index s'ouvre sur les noms portés par deux volumes au moins
const kept = { kind: 'personne', all: null, query: '' }; // gardé d'une visite à l'autre : on revient d'une page là où l'on en était
const STATUS = { wishlist: 'Wishlist', attendu: 'Attendu', emprunte: 'Emprunté' };

// ——— Le carnet d'écritures (S182) ———

const ruleText = ({ de, vers, collection }) => `« ${de} » s'écrit « ${vers} »${collection ? `, collection « ${collection} »` : ''}`;

/** Les noms retenus : les vôtres, puis ceux que l'application connaît ; chacun s'oublie ou s'arrête. */
function spellingBook(open, redraw) {
  const rules = rulesOf(getUpkeep());
  const row = (rule) => el('li', {}, el('span', {}, ruleText(rule), !rule.active ? el('span', { className: 'note' }, ' (arrêtée)') : ''),
    canEditLibrary() && getUpkeep() !== undefined ? el('button', { type: 'button', 'aria-label': `${!rule.active ? 'Reprendre' : rule.fournie ? 'Arrêter' : 'Oublier'} : ${ruleText(rule)}`, onclick: () => {
      const memory = getUpkeep();
      saveUpkeep(withoutRule(memory, rule.cle, localDay()));
      offerUndo(`${ruleText(rule)} : ${!rule.active ? 'reprise' : rule.fournie ? 'arrêtée' : 'oubliée'}.`, () => { saveUpkeep(memory ?? {}); redraw(); });
      redraw();
    } }, !rule.active ? 'Reprendre' : rule.fournie ? 'Arrêter' : 'Oublier') : '');
  const [mine, given] = [rules.filter(({ fournie }) => !fournie), rules.filter(({ fournie }) => fournie)];
  return el('details', { className: 'spelling-book', open }, el('summary', {}, `Carnet d'écritures (${rules.filter(({ active }) => active).length.toLocaleString('fr')})`),
    el('p', { className: 'note' }, 'Appliqué à chaque ajout, proposé dans la Collation pour les volumes déjà là. Pour y ajouter un nom, ouvrez sa page et choisissez « Écrire ce nom autrement ».'),
    mine.length ? el('ul', {}, ...mine.map(row)) : '',
    given.length ? el('h3', {}, 'Éditeurs déjà connus') : '', given.length ? el('ul', {}, ...given.map(row)) : '');
}

// ——— L'index ———

function renderIndex(root) {
  const field = el('input', { type: 'search', value: kept.query, placeholder: 'Un nom', 'aria-label': 'Chercher un nom', autocomplete: 'off' });
  const kinds = el('div', { className: 'choices segmented index-kinds', role: 'group', 'aria-label': 'Sorte de noms' });
  const line = el('p', { className: 'note index-line', role: 'status' });
  const letters = el('div', { className: 'index-letters', role: 'group', 'aria-label': 'Lettres' });
  const list = el('div', { className: 'index-columns' });
  const book = el('div');

  function draw() {
    const items = getItems();
    const total = alphabet(items, { kind: kept.kind }).flatMap(({ noms }) => noms).length;
    const wide = kept.all ?? total <= SHORT;
    const groups = alphabet(items, { kind: kept.kind, min: wide || kept.query ? 1 : 2, query: kept.query });
    const shown = groups.reduce((sum, { noms }) => sum + noms.length, 0);
    kinds.replaceChildren(...Object.entries(KINDS).map(([kind, label]) => el('button', { type: 'button', 'aria-pressed': String(kind === kept.kind), onclick: () => { kept.kind = kind; kept.all = null; draw(); } }, label)));
    line.replaceChildren(shown ? `${countOf(shown, 'nom')}${shown < total && !kept.query ? ` sur ${total.toLocaleString('fr')}, ceux que portent deux volumes au moins. ` : '. '}` : kept.query ? `Aucun nom pour « ${kept.query} ». ` : 'Aucun nom de cette sorte dans les fiches. ',
      total > SHORT && !kept.query ? el('button', { type: 'button', className: 'link', onclick: () => { kept.all = !wide; draw(); } }, wide ? 'Seulement ceux qui relient plusieurs volumes' : 'Tous les noms') : '');
    letters.hidden = groups.length < 4;
    letters.replaceChildren(...groups.map(({ lettre }) => el('button', { type: 'button', 'aria-label': `Aller à ${lettre}`, onclick: () => {
      const target = document.getElementById(`lettre-${lettre}`);
      target?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      target?.focus({ preventScroll: true });
    } }, lettre)));
    list.replaceChildren(...groups.map(({ lettre, noms }) => el('section', { 'aria-labelledby': `lettre-${lettre}` },
      el('h2', { id: `lettre-${lettre}`, tabIndex: -1 }, lettre),
      el('ul', {}, ...noms.map(({ kind, nom, prenom, famille, roles, volumes, autorite }) => el('li', {},
        el('span', { className: 'index-entry' }, el('a', { href: nameHref(kind, nom, autorite) }, prenom ? `${prenom} ` : '', el('strong', {}, famille)),
          el('span', { className: 'index-roles' }, roles.length && !['auteur', 'artiste'].includes(roles.join()) ? `, ${rolesText(roles)}` : '')),
        el('span', { className: 'index-count' }, el('span', { className: 'visually-hidden' }, ' : '), volumes.length.toLocaleString('fr'), el('span', { className: 'visually-hidden' }, volumes.length > 1 ? ' volumes' : ' volume'))))))));
  }
  const drawBook = () => book.replaceChildren(spellingBook(book.querySelector('details')?.open ?? false, drawBook));
  drawBook();
  field.addEventListener('input', () => { kept.query = field.value; draw(); });
  root.replaceChildren(el('div', { className: 'range-page index-page' }, el('h1', {}, 'Index'),
    el('div', { className: 'index-tools' }, el('label', { className: 'index-search' }, icon('search'), field), kinds), line, letters, list, book));
  draw();
  return draw;
}

// ——— La page d'un nom ———

/** « Ce qui le concerne » : une ligne par nom croisé, avec ce qu'il y fait et le nombre de volumes partagés. */
const nearList = (title, near, limit, hrefOf) => {
  if (!near.length) return '';
  const row = (one) => { const { href, nom, detail, nombre } = hrefOf(one); return el('li', {}, el('span', { className: 'index-entry' }, el('a', { href }, nom), detail ? el('span', { className: 'index-roles' }, `, ${detail}`) : ''), el('span', { className: 'index-count' }, nombre.toLocaleString('fr'))); };
  return el('section', {}, el('h2', {}, title), el('ul', {}, ...near.slice(0, limit).map(row)),
    near.length > limit ? el('details', {}, el('summary', {}, countOf(near.length - limit, 'autre')), el('ul', {}, ...near.slice(limit).map(row))) : '');
};
const asName = ({ entry, communs, roles }) => ({ href: nameHref(entry.kind, entry.nom, entry.autorite), nom: entry.nom, detail: roles.length === 1 && roles[0] === 'auteur' ? '' : rolesText(roles), nombre: communs });

/** S182 : « Écrire ce nom autrement », retenu dans le carnet. Un éditeur peut n'être que la collection d'un autre (« Folio », chez Gallimard). */
function renameForm({ kind, key, nom, volumes }) {
  const held = volumes.map(({ item }) => item);
  if (!canEditLibrary() || getUpkeep() === undefined || key.includes(' ~') || !(kind === 'personne' || (kind === 'editeur' && held.some(({ type }) => printed(type))))) return '';
  const names = alphabet(getItems(), { kind }).flatMap(({ noms }) => noms.map((entry) => entry.nom)).filter((other) => other !== nom);
  const field = el('input', { type: 'text', id: 'name-other', maxLength: 200, required: true, autocomplete: 'off', value: nom });
  field.setAttribute('list', 'name-known');
  const series = kind === 'editeur' ? el('input', { type: 'checkbox', id: 'name-collection' }) : null;
  const form = el('form', { className: 'field' }, el('label', { htmlFor: 'name-other' }, kind === 'editeur' ? 'Éditeur à écrire' : 'Nom à écrire'), field, el('datalist', { id: 'name-known' }, ...names.map((value) => el('option', { value }))),
    series ? el('div', { className: 'field-row' }, series, el('label', { htmlFor: 'name-collection' }, `« ${nom} » est une collection de cet éditeur`)) : '',
    el('p', { className: 'note' }, `${countOf(held.length, 'volume corrigé', 'volumes corrigés')} maintenant, et les prochains à leur ajout.`), el('button', { className: 'primary' }, 'Écrire ainsi'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const vers = field.value.replace(/\s+/g, ' ').trim();
    if (!vers || vers === nom) { field.focus(); return; }
    const rule = { sorte: kind, de: nom, vers, ...(series?.checked ? { collection: nom } : {}) };
    const memory = getUpkeep();
    const pairs = applyRule(held, rule, localDay(), markManual);
    putItems(pairs.map(([, after]) => after));
    saveUpkeep(withRule(memory, rule, localDay()));
    offerUndo(`${ruleText(rule)} : ${countOf(pairs.length, 'volume corrigé', 'volumes corrigés')}.`, () => { putItems(pairs.map(([before]) => before)); saveUpkeep(memory ?? {}); });
    location.replace(nameHref(kind, vers));
  });
  return el('details', { className: 'name-rename' }, el('summary', {}, 'Écrire ce nom autrement'), form);
}

function renderPage(root, kind, key, token) {
  let only = null; // catégorie choisie sur la bande
  let facts = null; // S152 : { cle, node }, gardé d'un dessin à l'autre
  function factsOf({ autorite, nom, volumes }) {
    const works = kind === 'univers' ? volumes.map(({ item }) => item.ids?.wikidata).filter(Boolean) : [];
    const cle = JSON.stringify([autorite, nom, works]);
    if (facts?.cle !== cle) facts = { cle, node: kind === 'personne' ? factsBlock(personFacts(autorite)) : kind === 'univers' ? factsBlock(universeFacts(nom, works)) : '' };
    return facts.node;
  }
  function draw() {
    const items = getItems();
    const page = namePage(items, kind, key, token);
    const back = el('p', { className: 'range-back' }, el('a', { href: '#/index' }, icon('previous'), 'Tout l\'index'));
    if (!page) {
      root.replaceChildren(el('div', { className: 'range-page' }, back, el('h1', {}, 'Nom introuvable'), el('p', {}, 'Aucun volume de la bibliothèque affichée ne porte ce nom.')));
      return;
    }
    const { nom, volumes, roles, salles, annees, avec, chez, mondes, ensembles, aLire, jumeaux, homonymes } = page;
    if (only && !salles.some((salle) => salle.nom === only)) only = null;
    const colorOf = createColorLookup(items);
    const span = annees ? (annees[0] === annees[1] ? `édité en ${annees[0]}` : `éditions de ${annees[0]} à ${annees[1]}`) : '';

    const face = (item) => {
      const node = coverImage(item, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(item)), spineTitle(item));
      node.style.setProperty('--ratio', coverRatio(item));
      return node;
    };
    const work = ({ item }) => el('li', { 'data-salle': salleOf(item.type), 'data-state': item.possession },
      el('a', { href: volumeHref(item.id), 'aria-label': `Ouvrir la fiche : ${describeItem(item)}` }, face(item),
        el('span', { className: 'name-work', 'aria-hidden': 'true' }, el('strong', {}, item.meta.titre), tomeText(item.meta, item.type) ? el('span', {}, capitalize(tomeText(item.meta, item.type))) : '')),
      STATUS[item.possession] ? el('span', { className: 'status-word' }, STATUS[item.possession]) : item.lecture?.statut === 'pile' ? el('span', { className: 'status-word' }, 'À lire') : '');
    /** Les volumes d'un rôle, en frise : une travée par année d'édition, large de ses volumes. */
    const years = (list) => {
      const byYear = new Map();
      for (const volume of list) { const year = volume.item.meta.annee ?? ''; byYear.set(year, [...(byYear.get(year) ?? []), volume]); }
      return el('ol', { className: 'name-years' }, ...[...byYear].map(([year, group]) => { const node = el('li', {}, el('h3', {}, year ? String(year) : 'Sans date'), el('ul', {}, ...group.map(work))); node.style.setProperty('--n', String(group.length)); return node; }));
    };
    const visible = (list) => (only ? list.filter(({ item }) => categoryOf(item).plural === only) : list);

    const compose = () => {
      const id = newAnthologyId();
      saveAnthology({ id, ...newAnthology(getLibrary().id, nom.slice(0, 80), volumes.map(({ item }) => item.id).slice(0, 300), new Date().toISOString()) });
      location.hash = `#/florileges?id=${encodeURIComponent(id)}`;
    };
    const gather = (twin) => {
      const pairs = gatherNames(twin, nom, localDay(), markManual);
      const memory = getUpkeep();
      const alone = ![twin.key, page.key].some((name) => name.includes(' ~')); // S182 : entre homonymes, le nom seul ne suffit pas à faire une règle
      putItems(pairs.map(([, after]) => after));
      if (alone && memory !== undefined) saveUpkeep(withRule(memory, { sorte: 'personne', de: twin.nom, vers: nom }, localDay()));
      offerUndo(`« ${twin.nom} » : ${countOf(pairs.length, 'volume réuni', 'volumes réunis')} sous « ${nom} ».`, () => { putItems(pairs.map(([before]) => before)); if (alone && memory !== undefined) saveUpkeep(memory ?? {}); });
    };
    /** S182 : deux personnes ; la question ne revient ni ici, ni dans la Collation. */
    const part = (twin) => {
      const memory = getUpkeep();
      const [id, texte] = [twin.volumes[0].item.id, `« ${twin.nom} » et « ${nom} », deux personnes`];
      saveUpkeep([pairKey(twin.nom, nom), pairKey(nom, twin.nom)].reduce((mind, cle) => leaveAsIs(mind, cle, { id, texte }, localDay()), memory));
      offerUndo(`${texte}.`, () => { saveUpkeep(memory ?? {}); draw(); });
      draw();
    };
    const near = kind !== 'personne' ? [] : closePeople(items).filter(({ de, vers }) => [de, vers].includes(nom)).map(({ de, vers }) => [...namesIndex(items).values()].find((entry) => entry.kind === kind && entry.nom === (de === nom ? vers : de)));
    const twins = [...new Set([...jumeaux, ...near])].filter((twin) => twin && twin.key !== page.key).filter((twin) => !(isLeft(getUpkeep(), pairKey(twin.nom, nom)) && isLeft(getUpkeep(), pairKey(nom, twin.nom))));

    const title = el('h1', { tabIndex: -1 }, nom);
    title.style.setProperty('--long', String(longestWord(nom)));
    root.replaceChildren(el('div', { className: 'range-page name-page' }, back, title,
      el('p', { className: 'name-line' }, [capitalize(kind === 'personne' ? rolesText(roles.map(({ role }) => role)) : { editeur: 'éditeur ou label', collection: 'collection d\'éditeur', univers: 'univers' }[kind]), countOf(volumes.length, 'volume'), span].filter(Boolean).join(' · ')),
      factsOf(page),
      salles.length > 1 ? el('div', { className: 'name-salles', role: 'group', 'aria-label': 'Montrer une catégorie' }, ...salles.map((salle) => {
        const button = el('button', { type: 'button', 'data-salle': salleOf(salle.type), 'aria-pressed': String(only === salle.nom), onclick: () => { only = only === salle.nom ? null : salle.nom; draw(); root.querySelector('.name-salles [aria-pressed="true"]')?.focus(); } }, salle.nom, el('span', {}, salle.nombre.toLocaleString('fr')));
        button.style.setProperty('--share', String(salle.nombre));
        return button;
      })) : '',
      twins.length && canEditLibrary() ? el('div', { className: 'name-twins' }, ...twins.map((twin) => el('p', {}, 'La même personne que ', el('a', { href: nameHref('personne', twin.nom, twin.autorite) }, twin.nom), `\u00a0? (${countOf(twin.volumes.length, 'volume')}) `,
        el('button', { type: 'button', onclick: () => gather(twin) }, `Réunir sous « ${nom} »`), ' ', getUpkeep() === undefined ? '' : el('button', { type: 'button', onclick: () => part(twin) }, 'Deux personnes')))) : '',
      renameForm(page),
      homonymes.length ? el('div', { className: 'name-twins' }, ...homonymes.map((other) => el('p', {}, Object.keys(other.autorite).length ? 'Une autre personne porte ce nom\u00a0: ' : 'Même nom, sans que les notices disent de qui il s\'agit\u00a0: ',
        el('a', { href: nameHref('personne', other.nom, other.autorite) }, [...other.volumes].slice(0, 2).map(({ item }) => item.meta.titre).join(', ')), ` (${countOf(other.volumes.length, 'volume')})`))) : '',
      ...roles.map(({ role, volumes: list }) => ({ role, list: visible(list) })).filter(({ list }) => list.length).map(({ role, list }) => el('section', { className: 'name-role' },
        roles.length > 1 ? el('h2', {}, ROLES[role]?.titre ?? 'Volumes', el('span', {}, list.length.toLocaleString('fr'))) : '', years(list))),
      el('div', { className: 'name-near' },
        nearList(kind === 'personne' ? 'Avec' : 'Les noms', avec, 12, asName),
        nearList('Dans', ensembles, 8, ({ sorte, nom: name, id, volumes: nombre }) => ({ href: sorte === 'serie' ? seriesHref(id) : rangeHref(name), nom: name, detail: sorte === 'serie' ? 'série' : 'gamme', nombre })),
        nearList('Univers', mondes, 8, asName), nearList(kind === 'personne' ? 'Chez' : 'Éditeurs', chez, 8, asName)),
      el('div', { className: 'actions name-actions' },
        el('a', { className: 'button', href: '#/', onclick: () => queueCollectionSearch(nom) }, 'Voir sur les étagères'),
        volumes.length > 1 ? el('button', { type: 'button', onclick: compose }, 'En faire un florilège') : '',
        aLire.length ? el('p', { className: 'note' }, `${countOf(aLire.length, 'volume')} à lire.`) : '')));
  }
  draw();
  return draw;
}

export function renderNames(root) {
  const params = asked();
  const kind = Object.hasOwn(KINDS, params.get('sorte')) ? params.get('sorte') : null;
  const draw = kind && params.get('nom') ? renderPage(root, kind, params.get('nom'), params.get('id')) : renderIndex(root);
  let seen = getItems();
  return subscribe(() => {
    if (getItems() === seen) return;
    seen = getItems();
    draw();
  });
}
