// Writes dist/THIRD-PARTY-NOTICES.txt: the licence and notice files of every production package in the lock file.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
const packages = Object.entries(lock.packages)
  // Optional packages for other platforms are in the lock file but not installed.
  .filter(([path, info]) => path.startsWith('node_modules/') && !info.dev && existsSync(join(root, path)))
  .sort(([a], [b]) => a.localeCompare(b));
if (packages.length === 0) throw new Error('No production packages found in package-lock.json');

const sections = packages.map(([path, info]) => {
  const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
  const dir = join(root, path);
  const texts = readdirSync(dir)
    .filter((file) => /^(licen[sc]e|notice|copying)/i.test(file))
    .sort()
    .map((file) => readFileSync(join(dir, file), 'utf8').trim());
  // A package without a licence file still gets its declared licence listed.
  return [`${name} ${info.version}`, `License: ${info.license ?? 'see package'}`, '', ...texts].join('\n');
});

const header = 'Armanium includes the following third-party software and fonts.\n';
writeFileSync(join(root, 'dist', 'THIRD-PARTY-NOTICES.txt'), [header, ...sections].join('\n\n' + '-'.repeat(80) + '\n\n') + '\n');
console.log(`THIRD-PARTY-NOTICES.txt: ${packages.length} packages`);
