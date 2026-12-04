import { mkdir, readFile, writeFile } from 'node:fs/promises';

const lines = (await readFile('src/main.js', 'utf8')).replace(/\r\n/g, '\n').split('\n');
const ranges = [
  ['00-core-scene.js', 1, 481],
  ['10-ruler.js', 482, 1794],
  ['20-layout-help.js', 1795, 2089],
  ['30-model-materials.js', 2090, 2282],
  ['40-elements-history.js', 2283, 2602],
  ['50-picking-hover.js', 2603, 2968],
  ['60-beam.js', 2969, 3882],
  ['70-selection.js', 3883, 4136],
  ['80-elements-panel.js', 4137, 5446],
  ['85-ui-events.js', 5447, 6041],
  ['90-facade-rows.js', 6042, 6948],
  ['91-facade-mode.js', 6949, 8017],
  ['99-render-loop.js', 8018, lines.length],
];

await mkdir('src/app', { recursive: true });
for (const [name, start, end] of ranges) {
  const content = lines.slice(start - 1, end).join('\n');
  await writeFile(`src/app/${name}`, `${content}\n`, 'utf8');
}
console.log('source parts written', ranges.length);
