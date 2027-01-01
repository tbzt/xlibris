// Double de Firebase (S129) : plusieurs appareils, un serveur, un réseau qu'on coupe. Il fait tourner le vrai js/store.js, sous Node
// (tests/outils/appareils.mjs) comme dans un navigateur (tests/parcours.mjs).
//
// Ce n'est pas le moteur de Google. Il suit ce que la documentation de Firestore dit du client web : écritures appliquées aussitôt en local,
// mises en file hors ligne, envoyées dans l'ordre au retour ; un lot passe ou échoue en entier ; le dernier arrivé l'emporte, champ par champ
// pour updateDoc et { merge }, sur tout le document pour setDoc ; arrayUnion et arrayRemove s'appliquent sur le serveur. restart() (S187) : la file
// survit, mais plus personne n'attend la réponse de ses lots. Ni règles (tests/regles.test.mjs), ni quotas : à vérifier en vrai.

const SENTINEL = Symbol('valeur calculée par le serveur');
const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && !value[SENTINEL];
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const sorted = (value) => (Array.isArray(value) ? value.map(sorted) : isMap(value) ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])])) : value);

/** Copie comme la rend Firestore : champs triés, sans undefined (ignoreUndefinedProperties), sans symboles ; une liste dans une liste est refusée. */
function stored(value, inList = false) {
  if (Array.isArray(value)) {
    if (inList) throw Object.assign(new Error('Nested arrays are not supported'), { code: 'invalid-argument' });
    return value.map((entry) => {
      if (entry === undefined) throw Object.assign(new Error('Unsupported field value: undefined'), { code: 'invalid-argument' });
      return stored(entry, true);
    });
  }
  if (!isMap(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => [key, stored(value[key])]));
}

const applied = (sentinel, current) => {
  const list = Array.isArray(current) ? current : [];
  if (sentinel[SENTINEL] === 'union') return [...list, ...sentinel.values.map((value) => stored(value, true)).filter((value) => !list.some((known) => same(known, value)))];
  if (sentinel[SENTINEL] === 'remove') return list.filter((known) => !sentinel.values.some((value) => same(known, stored(value, true))));
  return undefined;
};

function putAt(target, path, value) {
  const [head, ...rest] = path;
  if (rest.length) {
    if (!isMap(target[head])) target[head] = {};
    putAt(target[head], rest, value);
  } else if (value?.[SENTINEL]) {
    const next = applied(value, target[head]);
    if (next === undefined) delete target[head];
    else target[head] = next;
  } else target[head] = stored(value);
}
function mergeInto(target, data) {
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (isMap(value) && Object.keys(value).length) {
      if (!isMap(target[key])) target[key] = {};
      mergeInto(target[key], value);
    } else putAt(target, [key], value);
  }
}
const valueAt = (data, path) => path.reduce((value, key) => value?.[key], data);
const segmentsOf = (path) => {
  if (Array.isArray(path)) return path;
  if (/[~*/[\]]/.test(path) || path.split('.').some((part) => !part)) throw Object.assign(new Error(`Invalid field path (${path})`), { code: 'invalid-argument' });
  return path.split('.');
};

/** Une écriture sur un document (ou undefined s'il n'existe pas) → document suivant ; undefined : effacé. */
function written(before, { kind, data, options }) {
  if (kind === 'delete') return undefined;
  if (kind === 'update') {
    if (!before) throw Object.assign(new Error('No document to update'), { code: 'not-found' });
    const next = structuredClone(before);
    for (const [path, value] of data) putAt(next, path, value);
    return next;
  }
  if (options?.mergeFields) {
    const next = structuredClone(before ?? {});
    for (const field of options.mergeFields.map(segmentsOf)) putAt(next, field, valueAt(data, field));
    return next;
  }
  const next = options?.merge ? structuredClone(before ?? {}) : {};
  mergeInto(next, data);
  return next;
}

export function createServer(documents = {}) {
  return { documents: new Map(Object.entries(documents).map(([path, data]) => [path, stored(data)])), devices: new Set(), writes: 0, log: [] };
}

let ids = 0;
/** Un appareil : ce que store.js importe de Firebase, et de quoi couper le réseau. user : { uid, displayName, email }. */
export function createDevice(server, { user, online = true } = {}) {
  const device = { online, queue: [], cache: new Map(), listeners: new Set(), sending: false };
  const refresh = () => { for (const listener of [...device.listeners]) listener(); };
  const pull = () => { device.cache = new Map([...server.documents].map(([path, data]) => [path, structuredClone(data)])); };
  device.receive = () => { if (device.online) { pull(); refresh(); } };
  server.devices.add(device);

  const pendingPaths = () => new Set(device.queue.flatMap(({ operations }) => operations.map(({ path }) => path)));
  function view(path) {
    let data = device.cache.get(path);
    for (const { operations } of device.queue) for (const operation of operations) {
      if (operation.path !== path) continue;
      try { data = written(data, operation); } catch { /* sera refusée par le serveur */ }
    }
    return data;
  }
  const allPaths = () => new Set([...device.cache.keys(), ...pendingPaths()]);

  async function send() {
    if (device.sending) return;
    device.sending = true;
    await null;
    while (device.online && device.queue.length) {
      const batch = device.queue[0];
      try {
        const next = new Map();
        for (const operation of batch.operations) next.set(operation.path, written(next.has(operation.path) ? next.get(operation.path) : server.documents.get(operation.path), operation));
        for (const [path, data] of next) {
          if (data === undefined) server.documents.delete(path);
          else server.documents.set(path, data);
        }
        server.writes += batch.operations.length;
        server.log.push(...batch.operations.map(({ path, kind }) => `${kind} ${path}`));
        device.queue.shift();
        for (const other of server.devices) other.receive();
        batch.resolve();
      } catch (error) {
        device.queue.shift();
        device.receive();
        batch.reject(error);
      }
      await null;
    }
    device.sending = false;
  }
  function commit(operations) {
    for (const operation of operations) if (operation.kind !== 'delete') { try { written(operation.kind === 'update' ? view(operation.path) ?? {} : view(operation.path), operation); } catch (error) { if (error.code === 'invalid-argument') throw error; } }
    const promise = new Promise((resolve, reject) => device.queue.push({ operations, resolve, reject }));
    device.queue.at(-1).done = promise;
    queueMicrotask(refresh);
    send();
    return promise;
  }

  const refOf = (path) => ({ type: 'document', path, id: path.split('/').at(-1) });
  const snapshotOf = (path, data = view(path)) => ({
    id: path.split('/').at(-1), ref: refOf(path), exists: () => data !== undefined, data: () => (data === undefined ? undefined : structuredClone(data)),
    metadata: { hasPendingWrites: pendingPaths().has(path), fromCache: !device.online },
  });
  const wherePasses = (data, [field, sign, value]) => {
    const found = valueAt(data, segmentsOf(field));
    return sign === '==' ? same(found, value) : Array.isArray(found) && found.includes(value);
  };
  const matching = ({ path, conditions = [] }) => [...allPaths()].filter((one) => one.startsWith(`${path}/`) && one.split('/').length === path.split('/').length + 1).sort()
    .map((one) => [one, view(one)]).filter(([, data]) => data !== undefined && conditions.every((condition) => wherePasses(data, condition)));
  const querySnapshot = (target, known = new Map()) => {
    const docs = matching(target).map(([path, data]) => snapshotOf(path, data));
    const changes = docs.filter((document) => !known.has(document.id) || known.get(document.id) !== JSON.stringify(document.data())).map((document) => ({ type: known.has(document.id) ? 'modified' : 'added', doc: document }));
    const removed = [...known.keys()].filter((id) => !docs.some((document) => document.id === id)).map((id) => ({ type: 'removed', doc: { id } }));
    return { docs, size: docs.length, docChanges: () => [...changes, ...removed], metadata: { hasPendingWrites: docs.some(({ metadata }) => metadata.hasPendingWrites), fromCache: !device.online } };
  };
  const needNetwork = () => { if (!device.online) throw Object.assign(new Error('client is offline'), { code: 'unavailable' }); };

  const api = {
    initializeApp: () => ({}), initializeAuth: () => ({}), browserLocalPersistence: null, browserPopupRedirectResolver: null, indexedDBLocalPersistence: null,
    GoogleAuthProvider: class {}, signInWithPopup: async () => {}, signOut: async () => {},
    onAuthStateChanged: (auth, listener) => { setTimeout(() => listener(user ?? null)); return () => {}; },
    initializeFirestore: () => ({}), persistentLocalCache: () => null, persistentMultipleTabManager: () => null,
    collection: (db, ...segments) => ({ type: 'collection', path: segments.join('/') }),
    doc: (parent, ...segments) => refOf(parent?.type === 'collection' ? [parent.path, ...(segments.length ? segments : [`auto${String(ids += 1).padStart(16, '0')}`])].join('/') : segments.join('/')),
    query: (source, ...conditions) => ({ ...source, conditions: [...(source.conditions ?? []), ...conditions] }),
    where: (field, sign, value) => [field, sign, value],
    deleteField: () => ({ [SENTINEL]: 'delete' }),
    arrayUnion: (...values) => ({ [SENTINEL]: 'union', values }),
    arrayRemove: (...values) => ({ [SENTINEL]: 'remove', values }),
    setDoc: async (ref, data, options) => commit([{ path: ref.path, kind: 'set', data, options }]),
    updateDoc: async (ref, data) => commit([{ path: ref.path, kind: 'update', data: Object.entries(data).map(([path, value]) => [segmentsOf(path), value]) }]),
    deleteDoc: async (ref) => commit([{ path: ref.path, kind: 'delete' }]),
    writeBatch: () => {
      const operations = [];
      return {
        set: (ref, data, options) => { operations.push({ path: ref.path, kind: 'set', data, options }); },
        update: (ref, data) => { operations.push({ path: ref.path, kind: 'update', data: Object.entries(data).map(([path, value]) => [segmentsOf(path), value]) }); },
        delete: (ref) => { operations.push({ path: ref.path, kind: 'delete' }); },
        commit: async () => commit(operations),
      };
    },
    /** Se résout quand les écritures faites jusqu'ici ont reçu leur réponse, acceptées ou non. */
    waitForPendingWrites: async () => { await Promise.allSettled(device.queue.map(({ done }) => done)); },
    getDoc: async (ref) => snapshotOf(ref.path),
    getDocFromServer: async (ref) => { needNetwork(); return snapshotOf(ref.path); },
    getDocs: async (target) => querySnapshot(target),
    getDocsFromServer: async (target) => { needNetwork(); return querySnapshot(target); },
    /** Comme en vrai : demande le réseau, et recommence si un document lu a changé entre-temps. */
    runTransaction: async (db, body) => {
      needNetwork();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const read = new Map();
        const operations = [];
        const result = await body({
          get: async (ref) => { const data = server.documents.get(ref.path); read.set(ref.path, JSON.stringify(data)); return { exists: () => data !== undefined, data: () => (data === undefined ? undefined : structuredClone(data)) }; },
          set: (ref, data, options) => { operations.push({ path: ref.path, kind: 'set', data, options }); },
          update: (ref, data) => { operations.push({ path: ref.path, kind: 'update', data: Object.entries(data).map(([path, value]) => [segmentsOf(path), value]) }); },
          delete: (ref) => { operations.push({ path: ref.path, kind: 'delete' }); },
        });
        needNetwork();
        if ([...read].some(([path, data]) => JSON.stringify(server.documents.get(path)) !== data)) continue;
        for (const operation of operations) {
          const next = written(server.documents.get(operation.path), operation);
          if (next === undefined) server.documents.delete(operation.path);
          else server.documents.set(operation.path, next);
        }
        server.writes += operations.length;
        for (const other of server.devices) other.receive();
        return result;
      }
      throw Object.assign(new Error('transaction contention'), { code: 'aborted' });
    },
    onSnapshot: (target, ...rest) => {
      const listener = rest.find((argument) => typeof argument === 'function');
      let known = null;
      let shown = null;
      const tell = () => {
        if (target.type === 'document') {
          const snapshot = snapshotOf(target.path);
          const key = JSON.stringify([snapshot.data(), snapshot.metadata]);
          if (key !== shown) { shown = key; listener(snapshot); }
          return;
        }
        const snapshot = querySnapshot(target, known ?? new Map());
        const key = JSON.stringify([snapshot.docs.map((document) => [document.id, document.data(), document.metadata]), snapshot.metadata]);
        if (key === shown) return;
        shown = key;
        known = new Map(snapshot.docs.map((document) => [document.id, JSON.stringify(document.data())]));
        listener(snapshot);
      };
      device.listeners.add(tell);
      setTimeout(() => { if (device.listeners.has(tell)) tell(); });
      return () => device.listeners.delete(tell);
    },
  };
  if (online) pull();
  return {
    api,
    cut() { device.online = false; refresh(); },
    async reconnect() { device.online = true; await send(); device.receive(); },
    /** L'application redémarre : Firestore renverra ses lots, mais le code qui attendait leur réponse n'existe plus. */
    restart() { for (const batch of device.queue) { batch.resolve = () => {}; batch.reject = () => {}; } },
    pending: () => device.queue.length,
  };
}
