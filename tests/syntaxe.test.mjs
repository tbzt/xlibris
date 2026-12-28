// Tous les modules se lisent (S152) : les écrans, que les autres tests n'importent pas, compris. Une variable déclarée deux fois
// suffisait à ce que l'application ne s'ouvre plus, tests au vert.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const ROOT = fileURLToPath(new URL('../js/', import.meta.url));
const files = readdirSync(ROOT, { recursive: true }).filter((file) => file.endsWith('.js'));

test('Tous les modules de js/ se lisent sans erreur, et chaque import nommé existe', () => {
  const script = `
    const { SourceTextModule } = require('node:vm'); const { readFileSync } = require('node:fs'); const path = require('node:path');
    const root = process.argv[1]; const files = JSON.parse(process.argv[2]); const wrong = []; const code = new Map();
    for (const file of files) { const text = readFileSync(root + file, 'utf8'); code.set(path.normalize(file), text);
      try { new SourceTextModule(text, { identifier: file }); } catch (error) { wrong.push(file + ' : ' + error.message); } }
    for (const [file, text] of code) for (const [, names, from] of text.matchAll(/^import \\{([^}]+)\\} from '(\\.[^']+)'/gm)) {
      const target = code.get(path.normalize(path.join(path.dirname(file), from))); if (!target) { wrong.push(file + ' : ' + from + ' introuvable'); continue; }
      for (const name of names.split(',').map((one) => one.trim().split(' as ')[0]).filter(Boolean)) {
        const direct = new RegExp('^export (?:async )?(?:const|let|function\\\\*?|class) ' + name.replace('$', '\\\\$') + '\\\\b', 'm').test(target);
        const listed = [...target.matchAll(/^export \\{([^}]+)\\}/gm)].some(([, list]) => list.split(',').some((one) => one.trim().split(' as ').at(-1) === name));
        if (!direct && !listed) wrong.push(file + ' : ' + name + ' absent de ' + from);
      } }
    console.log(JSON.stringify(wrong));`;
  const out = execFileSync(process.execPath, ['--no-warnings', '--experimental-vm-modules', '-e', script, ROOT, JSON.stringify(files)], { encoding: 'utf8' });
  assert.ok(files.length > 100);
  assert.deepEqual(JSON.parse(out), []);
});
