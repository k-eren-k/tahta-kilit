import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Query } from 'mingo';
import { update as applyUpdate } from 'mingo/updater';
import { DuplicateKeyError } from './errors.js';

const SAVE_DELAY_MS = 200;

function loadSnapshot(file) {
  if (!file || !existsSync(file)) return {};
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSnapshot(file, tables) {
  try {
    mkdirSync(dirname(file), { recursive: true });
    const data = JSON.stringify(Object.fromEntries(tables));
    const temporary = `${file}.${process.pid}.tmp`;
    writeFileSync(temporary, data, { mode: 0o600 });
    try {
      renameSync(temporary, file);
    } catch {
      writeFileSync(file, data, { mode: 0o600 });
    }
  } catch {
    return;
  }
}

function matches(filter, rows) {
  return new Query(filter || {}).find(rows);
}

function cursorFor(filter, rows, options) {
  let cursor = matches(filter, rows);
  if (options.sort) cursor = cursor.sort(options.sort);
  if (options.skip) cursor = cursor.skip(options.skip);
  if (options.limit) cursor = cursor.limit(options.limit);
  return cursor.all();
}

export function createMemoryEngine({ file = null } = {}) {
  const tables = new Map(Object.entries(loadSnapshot(file)));
  const uniques = new Map();
  let timer = null;

  function rows(name) {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name);
  }

  function changed() {
    if (!file || timer) return;
    timer = setTimeout(flush, SAVE_DELAY_MS);
    timer.unref();
  }

  function flush() {
    if (timer) clearTimeout(timer);
    timer = null;
    if (file) writeSnapshot(file, tables);
  }

  function assertUnique(name, document, ignore = null) {
    for (const keys of uniques.get(name) || []) {
      const clash = rows(name).some((row) => row !== ignore && keys.every((key) => row[key] === document[key]));
      if (clash) throw new DuplicateKeyError();
    }
  }

  function collection(name) {
    return {
      async find(filter = {}, options = {}) {
        return structuredClone(cursorFor(filter, rows(name), options));
      },
      async findOne(filter = {}, options = {}) {
        const found = cursorFor(filter, rows(name), { ...options, limit: 1 })[0];
        return found ? structuredClone(found) : null;
      },
      async insert(document) {
        const copy = structuredClone(document);
        assertUnique(name, copy);
        rows(name).push(copy);
        changed();
      },
      async update(filter, update) {
        const target = cursorFor(filter, rows(name), { limit: 1 })[0];
        if (!target) return { matched: 0 };
        applyUpdate(target, update);
        changed();
        return { matched: 1 };
      },
      async updateMany(filter, update) {
        const targets = matches(filter, rows(name)).all();
        targets.forEach((target) => applyUpdate(target, update));
        changed();
        return { matched: targets.length };
      },
      async findOneAndUpdate(filter, update, options = {}) {
        const target = cursorFor(filter, rows(name), { sort: options.sort, limit: 1 })[0];
        if (!target) return null;
        applyUpdate(target, update);
        changed();
        return structuredClone(target);
      },
      async delete(filter = {}) {
        const doomed = new Set(matches(filter, rows(name)).all());
        tables.set(name, rows(name).filter((row) => !doomed.has(row)));
        changed();
        return { deleted: doomed.size };
      },
      async count(filter = {}) {
        return matches(filter, rows(name)).all().length;
      },
    };
  }

  return {
    kind: 'memory',
    async ping() {},
    collection,
    async createIndex(name, keys, options = {}) {
      if (!options.unique) return;
      const list = uniques.get(name) || [];
      list.push(Object.keys(keys));
      uniques.set(name, list);
    },
    async close() {
      flush();
    },
  };
}
