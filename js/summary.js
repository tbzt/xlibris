// Le résumé d'un volume (texte d'un éditeur, d'une boutique ou d'un catalogue) et vos notes à vous. Fonctions pures.
//
// Jusqu'à la S187, le résumé lu sur une page était écrit dans manuel.notes. Il a maintenant son champ, `resume`. Les fiches d'avant ne sont pas
// réécrites : leur texte est reconnu à sa provenance, et changé de place quand on enregistre « Modifier ».

export const gives = ({ sources = [] }, field, own) => sources.find(({ nom, champs }) => (nom === 'manuel') === own && champs?.includes(field));

/** Le texte de manuel.notes vient d'une source, et personne ne l'a retouché. Retouché, il est à vous. */
const inNotes = (item) => Boolean(item.manuel?.notes && gives(item, 'notes', false) && !gives(item, 'notes', true));

export const resumeOf = (item) => item.resume ?? (inNotes(item) ? item.manuel.notes : '');
export const ownNotes = (item) => (inNotes(item) ? '' : item.manuel?.notes ?? '');

/** Source du résumé, ou undefined ; retouched : vous l'avez changé. */
export const resumeSource = (item) => ({
  source: gives(item, item.resume ? 'resume' : 'notes', false), retouched: Boolean(item.resume && gives(item, 'resume', true)),
});

/** La même fiche, le résumé à sa place ; telle quelle s'il y est déjà. */
export function withResumeApart(item) {
  if (!inNotes(item)) return item;
  const { notes, ...manuel } = item.manuel;
  return {
    ...item, manuel, resume: item.resume ?? notes,
    sources: item.sources.map((entry) => (entry.champs?.includes('notes') ? { ...entry, champs: [...new Set(entry.champs.map((field) => (field === 'notes' ? 'resume' : field)))] } : entry)),
  };
}
