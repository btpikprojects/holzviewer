import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const files = [
  ['@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2', 'manrope-latin.woff2'],
  ['@fontsource-variable/manrope/files/manrope-cyrillic-wght-normal.woff2', 'manrope-cyrillic.woff2'],
  ['@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', 'jetbrains-mono-latin.woff2'],
  ['@fontsource-variable/jetbrains-mono/files/jetbrains-mono-cyrillic-wght-normal.woff2', 'jetbrains-mono-cyrillic.woff2'],
];

await mkdir('styles/fonts', { recursive: true });
for (const [source, target] of files) {
  await copyFile(join('node_modules', source), join('styles/fonts', target));
}
console.log('local fonts copied to styles/fonts');
