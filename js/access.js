// Demandes d'accès (S128) : un compte Google connecté mais pas encore autorisé demande à entrer ; l'administrateur répond. Fonctions pures.
//
// demandesAcces/{compte} : { email, nom, mot?, etat, cree, maj? }, une par compte, lue par son auteur et par l'administrateur seuls.
// etat : demande → acceptee (le courriel rejoint config/acces dans la même écriture) | refusee (l'auteur ne peut pas redemander ; l'administrateur
// peut encore accepter, ou effacer la demande).

export const ACCESS_NAME_MAX = 100;
export const ACCESS_WORD_MAX = 300;
const clean = (text, max) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** email : tel que Google le donne, c'est lui que les règles comparent. */
export function newAccessRequest(email, { nom = '', mot = '' }, now) {
  if (!email) throw new Error('Ce compte n\'a pas de courriel.');
  const name = clean(nom, ACCESS_NAME_MAX);
  if (!name) throw new Error('Dites qui vous êtes.');
  const word = clean(mot, ACCESS_WORD_MAX);
  return { email, nom: name, ...(word ? { mot: word } : {}), etat: 'demande', cree: now };
}

/** { nouvelles, refusees }, les plus anciennes d'abord ; une demande acceptée n'attend plus rien. */
export function accessInbox(requests) {
  const sorted = [...(requests ?? [])].sort((a, b) => (a.cree ?? '').localeCompare(b.cree ?? ''));
  return { nouvelles: sorted.filter(({ etat }) => etat === 'demande'), refusees: sorted.filter(({ etat }) => etat === 'refusee') };
}
