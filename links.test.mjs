// node links.test.mjs -- every local file and #anchor that the pages, styles and scripts point to must exist.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const SITE = 'https://sca7r.github.io/Portfolio/', bad = []; let seen = 0;
const files = ['.', 'robots'].flatMap(d => readdirSync(d).filter(f => /\.(html|css|js|mjs)$/.test(f) && !f.includes('.test.')).map(f => join(d, f)));
const FIND = {
  html: t => [...t.matchAll(/\s(?:href|src|poster|content)="([^"]+)"|"image": "([^"]+)"/g)].map(m => m[1] ?? m[2]).concat([...t.matchAll(/srcset="([^"]+)"/g)].flatMap(m => m[1].split(',').map(s => s.trim().split(' ')[0]))),
  css: t => [...t.matchAll(/url\(["']?([^"')]+)/g)].map(m => m[1]),
  js: t => [...t.matchAll(/(?:from |import\()'(\.[^']+)'/g)].map(m => m[1]),
};
for (const file of files) for (let link of FIND[file.split('.').pop().replace('mjs', 'js')](readFileSync(file, 'utf8'))) {
  const own = link.startsWith(SITE); if (own) link = link.slice(SITE.length) || 'index.html';
  if (!own && (/^(https?|mailto|tel|data):/.test(link) || !/[./#]/.test(link) || /[ ,]/.test(link))) continue;      // other sites, and plain text in <meta content>
  const [path, anchor] = link.replace(/\?[^#]*/, '').split('#'), to = path ? normalize(own ? path : join(dirname(file), path)) : file; seen++;
  if (!existsSync(to)) bad.push(`${file}: ${link} is missing`);
  else if (anchor && !readFileSync(to, 'utf8').includes(`id="${anchor}"`)) bad.push(`${file}: no "${anchor}" in ${to}`);
}
if (bad.length || seen < 100) { console.error(bad.join('\n') || `only ${seen} links found: the search itself is broken`); process.exit(1); }
console.log(`${seen} links, all there`);
