export const IMPORT_LIMITS = {
  maxFiles: 500,
  maxBlobBytes: 95 * 1024 * 1024,
  warnTotalBytes: 300 * 1024 * 1024,
  maxTotalBytes: 500 * 1024 * 1024,
};

const MODEL_EXTENSIONS = new Set(['dae', 'obj']);
const TEXT_EXTENSIONS = new Set(['dae', 'obj', 'mtl', 'xml']);
const NUMBER_PATTERN = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;

export function fileBaseName(path) {
  const parts = String(path ?? '').split(/[\\/]/);
  return parts[parts.length - 1] || '';
}

export function analyzeImportFiles(files, { mainModelName = null } = {}) {
  const list = Array.from(files || []);
  const errors = [];
  const warnings = [];

  const models = list.filter((entry) => isModelFile(entry.name));
  models.sort(compareModels);
  const assets = list.filter((entry) => !isModelFile(entry.name));

  let mainModel = null;
  if (!models.length) {
    errors.push('NO_MODEL_FOUND: The folder contains no .dae or .obj model.');
  } else if (mainModelName !== null) {
    mainModel = models.find((entry) => (
      entry.name === mainModelName || entry.webkitRelativePath === mainModelName
    )) || null;
    if (!mainModel) {
      errors.push(
        `MAIN_MODEL_NOT_FOUND: The selected main model "${mainModelName}" is not in the folder.`,
      );
    }
  } else {
    mainModel = models[0];
  }

  const skippedModels = mainModel
    ? models.filter((entry) => entry !== mainModel)
    : [];
  for (const entry of skippedModels) {
    warnings.push(
      `SKIPPED_MODEL: "${entry.name}" is not the main model and will not be imported.`,
    );
  }

  const duplicateNames = findDuplicateNames(list);
  if (duplicateNames.length) {
    errors.push(`DUPLICATE_NAMES: Duplicate file names: ${duplicateNames.join(', ')}.`);
  }

  for (const entry of list) {
    const name = entry.name || '(unnamed file)';
    const size = sizeOf(entry);
    if (size <= IMPORT_LIMITS.maxBlobBytes) continue;

    if (isTextFile(name)) {
      warnings.push(
        `TEXT_FILE_LARGE: "${name}" is ${formatMegabytes(size)}; it will be compressed before encryption.`,
      );
    } else {
      errors.push(
        `FILE_TOO_LARGE: "${name}" is ${formatMegabytes(size)}; the maximum file size is ${formatMegabytes(IMPORT_LIMITS.maxBlobBytes)}.`,
      );
    }
  }

  const totalBytes = list.reduce((total, entry) => total + sizeOf(entry), 0);
  if (list.length > IMPORT_LIMITS.maxFiles) {
    errors.push(
      `TOO_MANY_FILES: ${list.length} files selected; the limit is ${IMPORT_LIMITS.maxFiles}.`,
    );
  }
  if (totalBytes > IMPORT_LIMITS.maxTotalBytes) {
    errors.push(
      `TOTAL_SIZE_TOO_LARGE: The selected files are ${formatMegabytes(totalBytes)}; the maximum is ${formatMegabytes(IMPORT_LIMITS.maxTotalBytes)}.`,
    );
  } else if (totalBytes > IMPORT_LIMITS.warnTotalBytes) {
    warnings.push(
      `TOTAL_SIZE_WARNING: The selected files are ${formatMegabytes(totalBytes)}, above the ${formatMegabytes(IMPORT_LIMITS.warnTotalBytes)} warning threshold.`,
    );
  }

  return {
    models,
    mainModel,
    skippedModels,
    assets,
    totalBytes,
    duplicateNames,
    warnings,
    errors,
    canImport: errors.length === 0 && mainModel !== null,
    requiresConfirmation: totalBytes > IMPORT_LIMITS.warnTotalBytes,
  };
}

export function collectTextureReferences(options = {}) {
  const daeText = typeof options.daeText === 'string' ? options.daeText : '';
  const mtlTexts = Array.isArray(options.mtlTexts) ? options.mtlTexts : [];
  const references = [];
  const seen = new Set();

  const addReference = (value) => {
    const name = referenceBaseName(value);
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    references.push(name);
  };

  const imageBodies = [];
  const imagePattern = /<image\b[^>]*>([\s\S]*?)<\/image>/gi;
  let imageMatch = imagePattern.exec(daeText);
  while (imageMatch) {
    imageBodies.push(imageMatch[1]);
    imageMatch = imagePattern.exec(daeText);
  }

  const initFromSources = imageBodies.length ? imageBodies : [daeText];
  for (const source of initFromSources) {
    const initFrom = /<init_from\b[^>]*>([\s\S]*?)<\/init_from>/gi;
    let match = initFrom.exec(source);
    while (match) {
      addReference(match[1]);
      match = initFrom.exec(source);
    }
  }

  for (const source of mtlTexts) {
    if (typeof source !== 'string') continue;
    for (const line of source.split(/\r?\n/)) {
      const value = mtlTextureValue(line);
      if (value) addReference(value);
    }
  }

  return references;
}

export function missingTextureNames(references, files) {
  const available = new Set();
  for (const entry of Array.from(files || [])) {
    const name = fileBaseName(entry?.name || entry?.webkitRelativePath || '');
    if (name) available.add(name.toLowerCase());
  }

  const missing = [];
  const seen = new Set();
  for (const reference of Array.from(references || [])) {
    const name = referenceBaseName(reference);
    if (!name) continue;
    const key = name.toLowerCase();
    if (available.has(key) || seen.has(key)) continue;
    seen.add(key);
    missing.push(name);
  }
  return missing;
}

function extensionOf(name) {
  const match = /\.([^./\\]+)$/.exec(String(name || ''));
  return match ? match[1].toLowerCase() : '';
}

function isModelFile(name) {
  return MODEL_EXTENSIONS.has(extensionOf(name));
}

function isTextFile(name) {
  return TEXT_EXTENSIONS.has(extensionOf(name));
}

function relativePath(entry) {
  return String(entry?.webkitRelativePath || entry?.name || '').replace(/\\/g, '/');
}

function sizeOf(entry) {
  return Number(entry?.size) || 0;
}

function pathDepth(entry) {
  return relativePath(entry).split('/').filter(Boolean).length;
}

function compareModels(a, b) {
  const extensionOrder = Number(extensionOf(b.name) === 'dae') - Number(extensionOf(a.name) === 'dae');
  if (extensionOrder) return extensionOrder;

  const depthOrder = pathDepth(a) - pathDepth(b);
  if (depthOrder) return depthOrder;

  const sizeOrder = sizeOf(b) - sizeOf(a);
  if (sizeOrder) return sizeOrder;

  const nameA = String(a.name || '');
  const nameB = String(b.name || '');
  if (nameA < nameB) return -1;
  if (nameA > nameB) return 1;
  return 0;
}

function findDuplicateNames(files) {
  const counts = new Map();
  for (const entry of files) {
    const name = fileBaseName(entry.name || entry.webkitRelativePath || '');
    const key = name.toLowerCase();
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { name, count: 1 });
  }
  return [...counts.values()]
    .filter((entry) => entry.count > 1)
    .map((entry) => entry.name);
}

function formatMegabytes(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
}

function referenceBaseName(value) {
  let text = String(value ?? '').trim();
  if (!text) return '';
  text = text.replace(/^["']+/, '').replace(/["']+$/, '');
  try {
    text = decodeURIComponent(text);
  } catch {
    // Keep the raw value when it is not valid percent-encoding.
  }
  return fileBaseName(text).trim();
}

function mtlTextureValue(line) {
  const match = /^\s*map_[A-Za-z0-9_]+\s+(.+?)\s*$/i.exec(line);
  if (!match) return '';

  const tokens = match[1].split(/\s+/);
  let index = 0;
  while (index < tokens.length && tokens[index].startsWith('-')) {
    const option = tokens[index].toLowerCase();
    index += 1;
    if (option === '-mm') {
      index += 2;
    } else if (option === '-o' || option === '-s' || option === '-t') {
      let values = 0;
      while (index < tokens.length && values < 3 && NUMBER_PATTERN.test(tokens[index])) {
        index += 1;
        values += 1;
      }
    } else {
      index += 1;
    }
  }
  return tokens.slice(index).join(' ');
}
