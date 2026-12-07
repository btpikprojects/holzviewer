import { test, expect } from '@playwright/test';

test('creates a JPEG thumbnail for an import', async ({ page }) => {
  await page.goto('/');

  const result = await page.evaluate(async () => {
    const { createPlaceholderThumbnail } = await import('/src/library/import/import-thumbnail.js');
    const blob = await createPlaceholderThumbnail('Test');
    return { type: blob.type, size: blob.size };
  });

  expect(result.type).toBe('image/jpeg');
  expect(result.size).toBeGreaterThan(1000);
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
    return {
      type: thumbnail.type,
      size: thumbnail.size,
      contexts,
      isPlaceholder: await toBase64(thumbnail) === await toBase64(placeholder),
    };
  });

  expect(result.type).toBe('image/jpeg');
  expect(result.size).toBeGreaterThan(1000);
  expect(result.contexts).toContain('webgl2');
  if (webgl) expect(result.isPlaceholder).toBe(false);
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
