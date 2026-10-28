export class DuplicateKeyError extends Error {
  constructor() {
    super('duplicate_key');
    this.code = 'duplicate_key';
  }
}
