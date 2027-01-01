// Ligne de synchronisation (S85, revue d'expérience n° 3, F9) : ce qui reste à envoyer, hors ligne comme en ligne. Fonction pure.

import { localDay } from './day.js';
import { countOf } from './words.js';

const time = (iso) => new Date(iso).toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' });
const day = (iso) => new Date(iso).toLocaleDateString('fr', { day: 'numeric', month: 'long' });

/** « à jour à 14 h 05 » le jour même, sinon « à jour du 3 mars » ; sans date connue, rien. */
function sinceText(syncedAt, today) {
  if (!syncedAt) return '';
  return localDay(syncedAt) === today ? `à jour à ${time(syncedAt)}` : `à jour du ${day(syncedAt)}`;
}

/**
 * Texte de la ligne, d'après getSync() et l'état du réseau. pendingCount : volumes modifiés ici et pas encore reçus par le
 * serveur ; pendingWrites : il reste au moins une écriture (une suppression n'a plus de volume à compter).
 * Vide quand tout est envoyé et reçu : le silence veut alors dire « à jour ».
 */
export function syncText({ error = '', pendingWrites = false, pendingCount = 0, fromCache = false, syncedAt = null }, { online = true, ready = true, today = localDay() } = {}) {
  if (error) return error;
  if (!ready) return '';
  const waiting = pendingCount ? countOf(pendingCount, 'modification') : pendingWrites ? 'des modifications' : '';
  if (!online) {
    if (waiting) return `Hors ligne : ${waiting} à envoyer, gardée${pendingCount === 1 ? '' : 's'} sur cet appareil.`;
    const since = sinceText(syncedAt, today);
    return since ? `Hors ligne : copie locale, ${since}.` : 'Hors ligne : copie locale.';
  }
  if (waiting) return pendingCount ? `Envoi de ${waiting}…` : 'Envoi des modifications…';
  if (fromCache) return 'Synchronisation…';
  return '';
}
