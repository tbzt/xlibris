// Enregistrer un fichier fait sur l'appareil : sauvegarde, tableur (S195).

/** « Chez moi » → « chez-moi », pour un nom de fichier. */
export const fileNameOf = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bibliotheque';

export function saveFile(text, filename, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
