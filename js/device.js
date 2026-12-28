// Cet appareil (S129) : un identifiant tiré au hasard et un mot pour le reconnaître (« téléphone », « ordinateur »). Gardé sur l'appareil,
// noté dans les révisions des fiches ; aucun nom de modèle, aucune adresse.

const KEY = 'bibliotheque.appareil';
const PATTERN = /^(telephone|ordinateur)-[a-z0-9]{6}$/;
const draw = () => {
  const kind = /Android|iPhone|iPad|Mobile/i.test(globalThis.navigator?.userAgent ?? '') ? 'telephone' : 'ordinateur';
  return `${kind}-${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`;
};
function read() {
  try {
    const known = localStorage.getItem(KEY);
    if (PATTERN.test(known ?? '')) return known;
    const drawn = draw();
    localStorage.setItem(KEY, drawn);
    return drawn;
  } catch {
    return draw(); // stockage refusé : le temps de la visite
  }
}
export const DEVICE = read();
/** « ce téléphone », « un ordinateur ». */
export function deviceName(id) {
  const word = String(id).startsWith('telephone') ? 'téléphone' : 'ordinateur';
  if (id !== DEVICE) return `un autre ${word}`;
  return word === 'téléphone' ? 'ce téléphone' : 'cet ordinateur';
}
