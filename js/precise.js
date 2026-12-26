// Genre précis d'un roman ou d'un recueil (S123). La BnF dit « Roman » ; une autre édition du même livre, au Sudoc ou chez
// Inventaire, dit souvent « Policier ». Fonctions pures : rien n'est changé sans validation, et la forme du livre est gardée.

import { formNamedBy, formOf } from './catalog.js';
import { isManual } from './evidence.js';
import { BOOK_GENRES } from './genre.js';
import { normalize } from './search.js';

const plain = (text) => normalize(String(text ?? '')).trim();
const VAGUE = ['roman', 'nouvelles'];

/** Ce nom dit-il un genre, et pas seulement une forme (« Roman », « Jeunesse ») ? */
export const isPrecise = (genre) => Boolean(genre?.trim()) && !formNamedBy(genre);

/** Livre dont le genre manque, ou n'est qu'une forme (« Roman », « Nouvelles ») que vous n'avez pas écrite vous-même. */
export function canSharpen(item) {
  if (item.type !== 'livre' || isManual(item, 'genre')) return false;
  const genre = plain(item.meta.genre);
  return !genre || VAGUE.includes(genre);
}

const THEMES = new Set(BOOK_GENRES.filter(isPrecise).map(plain));
/** Genre précis déjà parmi les styles d'un livre dit « Roman », s'il n'y en a qu'un ; sinon null. */
export function genreInStyles(item, styles) {
  if (!item.meta.genre?.trim() || !canSharpen(item)) return null;
  const themes = styles.filter((style) => THEMES.has(plain(style)));
  return themes.length === 1 ? themes[0] : null;
}

/**
 * Pose un genre précis à la place d'une forme : il quitte les styles s'il y était, et l'ancienne provenance du genre tombe (l'appelant
 * note la nouvelle). La forme que disait l'ancien genre est gardée quand le nouveau en ferait deviner une autre.
 */
export function sharpen(item, genre) {
  const before = item.meta.genre?.trim() ? formOf(item) : null;
  const meta = { ...item.meta, genre };
  const styles = item.meta.styles?.filter((style) => plain(style) !== plain(genre));
  if (styles?.length) meta.styles = styles;
  else delete meta.styles;
  const keepsForm = before?.deduit && formOf({ ...item, meta }).label !== before.label;
  if (keepsForm) meta.forme = before.label;
  const sources = (item.sources ?? []).map((source) => {
    if (!source.champs?.includes('genre')) return source;
    return { ...source, champs: source.champs.flatMap((field) => (field !== 'genre' ? [field] : keepsForm ? ['forme'] : [])) };
  }).filter(({ champs, accord, deduit }) => !deduit || champs?.length || accord?.length);
  return { ...item, meta, sources };
}

/**
 * Genre le plus souvent donné par les autres éditions. votes : [{ genre, source }]. À égalité, Inventaire, qui décrit l'œuvre
 * plutôt qu'une édition. → { genre, sources: [nom] } ou null.
 */
export function electGenre(votes) {
  const counts = new Map();
  for (const { genre, source } of votes) {
    if (!isPrecise(genre)) continue;
    const entry = counts.get(genre) ?? { genre, n: 0, sources: new Set() };
    entry.n += 1;
    entry.sources.add(source);
    counts.set(genre, entry);
  }
  const work = (entry) => Number(entry.sources.has('inventaire'));
  const [best] = [...counts.values()].sort((a, b) => b.n - a.n || work(b) - work(a));
  return best ? { genre: best.genre, sources: [...best.sources] } : null;
}

/** Même ouvrage : même titre, à la ponctuation près ; seul un livre compte (« L'étranger » existe aussi en manga). */
export function sameBook(record, title) {
  const key = (text) => plain(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return (!record.type || record.type === 'livre') && [record.meta.titre, record.meta.serie].some((name) => name && key(name) === key(title));
}
