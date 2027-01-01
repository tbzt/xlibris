// La phrase où un mot cherché apparaît (S194), dans un résumé, une note ou un avis. Fonctions pures.

import { lettersOf } from './texts.js';

const LONGEST = 260; // caractères : au-delà, la phrase est coupée autour du premier mot trouvé
// Fin de phrase : un point suivi d'une majuscule, sauf après une initiale ou « M. », « Mme. », « Dr. »
const BREAK = /(?<=[!?…]["»”)]*|(?<!(?<!\p{L})(?:\p{L}|Mme|Mlle|Dr|St|Ste))\.["»”)]*)\s+(?=["«“(—–-]?\s*[\p{Lu}\p{N}])|\s*\n\s*/u;
const escaped = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Où ce mot se lit : entier, au singulier ou au pluriel (whole) ; sinon le mot entier qui le contient. Un nombre est toujours entier. */
function patternOf(word, whole) {
  if (/^\d+$/.test(word)) return new RegExp(`(?<!\\d)0*${word}(?!\\d)`, 'gu');
  const singular = escaped(word.length >= 4 ? word.replace(/[sx]$/, '') : word);
  return new RegExp(whole ? `(?<!\\p{L})${singular}[sx]?(?!\\p{L})` : `\\p{L}*${singular}\\p{L}*`, 'gu');
}

/**
 * La phrase de ce texte qui contient le plus des mots voulus : { score, parts: [{ texte, trouve }] }, ou null. wanted : mots normalisés qu'on
 * y cherche ; others : mots déjà trouvés ailleurs dans la fiche, qui départagent et se marquent aussi.
 */
export function passageOf(text, wanted, others, normalize, { whole = true } = {}) {
  const patterns = [...wanted, ...others].map((word) => patternOf(word, whole));
  let best = null;
  for (const sentence of String(text ?? '').normalize('NFC').split(BREAK)) {
    const written = sentence?.replace(/\s+/g, ' ').trim();
    if (!written) continue;
    const plain = normalize(written);
    const hits = patterns.map((pattern) => plain.search(pattern) >= 0);
    const inside = hits.slice(0, wanted.length).filter(Boolean).length;
    const score = inside * 100 + hits.filter(Boolean).length;
    if (inside && score > (best?.score ?? 0)) best = { score, written };
  }
  return best && { score: best.score, parts: marked(best.written, patterns, normalize) };
}

function marked(text, patterns, normalize) {
  const { plain, places } = lettersOf(text, normalize);
  const spans = patterns.flatMap((pattern) => [...plain.matchAll(pattern)].map(({ index, 0: found }) => [places[index], places[index + found.length]]))
    .sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let [from, to] = [0, text.length];
  if (text.length > LONGEST) {
    from = Math.min(Math.max(0, spans[0][0] - LONGEST / 3), text.length - LONGEST);
    if (from > 0) from = text.indexOf(' ', from) + 1;
    to = from + LONGEST >= text.length ? text.length : Math.max(spans[0][1], text.lastIndexOf(' ', from + LONGEST));
  }
  const parts = [];
  let at = from;
  const add = (texte, trouve) => { if (texte) parts.push({ texte, trouve }); };
  for (const [start, end] of spans) {
    if (start < at || end > to) continue;
    add(text.slice(at, start), false);
    add(text.slice(start, end), true);
    at = end;
  }
  add(text.slice(at, to), false);
  if (from > 0) parts.unshift({ texte: '…', trouve: false });
  if (to < text.length) parts.push({ texte: '…', trouve: false });
  return parts;
}
