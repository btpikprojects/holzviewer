import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const files = (await readdir('src/app')).filter((name) => name.endsWith('.js')).sort();
const parts = [];
for (const file of files) {
  parts.push(`// ---- ${file} ----\n${(await readFile(`src/app/${file}`, 'utf8')).replace(/\r\n/g, '\n').replace(/\s+$/, '')}`);
}
const header = '/* Generated from src/app/*.js by scripts/build-app.mjs. Edit the source parts, not this file. */\n\n';
const source = `${header}${parts.join('\n\n')}\n`;
await writeFile('src/main.js', source, 'utf8');

const buildId = createHash('sha256').update(source).digest('hex').slice(0, 10);
const indexHtml = await readFile('index.html', 'utf8');
const versionedHtml = indexHtml.replace(
  /src="src\/main\.js(?:\?v=[^"]*)?"/,
  `src="src/main.js?v=${buildId}"`,
);
if (versionedHtml !== indexHtml) await writeFile('index.html', versionedHtml, 'utf8');

console.log(`src/main.js built from ${files.length} source parts (v=${buildId})`);
