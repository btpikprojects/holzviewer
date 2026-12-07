import { test, expect } from '@playwright/test';

test('creates a JPEG thumbnail for an import', async ({ page }) => {
  await page.goto('/');

  const result = await page.evaluate(async () => {
    const { createPlaceholderThumbnail } = await import('/src/library/import/import-thumbnail.js');
    const blob = await createPlaceholderThumbnail('Test');
    const bitmap = await globalThis.createImageBitmap(blob);
    return { type: blob.type, size: blob.size, width: bitmap.width, height: bitmap.height };
  });

  expect(result.type).toBe('image/jpeg');
  expect(result.size).toBeGreaterThan(1000);
  expect(result.width).toBe(800);
  expect(result.height).toBe(500);
});

test('renders the main model into a JPEG preview', async ({ page }) => {
  await page.goto('/');
  const webgl = await page.evaluate(() => Boolean(
    globalThis.document.createElement('canvas').getContext('webgl2'),
  ));

  const result = await page.evaluate(async () => {
    const module = await import('/src/library/import/import-thumbnail.js');
    const toFile = async (path, name) => {
      const response = await fetch(`/${path}`);
      return new File([await response.blob()], name);
    };
    const toBase64 = async (blob) => {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    };

    const files = [
      await toFile('tests/fixtures/gable/gable.obj', 'gable.obj'),
      await toFile('tests/fixtures/gable/gable.mtl', 'gable.mtl'),
    ];

    const contexts = [];
    const original = globalThis.HTMLCanvasElement.prototype.getContext;
    globalThis.HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
      contexts.push(type);
      return original.call(this, type, ...rest);
    };

    let thumbnail;
    try {
      thumbnail = await module.createProjectThumbnail({
        files,
        mainModel: files[0],
        projectName: 'Gable',
      });
    } finally {
      globalThis.HTMLCanvasElement.prototype.getContext = original;
    }

    const placeholder = await module.createPlaceholderThumbnail('Gable');
    const bitmap = await globalThis.createImageBitmap(thumbnail);
    return {
      type: thumbnail.type,
      size: thumbnail.size,
      width: bitmap.width,
      height: bitmap.height,
      contexts,
      isPlaceholder: await toBase64(thumbnail) === await toBase64(placeholder),
    };
  });

  expect(result.type).toBe('image/jpeg');
  expect(result.size).toBeGreaterThan(1000);
  expect(result.width).toBe(800);
  expect(result.height).toBe(500);
  expect(result.contexts).toContain('webgl2');
  if (webgl) expect(result.isPlaceholder).toBe(false);
});

test('waits for the remaining textures after one texture fails to load', async ({ page }) => {
  await page.goto('/');

  const result = await page.evaluate(async () => {
    const module = await import('/src/library/import/import-thumbnail.js');

    const swatch = globalThis.document.createElement('canvas');
    swatch.width = swatch.height = 8;
    const swatchContext = swatch.getContext('2d');
    swatchContext.fillStyle = '#ff0000';
    swatchContext.fillRect(0, 0, 8, 8);
    const goodBlob = await new Promise((resolve) => swatch.toBlob(resolve, 'image/png'));
    const goodFile = new File([goodBlob], 'good.png', { type: 'image/png' });
    const badFile = new File(['this is not an image'], 'bad.png', { type: 'image/png' });

    const OBJ = `mtllib two.mtl
o Good
v -2 0 0
v -1 0 0
v -1 1 0
v -2 1 0
vt 0 0
vt 1 0
vt 1 1
vt 0 1
usemtl Good
f 1/1 2/2 3/3 4/4
o Bad
v 1 0 0
v 2 0 0
v 2 1 0
v 1 1 0
usemtl Bad
f 5/1 6/2 7/3 8/4
`;
    const MTL = `newmtl Good
Kd 1 1 1
map_Kd good.png
newmtl Bad
Kd 1 1 1
map_Kd bad.png
`;

    const files = [
      new File([OBJ], 'two.obj', { type: 'text/plain' }),
      new File([MTL], 'two.mtl', { type: 'text/plain' }),
      goodFile,
      badFile,
    ];

    // Hold the valid texture until the corrupt one has already failed, so a
    // render that stops waiting after the error draws the valid quad black.
    const originalCreateObjectURL = globalThis.URL.createObjectURL;
    let goodUrl = null;
    globalThis.URL.createObjectURL = function createObjectURL(blob) {
      const url = originalCreateObjectURL.call(globalThis.URL, blob);
      if (blob === goodFile) goodUrl = url;
      return url;
    };

    const descriptor = Object.getOwnPropertyDescriptor(globalThis.HTMLImageElement.prototype, 'src');
    const held = [];
    const release = () => {
      for (const entry of held.splice(0)) descriptor.set.call(entry.image, entry.value);
    };
    Object.defineProperty(globalThis.HTMLImageElement.prototype, 'src', {
      configurable: true,
      get() {
        return descriptor.get.call(this);
      },
      set(value) {
        if (goodUrl && value === goodUrl) {
          held.push({ image: this, value });
          setTimeout(release, 250);
          return;
        }
        descriptor.set.call(this, value);
      },
    });

    let thumbnail;
    try {
      thumbnail = await module.createProjectThumbnail({
        files,
        mainModel: files[0],
        projectName: 'TwoTextures',
        timeoutMs: 20000,
      });
    } finally {
      release();
      Object.defineProperty(globalThis.HTMLImageElement.prototype, 'src', descriptor);
      globalThis.URL.createObjectURL = originalCreateObjectURL;
    }

    const bitmap = await globalThis.createImageBitmap(thumbnail);
    const probe = globalThis.document.createElement('canvas');
    probe.width = bitmap.width;
    probe.height = bitmap.height;
    const probeContext = probe.getContext('2d');
    probeContext.drawImage(bitmap, 0, 0);
    const { data } = probeContext.getImageData(0, 0, probe.width, probe.height);

    let redPixels = 0;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] > 120 && data[index + 1] < 80 && data[index + 2] < 80) redPixels += 1;
    }

    return { type: thumbnail.type, size: thumbnail.size, redPixels };
  });

  expect(result.type).toBe('image/jpeg');
  expect(result.size).toBeGreaterThan(1000);
  expect(result.redPixels).toBeGreaterThan(200);
});

test('falls back to the placeholder when the model cannot be rendered', async ({ page }) => {
  await page.goto('/');

  const result = await page.evaluate(async () => {
    const { createPlaceholderThumbnail, createProjectThumbnail } = await import(
      '/src/library/import/import-thumbnail.js'
    );
    const toBase64 = async (blob) => {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    };

    const broken = new File(['this is not a model'], 'broken.obj', { type: 'text/plain' });
    const thumbnail = await createProjectThumbnail({
      files: [broken],
      mainModel: broken,
      projectName: 'Broken',
    });
    const placeholder = await createPlaceholderThumbnail('Broken');

    return {
      type: thumbnail.type,
      size: thumbnail.size,
      isPlaceholder: await toBase64(thumbnail) === await toBase64(placeholder),
    };
  });

  expect(result.type).toBe('image/jpeg');
  expect(result.size).toBeGreaterThan(1000);
  expect(result.isPlaceholder).toBe(true);
});

test('falls back to the placeholder when the render times out', async ({ page }) => {
  await page.goto('/');

  const result = await page.evaluate(async () => {
    const { createPlaceholderThumbnail, createProjectThumbnail } = await import(
      '/src/library/import/import-thumbnail.js'
    );
    const toBase64 = async (blob) => {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    };

    const slow = { name: 'slow.obj', text: () => new Promise(() => {}) };
    const thumbnail = await createProjectThumbnail({
      files: [],
      mainModel: slow,
      projectName: 'Slow',
      timeoutMs: 250,
    });
    const placeholder = await createPlaceholderThumbnail('Slow');

    return {
      type: thumbnail.type,
      size: thumbnail.size,
      isPlaceholder: await toBase64(thumbnail) === await toBase64(placeholder),
    };
  });

  expect(result.type).toBe('image/jpeg');
  expect(result.isPlaceholder).toBe(true);
});
