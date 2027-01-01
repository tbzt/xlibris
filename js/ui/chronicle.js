// Récit de l'année (S71) : « #/recit?annee=2026&qui=… », une page à lire, à imprimer ou à enregistrer en PDF.

import { titleWithTome } from '../issues.js';
import { monthSummary, spanText, yearChronicle } from '../chronicle.js';
import { learnRatio, trueRatio } from '../cover-ratio.js';
import { MONTH_NAMES, enrichReadings, readingTops, yearStory } from '../insights.js';
import { readingsAsItems } from '../libraries.js';
import { PLAY_LABELS, playsSentence, yearPlays } from '../play.js';
import { progressOf, spotText } from '../progress.js';
import { ME, readerKey, readerName, readingsOf } from '../readers.js';
import { doubtfulReadings, expandReadings, yearStats } from '../reading.js';
import { createColorLookup, spineTitle } from '../spine.js';
import { getDepartedReadings, getItemsReadBy, getLibraries, getLibrary, getLibraryReader, getReaders, getSignature, getReadings, subscribe } from '../store.js';
import { toCloth } from '../style.js';
import { capitalize, countOf, ofName } from '../words.js';
import { queueRecordOpen } from './collection.js';
import { coverImage, plate } from './cover.js';
import { el } from './dom.js';
import { signature } from './plate.js';

const MAX_NAMED = 12; // achats et disques nommés par mois ; au-delà, le nombre
const IMAGE_WAIT_MS = 6000;
const thisYear = () => new Date().getFullYear();

/** Adresse du récit d'une année, pour une personne sans compte (S61) ou pour soi. */
export const chronicleHref = (year, reader = ME) => `#/recit?annee=${year}${reader ? `&qui=${encodeURIComponent(reader)}` : ''}`;

function asked() {
  const params = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const year = Number(params.get('annee'));
  return { year: Number.isInteger(year) && year >= 1900 && year <= thisYear() ? year : thisYear(), reader: params.get('qui') ?? ME };
}

const fullTitle = ({ type, meta }) => titleWithTome(meta, type);
const PAST = { lecture: ['Lu', 'Relu'], film: ['Vu', 'Revu'], jeu: ['Joué', 'Rejoué'] };

/** Imprime une fois les couvertures chargées : le chargement différé les laisserait blanches sur le papier. */
async function printPage(root, button) {
  button.disabled = true;
  const images = [...root.querySelectorAll('.chronicle img')];
  for (const image of images) image.loading = 'eager';
  await Promise.race([
    Promise.allSettled(images.map((image) => image.decode())),
    new Promise((resolve) => { setTimeout(resolve, IMAGE_WAIT_MS); }),
  ]);
  button.disabled = false;
  if (root.contains(button)) window.print();
}

export function renderChronicle(root) {
  let withReviews = true; // avis et notes montrés ; à retirer avant de donner la page à quelqu'un

  function render() {
    const { year, reader: wanted } = asked();
    const readers = getReaders();
    const reader = readers.personnes.some(({ id }) => id === wanted) ? wanted : ME;
    const name = readerName(readers, reader);
    const items = getItemsReadBy(reader);
    const byKey = new Map(items.map((item) => [readerKey(getLibrary()?.id, item.id, reader), item]));
    const records = readingsOf([...getReadings(), ...getDepartedReadings()], reader);
    const own = reader === getLibraryReader().id; // la bibliothèque affichée est celle de cette personne
    const all = yearChronicle({ records, items, purchases: own, volumeOf: (key) => byKey.get(key) }, year);
    // S75 : sans les avis, un mois qui n'a que des passages notés n'a plus rien à dire.
    const months = withReviews ? all : all.filter((month) => ['finis', 'parties', 'ecoutes', 'achats', 'prets', 'emprunts', 'series'].some((list) => month[list].length));
    const stats = yearStats(items, year, enrichReadings(expandReadings(readingsAsItems(records)), byKey));
    const [headline, ...story] = yearStory(stats, readingTops(stats.titresLus), thisYear(), name);
    const played = playsSentence(yearPlays(records, year)); // S73
    if (played) story.push(played);
    const doubtful = own ? doubtfulReadings(items, year).length : 0; // vérifiables dans le Bilan de cette personne
    const colorOf = createColorLookup([...items, ...months.flatMap(({ finis }) => finis.map(({ volume }) => volume))]);

    /** Titre, en lien vers la fiche si le volume est dans la bibliothèque affichée. */
    const titleOf = (volume, here) => (here ? el('a', { href: '#/', onclick: () => queueRecordOpen(volume.id) }, fullTitle(volume)) : fullTitle(volume));

    function finishedEntry({ activite, volume, ici, debut, fin, relecture, avis }) {
      const image = coverImage(volume, { loading: 'lazy', onload: ({ target }) => learnRatio(volume, target) })
        ?? plate('', toCloth(colorOf(volume)), spineTitle(volume), volume.meta.tome);
      image.style.setProperty('--ratio', trueRatio(volume));
      image.addEventListener('measured', () => image.style.setProperty('--ratio', trueRatio(volume)));
      const review = withReviews ? avis : null;
      return el('li', { className: review?.texte ? 'told' : '' },
        el('div', { className: 'chronicle-cover' }, image),
        el('div', { className: 'chronicle-text' },
          el('h3', {}, titleOf(volume, ici)),
          el('p', { className: 'note' }, [volume.meta.auteurs?.[0], `${PAST[activite][Number(relecture)]} ${spanText(debut, fin)}`].filter(Boolean).join('. ')),
          review?.note ? el('p', { className: 'chronicle-stars', role: 'img', 'aria-label': `${review.note} sur 5` }, '★'.repeat(review.note) + '☆'.repeat(5 - review.note)) : '',
          review?.texte ? el('blockquote', {}, review.texte) : ''));
    }

    /** « Écoutés : … » : un intitulé et des titres, le nombre au-delà de MAX_NAMED. */
    function named(label, entries) {
      if (!entries.length) return '';
      const more = entries.length - MAX_NAMED;
      return el('div', { className: 'chronicle-line' }, el('h3', {}, label),
        el('ul', {}, ...entries.slice(0, MAX_NAMED).map((entry) => el('li', {}, ...entry)), more > 0 ? el('li', {}, `et ${countOf(more, 'autre')}`) : ''));
    }

    /** Parties du mois (S73) ; « avec qui » et le souvenir se retirent avec les avis. */
    const playEntry = ({ volume, ici, date, role, avec, souvenir }) => [titleOf(volume, ici), `, ${PLAY_LABELS[role].toLowerCase()} ${spanText(null, date)}${withReviews && avec ? `, avec ${avec}` : ''}`,
      withReviews && souvenir ? el('blockquote', {}, souvenir) : ''];

    /** Prêts et emprunts du mois (S88) ; le nom se retire avec les avis. */
    const loanEntry = (quoted) => ({ volume, date, avec, rendu }) => [titleOf(volume, true), withReviews && avec ? `, à ${quoted ? `« ${avec} »` : avec}` : '', `, ${spanText(null, date)}`, rendu && rendu > date ? `, rendu ${rendu.slice(0, 4) === date.slice(0, 4) ? spanText(null, rendu) : `en ${rendu.slice(0, 4)}`}` : ''];

    const chapterOf = (month) => el('section', { 'aria-labelledby': `month-${month.mois}`, 'data-salle': month.salle },
      el('header', {}, el('h2', { id: `month-${month.mois}` }, capitalize(MONTH_NAMES[month.mois - 1])), el('p', { className: 'note' }, monthSummary(month))),
      el('div', { className: 'chronicle-body' },
        month.finis.length ? el('ul', { className: 'chronicle-finished' }, ...month.finis.map(finishedEntry)) : '',
        ...month.series.map(({ serie, tomes }) => el('p', { className: 'chronicle-series' }, `« ${serie} » : les ${tomes} tomes possédés sont tous lus.`)),
        named('À la table', month.parties.map(playEntry)),
        withReviews ? named('Noté en lisant', month.passages.map((note) => [titleOf(note.volume, note.ici), spotText(note) ? `, ${spotText(note)}` : '', el('blockquote', {}, note.texte)])) : '',
        named('Écouté', month.ecoutes.map(({ volume, ici, jours }) => [titleOf(volume, ici), volume.meta.auteurs?.[0] ? `, ${volume.meta.auteurs[0]}` : '', jours > 1 ? ` (${jours} jours)` : ''])),
        named('Acheté', month.achats.map((volume) => [titleOf(volume, true)])),
        named('Emprunté', month.emprunts.map(loanEntry(true))),
        named('Prêté', month.prets.map(loanEntry(false)))));

    const printButton = el('button', { type: 'button', className: 'primary', onclick: () => printPage(root, printButton) }, 'Imprimer ou enregistrer en PDF');
    const reviewBox = el('input', {
      type: 'checkbox', id: 'chronicle-reviews', checked: withReviews,
      onchange: () => {
        withReviews = reviewBox.checked;
        render();
        root.querySelector('#chronicle-reviews')?.focus();
      },
    });
    const told = all.some(({ parties }) => parties.some(({ avec, souvenir }) => avec || souvenir));
    const lent = all.some(({ prets, emprunts }) => [...prets, ...emprunts].some(({ avec }) => avec));
    const hasReviews = told || lent || all.some(({ passages }) => passages.length) || all.some(({ finis }) => finis.some(({ avis }) => avis?.note || avis?.texte));
    const statsHref = `#/bilan?annee=${year}${reader ? `&qui=${encodeURIComponent(reader)}` : ''}`;
    const reading = year === thisYear() ? records.filter(({ lecture }) => lecture?.statut === 'en_cours') : [];

    root.replaceChildren(el('article', { className: 'chronicle' },
      el('p', { className: 'no-print' }, el('a', { href: statsHref }, `Colophon, ${year}`)),
      el('h1', {}, el('span', { className: 'chronicle-year' }, String(year)), ' ', el('span', { className: 'chronicle-whose' }, name ? `l'année ${ofName(name)}` : 'mois par mois')),
      el('p', { className: 'story' }, headline),
      story.length ? el('p', { className: 'story-more' }, story.join(' ')) : '',
      doubtful ? el('p', { className: 'note no-print' }, `${countOf(doubtful, 'lecture porte peut-être', 'lectures portent peut-être')} la date de leur ajout, pas celle de la lecture. `,
        el('a', { href: statsHref }, 'Les vérifier dans les Chiffres')) : '',
      ...months.map(chapterOf),
      months.length ? '' : el('p', {}, `Rien n'est daté en ${year} : ni lecture terminée, ni partie, ni passage noté, ni écoute, ni achat, ni prêt.`),
      reading.length ? el('section', { className: 'chronicle-now', 'aria-labelledby': 'chronicle-now' },
        el('h2', { id: 'chronicle-now' }, 'Encore en cours'),
        el('ul', { className: 'record-list' }, ...reading.map((record) => {
          const [simple] = readingsAsItems([record]);
          const full = byKey.get(simple.id);
          const at = progressOf({ ...(full ?? simple), lecture: record.lecture, suivi: record.suivi });
          return el('li', {}, titleOf(full ?? simple, Boolean(full)), at ? `, ${at.texte}` : '');
        }))) : '',
      months.length ? signature(own ? getSignature() : null) : '', // S81
      all.length ? el('footer', { className: 'no-print' },
        hasReviews ? el('p', { className: 'check' }, reviewBox, el('label', { htmlFor: reviewBox.id }, `Avec ${name ? 'ses' : 'mes'} avis et ${name ? 'ses' : 'mes'} notes${told ? ', le détail des parties' : ''}${lent ? ', le nom de qui emprunte et de qui prête' : ''}`)) : '',
        el('div', { className: 'actions' }, printButton),
        el('p', { className: 'note' }, `Un livre lu sans date, un abandon, un achat ou un prêt sans date n'y figurent pas.${own && getLibraries().length > 1 ? ` Les achats et les prêts sont ceux de « ${getLibrary()?.nom ?? ''} ».` : ''}`)) : ''));
  }

  render();
  return subscribe(render);
}
