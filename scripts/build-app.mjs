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

const appCss = await readFile('styles/app.css', 'utf8');
const cssFiles = [...appCss.matchAll(/@import\s+"\.\/([^"?]+)(?:\?[^"]*)?";/g)].map((match) => match[1]);
let cssBundle = '/* Generated from the files imported by styles/app.css. Edit the source CSS files, not this bundle. */\n\n';
for (const file of cssFiles) {
  const css = (await readFile(`styles/${file}`, 'utf8')).replace(/\r\n/g, '\n').replace(/\s+$/, '');
  cssBundle += `/* ---- ${file} ---- */\n${css}\n\n`;
}
await writeFile('styles/app.bundle.css', cssBundle, 'utf8');

const buildId = createHash('sha256').update(`${source}\n${cssBundle}`).digest('hex').slice(0, 10);
const indexHtml = await readFile('index.html', 'utf8');
const versionedHtml = indexHtml
  .replace(
    /href="styles\/app(?:\.bundle)?\.css(?:\?v=[^"]*)?"/,
    `href="styles/app.bundle.css?v=${buildId}"`,
  )
  .replace(
    /src="src\/main\.js(?:\?v=[^"]*)?"/,
    `src="src/main.js?v=${buildId}"`,
  );
if (versionedHtml !== indexHtml) await writeFile('index.html', versionedHtml, 'utf8');

console.log(`src/main.js built from ${files.length} source parts (v=${buildId})`);
console.log(`styles/app.bundle.css built from ${cssFiles.length} CSS parts (v=${buildId})`);
