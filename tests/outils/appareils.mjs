// Deux appareils pour un même compte (S129) : js/store.js chargé une fois par appareil, chacun avec son Firebase de remplacement.
import { registerHooks } from 'node:module';
import { createDevice, createServer } from './firebase-double.mjs';

const devices = new Map(); // nom → API Firebase
globalThis.__firebaseOf = (name) => devices.get(name);
const deviceIn = (url) => new URL(url ?? 'file:///').searchParams.get('appareil');
const API_NAMES = Object.keys(createDevice(createServer()).api);

registerHooks({
  resolve(specifier, context, next) {
    const name = deviceIn(context.parentURL);
    if (specifier.startsWith('https://www.gstatic.com/firebasejs/')) return { url: `double:firebase?appareil=${name}`, shortCircuit: true };
    const found = next(specifier, context);
    // Les modules qui gardent un état (store.js et ceux qui l'importent) existent une fois par appareil ; les autres sont partagés.
    return name && /\/js\/(store|store\/[\w-]+|background-search|device)\.js$/.test(found.url) ? { ...found, url: `${found.url}?appareil=${name}` } : found;
  },
  load(url, context, next) {
    if (!url.startsWith('double:')) return next(url, context);
    return { format: 'module', shortCircuit: true, source: `const api = globalThis.__firebaseOf(${JSON.stringify(deviceIn(url))});\n${API_NAMES.map((name) => `export const ${name} = api.${name};`).join('\n')}` };
  },
});

const memory = new Map();
globalThis.localStorage ??= { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)), removeItem: (key) => memory.delete(key) };
if (globalThis.navigator?.onLine === undefined) Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });

export const settle = (ms = 25) => new Promise((resolve) => { setTimeout(resolve, ms); });
const until = async (test) => { for (let tries = 0; tries < 200; tries += 1) { if (test()) return; await settle(5); } throw new Error('Le double n\'a pas fini de démarrer.'); };

export const USER = { uid: 'moi', displayName: 'Thomas Essai', email: 'thomas@exemple.fr' };
let count = 0;

/** Un serveur avec ces volumes, et de quoi y brancher des appareils : { server, open(nom) → { store, cut, reconnect } }. */
export async function household(items = [], { user = USER, readings = {} } = {}) {
  const server = createServer({
    [`libraries/${user.uid}`]: { nom: 'Bibliothèque de Thomas', proprietaire: user.uid, membres: { [user.uid]: 'proprietaire' }, membresIds: [user.uid], creeLe: '2026-01-01T00:00:00.000Z' },
    [`users/${user.uid}/settings/migration`]: { bibliotheques: '2026-01-01T00:00:00.000Z', volumes: 0, photos: 0, ancienneCopie: false },
    ...Object.fromEntries(items.map(({ id, ...item }) => [`libraries/${user.uid}/items/${id}`, item])),
    ...Object.fromEntries(Object.entries(readings).map(([id, reading]) => [`users/${user.uid}/lectures/${user.uid}__${id}`, reading])),
  });
  return {
    server,
    itemOnServer: (id) => server.documents.get(`libraries/${user.uid}/items/${id}`),
    readingOnServer: (id) => server.documents.get(`users/${user.uid}/lectures/${user.uid}__${id}`),
    async open(label, as = user) {
      const name = `${label}-${count += 1}`;
      const device = createDevice(server, { user: as });
      devices.set(name, device.api);
      localStorage.setItem('bibliotheque.appareil', `${label === 'ordinateur' ? 'ordinateur' : 'telephone'}-${String(count).padStart(6, '0')}`); // lu une fois, au chargement
      const load = (file) => import(`${new URL(`../../js/${file}`, import.meta.url).href}?appareil=${name}`);
      const store = await load('store.js');
      await until(() => store.getStatus() === 'ready' && store.getItems().length >= items.length);
      return { store, load, cut: device.cut, restart: device.restart, reconnect: async () => { await device.reconnect(); await settle(); }, pending: device.pending };
    },
  };
}

export const volume = (id, values = {}) => ({
  id, type: 'livre', possession: 'possede', supports: ['papier'], ids: { isbn: '9782070360024' },
  meta: { titre: 'La Horde du Contrevent', auteurs: ['Alain Damasio'], editeur: 'La Volte', annee: 2004 },
  lecture: { statut: null }, sources: [{ nom: 'bnf', date: '2026-12-01', champs: ['titre', 'auteurs', 'editeur', 'annee'] }],
  dates: { ajout: '2026-12-01T10:00:00.000Z', maj: '2026-12-01T10:00:00.000Z' }, ...values,
});
