// Copies the pictures the games use out of the Fluent Emoji set (MIT) into docs/art/pictures.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.join(import.meta.dirname, '..');
const set = createRequire(import.meta.url)('@iconify-json/fluent-emoji-flat/icons.json');
const out = path.join(root, 'docs/art/pictures');
fs.mkdirSync(out, { recursive: true });

const LISTS = {
  'docs/games/afterhours/nights.js': (m) => m.SNACKS.map((s) => s.picture),
};
const wanted = new Set(['cocktail-glass']);
for (const [file, names] of Object.entries(LISTS)) {
  if (fs.existsSync(path.join(root, file))) names(await import(path.join(root, file))).forEach((n) => wanted.add(n));
  else console.log(`not written yet: ${file}`);
}
const missing = [];
for (const name of wanted) {
  const icon = set.icons[name];
  if (icon) fs.writeFileSync(path.join(out, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${icon.width ?? set.width ?? 32} ${icon.height ?? set.height ?? 32}">${icon.body}</svg>`);
  else missing.push(name);
}
console.log(`${wanted.size - missing.length} pictures copied`);
if (missing.length) {
  console.error(`missing: ${missing.join(', ')}`);
  process.exit(1);
}
