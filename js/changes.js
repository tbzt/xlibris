// Ce qui a changé d'une liste de volumes à la suivante (S160) : une mention posée ou retirée, un volume revenu. Sans DOM (js/ui/marks.js).

const MOST = 12; // au-delà (premier chargement, import), la page change d'un bloc

/** Changements entre deux listes, markOf(item) étant la mention qu'on lit : [{ id, kind: 'back' | 'set' | 'unset', was }] ; vide s'il y en a trop pour les suivre. */
export function changesOf(before, after, markOf) {
  const known = new Map(before.map((item) => [item.id, item]));
  const changes = [];
  for (const item of after) {
    const old = known.get(item.id);
    if (old === item) continue;
    if (!old) changes.push({ id: item.id, kind: 'back', was: '' });
    else {
      const [was, mark] = [markOf(old), markOf(item)];
      if (was !== mark) changes.push({ id: item.id, kind: mark ? 'set' : 'unset', was });
    }
    if (changes.length > MOST) return [];
  }
  return changes;
}
