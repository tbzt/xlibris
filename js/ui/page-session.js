// Compléter depuis une page, d'un clic (S153). L'application ouvre la page dans un onglet ; là, le favori « Copier la fiche » la lui envoie
// (postMessage), elle la range dans la bonne fiche et, à la Collation, amène l'onglet sur la page suivante. Aucune page n'est demandée
// sans un geste de l'utilisateur sur la précédente. Si le site coupe le lien entre les onglets, le favori copie la fiche comme avant : « Coller ».

import { localDay } from '../day.js';
import { clipFromClipboard, parseClip } from '../pageclip.js';
import { gainText, itemForPage, readInto, speaksOf, toCopyAgain } from '../pages.js';
import { fromClip, isKnownPage } from '../sources/productpage.js';
import { getItems, getLibrary, getUpkeep, saveItem } from '../store.js';
import { refusedFor } from '../upkeep.js';

const TAB = 'xlibris-page';
let tab = null;
let session = null; // { suite, id, library, passees: Set, faites, message, apres }
const listeners = new Set();

export function onPages(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const tell = (message) => {
  if (session) session.message = message;
  for (const listener of listeners) listener();
};
export const getPages = () => session;

const itemOf = (id) => getItems().find((item) => item.id === id) ?? null;
const nextItem = () => toCopyAgain(getItems()).find(({ id }) => !session.passees.has(id)) ?? null;

/** Ouvre l'onglet ; faux, avec la raison, s'il n'a pas pu l'être. */
function open(url) {
  if (!isKnownPage(url)) {
    tell('Adresse illisible.');
    return false;
  }
  tab = window.open(url, TAB); // sans « noopener » : c'est par ce lien que la page revient
  if (!tab) tell('Le navigateur a bloqué l\'onglet : autorisez les fenêtres de ce site, puis recommencez.');
  return Boolean(tab);
}

/** À la Collation : les fiches du GRoG à compléter, l'une après l'autre. */
export function startPages() {
  session = { suite: true, id: null, library: getLibrary()?.id, passees: new Set(), faites: 0, message: '' };
  goOn();
}
/** Depuis une fiche : sa page, ou la recherche du site si elle n'en a pas encore. apres : reçoit la fiche complétée. Retourne ce qui empêche l'onglet de s'ouvrir, ou null. */
export function openPageFor(item, url, apres = () => {}) {
  session = { suite: false, id: item.id, library: getLibrary()?.id, passees: new Set(), faites: 0, message: '', apres };
  return open(url) ? null : session.message;
}
/** Ouvre la page suivante ; skip : laisse celle-ci de côté, jusqu'à la prochaine fois. */
export function goOn({ skip = false } = {}) {
  if (skip && session.id) session.passees.add(session.id);
  const item = nextItem();
  session.id = item?.id ?? null;
  session.message = '';
  if (item ? open(item.ids.pageUrl) : true) tell('');
}
export function stopPages() {
  session = null;
  tab = null;
  tell('');
}

/** Range une page reçue. Retourne { texte, suivante } ; lève une erreur lisible. */
function receive(text) {
  if (session.library !== getLibrary()?.id) throw new Error('Une autre bibliothèque est ouverte : reprenez depuis la Collation.');
  const { url } = parseClip(text);
  const [page] = fromClip(text);
  const expected = itemOf(session.id);
  const item = session.suite ? itemForPage(getItems(), page, url, expected) : expected && speaksOf(expected, page, url, { loose: true }) ? expected : null;
  if (!item) throw new Error(session.suite ? `« ${page.fields.meta.titre} » n'est la page d'aucune de vos fiches : rien n'a été changé.` : `Cette page parle de « ${page.fields.meta.titre} » : rien n'a été changé.`);
  const next = readInto(item, page, localDay(), { refused: refusedFor(getUpkeep(), item.id) });
  saveItem(next);
  session.faites += 1;
  const texte = `${item.meta.titre} : ${gainText(item, next)}.`;
  if (!session.suite) {
    session.apres(next);
    tell(texte);
    return { texte: `${texte} Vous pouvez fermer cet onglet.`, suivante: null };
  }
  // La fiche écrite peut n'être relue du magasin qu'un instant plus tard : elle ne doit pas revenir comme « suivante ».
  session.passees.add(item.id);
  const following = nextItem();
  session.id = following?.id ?? null;
  tell(texte);
  return { texte: following ? texte : `${texte} C'était la dernière : vous pouvez fermer cet onglet.`, suivante: following?.ids.pageUrl ?? null };
}

/** Repli : la fiche que le favori a copiée, lue dans le presse-papiers. */
export async function pastePage() {
  try {
    const { suivante } = receive(await clipFromClipboard());
    if (suivante) open(suivante);
  } catch (error) {
    tell(error.message);
  }
}

window.addEventListener('message', (event) => {
  if (!session || !tab || event.source !== tab || !isKnownPage(event.origin) || event.data?.xlibris !== 'page' || typeof event.data.texte !== 'string') return;
  const answer = (texte) => event.source.postMessage({ xlibris: 'recu', texte }, event.origin);
  try {
    const { texte, suivante } = receive(event.data.texte);
    answer(texte);
    if (suivante) tab.location.href = suivante;
  } catch (error) {
    answer(error.message);
    tell(error.message);
  }
});
