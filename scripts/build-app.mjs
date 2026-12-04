import { readFile, readdir, writeFile } from 'node:fs/promises';

const files = (await readdir('src/app')).filter((name) => name.endsWith('.js')).sort();
const parts = [];
for (const file of files) {
  parts.push(`// ---- ${file} ----\n${(await readFile(`src/app/${file}`, 'utf8')).replace(/\r\n/g, '\n').replace(/\s+$/, '')}`);
}
const header = '/* Generated from src/app/*.js by scripts/build-app.mjs. Edit the source parts, not this file. */\n\n';
await writeFile('src/main.js', `${header}${parts.join('\n\n')}\n`, 'utf8');
console.log(`src/main.js built from ${files.length} source parts`);
