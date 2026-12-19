// État applicatif. S0 : items et réglages UI conservés dans localStorage.
// S1 remplacera la persistance par Firestore ; d'où l'écriture asynchrone.

const ITEMS_KEY = 'bibliotheque.items';
const SETTINGS_KEY = 'bibliotheque.ui';

const SETTING_VALUES = {
  theme: ['velin', 'acajou', 'nuit'],
  vue: ['etagere', 'mur', 'liste'],
  rangement: ['type', 'univers', 'teinte'],
};

function read(key, fallback) {
  const raw = localStorage.getItem(key);
  return raw === null ? fallback : JSON.parse(raw);
}

/** Ne garde que les réglages connus ; complète avec les valeurs par défaut. */
function cleanSettings(raw) {
  return Object.fromEntries(
    Object.entries(SETTING_VALUES).map(([name, allowed]) => [
      name,
      allowed.includes(raw?.[name]) ? raw[name] : allowed[0],
    ]),
  );
}

export const getItems = () => read(ITEMS_KEY, []);
export const getSettings = () => cleanSettings(read(SETTINGS_KEY, {}));

/** Ajoute les items ; un id déjà présent est remplacé. */
export async function putItems(items) {
  const byId = new Map(getItems().map((item) => [item.id, item]));
  for (const item of items) byId.set(item.id, item);
  await replaceItems([...byId.values()]);
}

export async function replaceItems(items) {
  localStorage.setItem(ITEMS_KEY, JSON.stringify(items));
}

export async function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(cleanSettings(settings)));
}
