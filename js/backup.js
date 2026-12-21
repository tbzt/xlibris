// Format de sauvegarde JSON. Les clés API en sont volontairement absentes.

import { migrateItem } from './catalog.js';
import { validateItem } from './schema.js';
import { countOf } from './plural.js';

const FORMAT = 'bibliotheque';
const VERSION = 1;

const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * photos : { idItem: dataUrl } (vignettes de couverture), facultatif.
 * library : { nom } de la bibliothèque sauvegardée, facultatif (champ ajouté en S13, ignoré à la lecture).
 * Les items portent les statuts de lecture de la personne qui exporte ; à l'import, ils deviennent ceux de qui importe.
 */
export function createBackup(items, settings, photos = {}, library = null) {
  return JSON.stringify(
    { format: FORMAT, version: VERSION, date: new Date().toISOString(), ...(library ? { bibliotheque: library } : {}), settings, items, photos },
    null,
    2,
  );
}

/** Lit une sauvegarde. Lève une erreur si un seul item est invalide : pas d'import partiel. */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Ce fichier n'est pas du JSON valide.");
  }
  if (data?.format !== FORMAT || !Array.isArray(data.items)) {
    throw new Error("Ce fichier n'est pas une sauvegarde de Bibliothèque.");
  }
  if (data.version !== VERSION) {
    throw new Error(`Version de sauvegarde non prise en charge : ${data.version}.`);
  }

  const problems = [];
  const seen = new Set();
  data.items.forEach((item, index) => {
    const errors = validateItem(item);
    if (seen.has(item?.id)) errors.push('id en double');
    seen.add(item?.id);
    if (errors.length) problems.push(`Item ${index + 1} : ${errors.join(', ')}`);
  });
  const photos = data.photos ?? {};
  if (typeof photos !== 'object' || Array.isArray(photos)) problems.push('Photos illisibles');
  else {
    for (const [id, photo] of Object.entries(photos)) {
      if (!seen.has(id)) problems.push(`Photo sans item : ${id}`);
      else if (typeof photo !== 'string' || !PHOTO.test(photo)) problems.push(`Photo invalide : ${id}`);
    }
  }
  if (problems.length) {
    const more = problems.length > 5 ? `\n… et ${countOf(problems.length - 5, 'autre')}` : '';
    throw new Error(`Import annulé, rien n'a été modifié.\n${problems.slice(0, 5).join('\n')}${more}`);
  }
  return { items: data.items.map(migrateItem), settings: data.settings ?? null, photos }; // S27 : cd, vinyle → album
}
