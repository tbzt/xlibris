// Doublons (S16) : volumes enregistrés deux fois dans une bibliothèque. Fonctions pures.
//
// Certain : même ISBN ou EAN. Probable : même type, titre, tome, sous-titre et mention d'édition, sans code
// différent. S169 : deux fiches qui s'écrivent autrement (autre langue, autre support, éditeur et année différents), ou que vous avez
// reliées comme deux éditions d'une même œuvre, ne sont pas un doublon (js/work.js). Un groupe marqué « exemplaires voulus » (manuel.doublonVu sur chacun de ses volumes) n'est plus
// signalé ; un nouvel exemplaire, non marqué, le fait réapparaître.

import { isPeriodical } from './isbn.js';
import { cleanIssue, isMagazine } from './issues.js';
import { canonicalCode, normalize } from './search.js';
import { clearlyOtherEdition, sameCode } from './work.js';

// Le code d'un magazine (977) est celui du titre, pas du numéro : il ne prouve pas un doublon (S50).
const codeOf = ({ ids }) => [ids?.isbn, ids?.ean].find((code) => code && !isPeriodical(code)) ?? null;
// S170 : un magazine est son titre et son numéro ; « Casus Belli » 13 et « Casus Belli (2011) » 13 sont deux numéros.
const textKey = ({ type, meta }) => (isMagazine({ type }) && meta.serie && meta.tome ? [type, meta.serie, cleanIssue(meta.tome)] : [type, meta.titre, meta.tome, meta.sousTitre, meta.edition])
  .map((value) => normalize(String(value ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).join('\u0000');

const twoEditions = (a, b) => clearlyOtherEdition(a, b) || Boolean(a.oeuvre && a.oeuvre === b.oeuvre && !sameCode(a, b));
/** Même titre, mais plusieurs éditions : un groupe par édition. */
function byEdition(items) {
  const groups = [];
  for (const item of items) {
    const mine = groups.find((group) => !group.some((other) => twoEditions(item, other)));
    if (mine) mine.push(item);
    else groups.push([item]);
  }
  return groups;
}

/** Groupes de doublons : [{ raison: 'code' | 'titre', items }], les plus nombreux d'abord. */
export function findDuplicates(items) {
  const grouped = new Set();
  const groups = [];
  // S59 : volumes par code, lus une fois ; comparer chaque volume à tous les autres prenait 5 s pour 3 000 volumes.
  const byCode = new Map();
  for (const item of items) {
    for (const code of new Set([item.ids?.isbn, item.ids?.ean].filter(Boolean).map(canonicalCode))) {
      if (code) byCode.set(code, [...(byCode.get(code) ?? []), item]);
    }
  }
  for (const item of items) {
    if (grouped.has(item.id) || !codeOf(item)) continue;
    const same = (byCode.get(canonicalCode(codeOf(item))) ?? []).filter(({ id }) => !grouped.has(id));
    if (same.length < 2) continue;
    for (const { id } of same) grouped.add(id);
    groups.push({ raison: 'code', items: same });
  }
  const byText = new Map();
  for (const item of items) {
    if (grouped.has(item.id)) continue;
    const key = textKey(item);
    byText.set(key, [...(byText.get(key) ?? []), item]);
  }
  for (const same of [...byText.values()].flatMap((group) => (group.length > 1 ? byEdition(group) : []))) {
    const codes = new Set(same.map(codeOf).filter(Boolean));
    if (same.length >= 2 && codes.size <= 1) groups.push({ raison: 'titre', items: same });
  }
  return groups
    .filter(({ items: members }) => !members.every(({ manuel }) => manuel?.doublonVu))
    .sort((a, b) => b.items.length - a.items.length || a.items[0].meta.titre.localeCompare(b.items[0].meta.titre, 'fr'));
}

/** Revient sur « exemplaire voulu » (S113) : le groupe sera signalé de nouveau. */
export function unmarkWanted(item) {
  const { doublonVu, ...manuel } = item.manuel ?? {};
  return { ...item, manuel };
}
/** Marque un volume comme exemplaire voulu (plusieurs exemplaires gardés exprès). */
export const markWanted = (item) => ({ ...item, manuel: { ...item.manuel, doublonVu: true } });
