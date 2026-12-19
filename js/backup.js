// Format de sauvegarde JSON. Les clés API en sont volontairement absentes.

import { validateItem } from './schema.js';

const FORMAT = 'bibliotheque';
const VERSION = 1;

export function createBackup(items, settings) {
  return JSON.stringify(
    { format: FORMAT, version: VERSION, date: new Date().toISOString(), settings, items },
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
  if (problems.length) {
    const more = problems.length > 5 ? `\n… et ${problems.length - 5} autre(s)` : '';
    throw new Error(`Import annulé, rien n'a été modifié.\n${problems.slice(0, 5).join('\n')}${more}`);
  }
  return { items: data.items, settings: data.settings ?? null };
}
