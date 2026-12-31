// Une série demandée à la Bédéthèque (S175, S176) : la page est lue par le relais, ce qu'elle dit de vos tomes attend dans « À valider », et la liste
// de ses tomes parus est gardée. Demandé par vous : « Collationner » un volume, ou les séries incomplètes dans la Collation.

import { localDay } from '../day.js';
import { getRelay } from '../keys.js';
import { publishedOf, seriesDocId } from '../series.js';
import { applySeries, isDrawn, readSeries, seriesOf } from '../sources/bedetheque-series.js';
import { getItem, getItems, getLibrary, getSeriesTotals, getUpkeep, putItems, saveSeriesPublished } from '../store.js';
import { refusedFor } from '../upkeep.js';

export const canAskSeries = (item) => Boolean(getRelay()) && isDrawn(item);

/** → { reconnus, gains, parus } ; null si l'on est parti entre-temps. Lève l'erreur du relais, dont le status dit si le site refuse (429). */
export async function askSeriesOf(item, { pause, still = () => true } = {}) {
  const library = getLibrary()?.id;
  const ids = seriesOf(getItems(), item).map(({ id }) => id);
  const read = () => ids.map((id) => getItem(id)).filter(Boolean);
  const page = await readSeries(read(), getRelay(), { pause });
  if (!still() || getLibrary()?.id !== library) return null;
  const date = localDay();
  const fresh = read(); // elles ont pu changer pendant la lecture
  const { next, reconnus } = applySeries(fresh, page, date, { refusedOf: (id) => refusedFor(getUpkeep(), id) });
  const gains = next.filter((one, index) => one.trouve && one.trouve !== fresh[index].trouve).length;
  putItems(next);
  const parus = publishedOf(page, date);
  if (parus) {
    // Une fiche encore sans série portera, une fois validée, le nom que donne la page.
    const docs = new Set(next.map((one) => seriesDocId(one.meta.serie?.trim() ? one : { ...one, meta: { ...one.meta, serie: one.trouve?.champs?.serie ?? page.serie } })).filter(Boolean));
    for (const id of docs) if (JSON.stringify(getSeriesTotals().get(id)?.parus) !== JSON.stringify(parus)) saveSeriesPublished(id, parus);
  }
  return { reconnus, gains, parus };
}
