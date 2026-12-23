// Exécute firestore.rules sans émulateur (S79) : l'émulateur de Firebase demande Java, absent du poste.
//
// Ce n'est pas le moteur de Google : seule la partie du langage qu'utilise notre fichier est couverte, d'après sa documentation ; une
// construction inconnue lève une erreur au lieu d'être devinée. Il dit si la logique est la bonne, pas si la console l'acceptera.

const TOKEN = /\s+|\/\/[^\n]*|('(?:[^'\\]|\\.)*')|(\d+)|([A-Za-z_]\w*)|(\$\(|==|!=|<=|>=|&&|\|\||[{}()[\].,;:=<>!+/])/y;
function tokenize(text) {
  const tokens = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (!match) throw new Error(`Règles illisibles : « ${text.slice(at, at + 30)} »`);
    const [, string, number, name, sign] = match;
    if (string) tokens.push({ kind: 'string', value: string.slice(1, -1).replace(/\\(.)/g, '$1') });
    else if (number) tokens.push({ kind: 'number', value: Number(number) });
    else if (name) tokens.push({ kind: 'name', value: name });
    else if (sign) tokens.push({ kind: 'sign', value: sign });
  }
  return tokens;
}

function parse(text) {
  const tokens = tokenize(text);
  let at = 0;
  const peek = (value, ahead = 0) => tokens[at + ahead]?.value === value && tokens[at + ahead].kind !== 'string';
  const take = (value) => {
    const token = tokens[at];
    if (!token || (value != null && !peek(value))) throw new Error(`Attendu « ${value} », trouvé « ${token?.value} » (${tokens.slice(Math.max(0, at - 6), at + 3).map((t) => t.value).join(' ')})`);
    at += 1;
    return token.value;
  };
  const list = (end, item) => {
    const items = [];
    while (!peek(end)) {
      items.push(item());
      if (!peek(end)) take(',');
    }
    take(end);
    return items;
  };

  const binary = (next, signs) => () => {
    let left = next();
    while (signs.some((sign) => peek(sign))) left = { op: take(), left, right: next() };
    return left;
  };
  /** /databases/$(database)/documents/… */
  function path() {
    const parts = [];
    while (peek('/')) {
      take('/');
      if (peek('$(')) {
        take('$(');
        parts.push(expression());
        take(')');
      } else parts.push({ literal: take() });
    }
    return { path: parts };
  }
  function primary() {
    const token = tokens[at];
    if (peek('/')) return path();
    if (peek('(')) {
      take('(');
      const inside = expression();
      take(')');
      return inside;
    }
    if (peek('[')) { take('['); return { list: list(']', expression) }; }
    if (peek('{')) { take('{'); return { map: list('}', () => { const key = expression(); take(':'); return [key, expression()]; }) }; }
    if (token.kind === 'string' || token.kind === 'number') { at += 1; return { literal: token.value }; }
    if (token.kind !== 'name') throw new Error(`Expression inattendue : « ${token.value} »`);
    at += 1;
    if (['true', 'false', 'null'].includes(token.value)) return { literal: { true: true, false: false, null: null }[token.value] };
    return { name: token.value };
  }
  function postfix() {
    let node = primary();
    for (;;) {
      if (peek('.')) { take('.'); node = { member: node, key: take() }; }
      else if (peek('(')) { take('('); node = { call: node, args: list(')', expression) }; }
      else if (peek('[')) { take('['); node = { index: node, key: expression() }; take(']'); }
      else return node;
    }
  }
  const unary = () => (peek('!') ? (take('!'), { not: unary() }) : postfix());
  const sum = binary(unary, ['+']);
  const compare = binary(sum, ['==', '!=', '<', '>', '<=', '>=', 'in', 'is']);
  const both = binary(compare, ['&&']);
  const either = binary(both, ['||']);
  function expression() { return either(); }

  function block() {
    const scope = { functions: {}, allows: [], matches: [] };
    take('{');
    while (!peek('}')) {
      if (peek('match')) {
        take('match');
        const pattern = [];
        while (peek('/')) {
          take('/');
          if (peek('{')) {
            take('{');
            const name = take();
            const deep = peek('=');
            if (deep) { take('='); take(); /* ** est lu à part */ }
            take('}');
            pattern.push({ name, deep });
          } else pattern.push({ literal: take() });
        }
        scope.matches.push({ pattern, ...block() });
      } else if (peek('function')) {
        take('function');
        const name = take();
        take('(');
        const params = list(')', () => take());
        take('{');
        take('return');
        scope.functions[name] = { params, body: expression() };
        take(';');
        take('}');
      } else if (peek('allow')) {
        take('allow');
        const methods = [take()];
        while (peek(',')) { take(','); methods.push(take()); }
        take(':');
        take('if');
        scope.allows.push({ methods, when: expression() });
        take(';');
      } else throw new Error(`Bloc inattendu : « ${tokens[at].value} »`);
    }
    take('}');
    return scope;
  }
  take('rules_version'); take('='); take(); take(';');
  take('service'); take('cloud'); take('.'); take('firestore');
  return block();
}

// --- Évaluation ---

class Denied extends Error {} // une erreur d'évaluation refuse l'accès, sauf si l'autre branche d'un « || » l'accorde
const fail = (text) => { throw new Denied(text); };
const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Set) && !(value instanceof Path) && !(value instanceof Diff);
class Path { constructor(parts) { this.parts = parts; } }
class Diff { constructor(after, before) { Object.assign(this, { after, before }); } }

function same(a, b) {
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((value) => b.has(value));
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((value, index) => same(value, b[index]));
  if (isMap(a) && isMap(b)) return same(new Set(Object.keys(a)), new Set(Object.keys(b))) && Object.keys(a).every((key) => same(a[key], b[key]));
  return a === b;
}
const values = (list) => (list instanceof Set ? [...list] : Array.isArray(list) ? list : fail('liste attendue'));
const METHODS = {
  size: (value) => (typeof value === 'string' || Array.isArray(value) ? value.length : value instanceof Set ? value.size : isMap(value) ? Object.keys(value).length : fail('size')),
  lower: (value) => (typeof value === 'string' ? value.toLowerCase() : fail('lower')),
  matches: (value, pattern) => (typeof value === 'string' ? new RegExp(`^(?:${pattern})$`).test(value) : fail('matches')), // l'expression couvre tout le texte
  keys: (value) => (isMap(value) ? Object.keys(value) : fail('keys')),
  values: (value) => (isMap(value) ? Object.values(value) : fail('values')),
  toSet: (value) => new Set(values(value)),
  hasOnly: (value, allowed) => values(value).every((entry) => values(allowed).some((other) => same(entry, other))),
  get: (value, key, fallback) => (isMap(value) ? (Object.hasOwn(value, key) ? value[key] : fallback) : fail('get')),
  diff: (value, other) => (isMap(value) && isMap(other) ? new Diff(value, other) : fail('diff')),
  affectedKeys: ({ after, before }) => new Set([...Object.keys(after), ...Object.keys(before)].filter((key) => !Object.hasOwn(after, key) || !Object.hasOwn(before, key) || !same(after[key], before[key]))),
};

function evaluate(node, scope) {
  const run = (child) => evaluate(child, scope);
  if ('literal' in node) return node.literal;
  if (node.name) return Object.hasOwn(scope.vars, node.name) ? scope.vars[node.name] : fail(`${node.name} inconnu`);
  if (node.list) return node.list.map(run);
  if (node.map) return Object.fromEntries(node.map.map(([key, value]) => [run(key), run(value)]));
  if (node.path) return new Path(node.path.map((part) => String(run(part))));
  if (node.not) { const value = run(node.not); return typeof value === 'boolean' ? !value : fail('booléen attendu'); }
  if (node.member || node.index) {
    const target = run(node.member ?? node.index);
    const key = node.member ? node.key : run(node.key);
    if (Array.isArray(target) && Number.isInteger(key)) return key < target.length ? target[key] : fail('indice');
    return isMap(target) && Object.hasOwn(target, key) ? target[key] : fail(`${key} absent`);
  }
  if (node.call) {
    const args = node.args.map(run);
    if (node.call.member) {
      const method = METHODS[node.call.key];
      if (!method) throw new Error(`Méthode non couverte : ${node.call.key}`);
      return method(run(node.call.member), ...args);
    }
    const { name } = node.call;
    if (['get', 'exists', 'getAfter'].includes(name)) {
      const store = name === 'getAfter' ? scope.after : scope.db;
      const key = args[0].parts.slice(3).join('/'); // sans databases/(default)/documents
      scope.reads.add(`${name === 'getAfter' ? 'après ' : ''}${key}`);
      if (name === 'exists') return store.has(key);
      return store.has(key) ? { data: store.get(key) } : fail(`${key} n'existe pas`);
    }
    for (let level = scope.level; level; level = level.parent) {
      const found = level.functions[name];
      if (!found) continue;
      // Une fonction voit les variables de l'endroit où elle est écrite, et ses paramètres ; pas celles de qui l'appelle.
      return evaluate(found.body, { ...scope, level, vars: { ...level.vars, ...Object.fromEntries(found.params.map((param, index) => [param, args[index]])) } });
    }
    throw new Error(`Fonction inconnue : ${name}`);
  }
  const { op, left, right } = node;
  if (op === '&&' || op === '||') {
    const decisive = op === '||';
    let problem = null;
    for (const side of [left, right]) {
      try {
        const value = run(side);
        if (typeof value !== 'boolean') fail('booléen attendu');
        if (value === decisive) return decisive;
      } catch (error) {
        if (!(error instanceof Denied)) throw error;
        problem ??= error;
      }
    }
    if (problem) throw problem;
    return !decisive;
  }
  if (op === 'is') {
    const value = run(left);
    const tests = { string: typeof value === 'string', list: Array.isArray(value), map: isMap(value), bool: typeof value === 'boolean' };
    if (!Object.hasOwn(tests, right.name)) throw new Error(`Type non couvert : ${right.name}`);
    return tests[right.name];
  }
  const [a, b] = [run(left), run(right)];
  if (op === '==') return same(a, b);
  if (op === '!=') return !same(a, b);
  if (op === 'in') return isMap(b) ? Object.hasOwn(b, a) : values(b).some((entry) => same(entry, a));
  if (op === '+') return typeof a === 'string' && typeof b === 'string' ? a + b : typeof a === 'number' && typeof b === 'number' ? a + b : fail('addition');
  if (typeof a !== typeof b) fail('comparaison');
  return { '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[op];
}

/** Blocs dont le chemin convient, avec leurs variables et les fonctions visibles. */
function* matching(block, segments, parent) {
  for (const child of block.matches) {
    const vars = { ...parent.vars };
    let rest = segments;
    let fits = true;
    for (const part of child.pattern) {
      if (!rest.length) { fits = false; break; }
      if (part.literal != null) fits = part.literal === rest[0];
      else vars[part.name] = part.deep ? new Path(rest) : rest[0];
      if (!fits) break;
      rest = part.deep ? [] : rest.slice(1);
    }
    if (!fits) continue;
    const level = { functions: child.functions, vars, parent };
    if (!rest.length) yield { child, level };
    yield* matching(child, rest, level);
  }
}

const WRITES = ['create', 'update', 'delete'];
export const MAX_READS = 10; // get(), exists() et getAfter() par requête simple (20 pour un lot)

/** Base d'essai soumise aux règles. documents : { chemin: données }. */
export function rulesDatabase(text, documents = {}) {
  const tree = parse(text.replaceAll('=**}', '=tout}'));
  const db = new Map(Object.entries(structuredClone(documents)));

  /** true si l'une des règles « allow » accorde method sur le document. auth : { uid, email, verified } ou null. */
  function allowed(auth, method, key, { data, after = db } = {}) {
    const token = auth && { uid: auth.uid, token: { email: auth.email ?? '', email_verified: auth.verified !== false } };
    const existing = db.has(key) ? { data: db.get(key) } : null;
    const root = { functions: tree.functions, vars: { request: { auth: token, method, ...(data ? { resource: { data } } : {}) }, resource: existing }, parent: null };
    for (const { child, level } of matching(tree, ['databases', '(default)', 'documents', ...key.split('/')], root)) {
      for (const { methods, when } of child.allows) {
        if (!methods.some((name) => name === method || (name === 'read' && ['get', 'list'].includes(method)) || (name === 'write' && WRITES.includes(method)))) continue;
        const reads = new Set();
        try {
          if (evaluate(when, { vars: level.vars, level, db, after, reads }) === true) {
            if (reads.size > MAX_READS) throw new Error(`${key} : ${reads.size} lectures dans les règles`);
            return true;
          }
        } catch (error) {
          if (!(error instanceof Denied)) throw error;
        }
      }
    }
    return false;
  }

  return {
    db,
    get: (auth, key) => allowed(auth, 'get', key),
    /** Une requête est refusée en entier si un seul document qu'elle pourrait rendre l'est. */
    list(auth, collection, where = () => true) {
      const keys = [...db.keys()].filter((key) => key.startsWith(`${collection}/`) && key.split('/').length === collection.split('/').length + 1 && where(db.get(key)));
      return keys.every((key) => allowed(auth, 'list', key));
    },
    /** Lot d'écritures : [{ key, data } | { key, delete: true }]. Tout ou rien ; enregistré s'il est permis. */
    write(auth, ...operations) {
      const after = new Map(db);
      for (const { key, data, delete: gone } of operations) if (gone) after.delete(key); else after.set(key, structuredClone(data));
      const fine = operations.every(({ key, data, delete: gone }) => allowed(auth, gone ? 'delete' : db.has(key) ? 'update' : 'create', key, { data: gone ? null : data, after }));
      if (fine) {
        db.clear();
        for (const [key, data] of after) db.set(key, data);
      }
      return fine;
    },
  };
}
