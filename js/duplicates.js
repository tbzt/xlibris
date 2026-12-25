// Doublons (S16) : volumes enregistrés deux fois dans une bibliothèque. Fonctions pures.
//
// Certain : même ISBN ou EAN. Probable : même type, titre, tome, sous-titre et mention d'édition, sans code
// différent. Un groupe marqué « exemplaires voulus » (manuel.doublonVu sur chacun de ses volumes) n'est plus
// signalé ; un nouvel exemplaire, non marqué, le fait réapparaître.

import { isPeriodical } from './isbn.js';
import { canonicalCode, normalize } from './search.js';

// Le code d'un magazine (977) est celui du titre, pas du numéro : il ne prouve pas un doublon (S50).
const codeOf = ({ ids }) => [ids?.isbn, ids?.ean].find((code) => code && !isPeriodical(code)) ?? null;
const textKey = ({ type, meta }) => [type, meta.titre, meta.tome, meta.sousTitre, meta.edition]
  .map((value) => normalize(String(value ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).join('\u0000');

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
  for (const same of byText.values()) {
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
