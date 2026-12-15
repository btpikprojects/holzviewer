import { mkdir } from 'node:fs/promises';
import { build } from 'esbuild';

const entry = `
export * from 'three';
export { OrbitControls } from 'three/addons/controls/OrbitControls.js';
export { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
export { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
export { LineMaterial } from 'three/addons/lines/LineMaterial.js';
export { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
export { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
export { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
export { TGALoader } from 'three/addons/loaders/TGALoader.js';
export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
export { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
`;

await mkdir('vendor', { recursive: true });
await build({
  stdin: {
    contents: entry,
    resolveDir: process.cwd(),
    sourcefile: 'three-entry.js',
    loader: 'js',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  outfile: 'vendor/three-bundle.js',
  legalComments: 'inline',
  banner: {
    js: '/* three.js 0.187.0 + selected examples/jsm addons. Bundled locally. */',
  },
});
console.log('vendor/three-bundle.js written');
