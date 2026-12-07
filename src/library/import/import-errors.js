export class LibraryImportError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'LibraryImportError';
    this.code = code;
    this.details = details;
  }
}
