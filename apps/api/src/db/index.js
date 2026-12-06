import { COLLECTIONS, INDEXES } from './collections.js';
import { createMemoryEngine } from './memory-engine.js';
import { createMongoEngine } from './mongo-engine.js';

export async function ensureIndexes(engine) {
  for (const index of INDEXES) {
    await engine.createIndex(index.collection, index.keys, index.options || {});
  }
}

export async function openDatabase({ mongoUri, mongoDb = 'tahtakilit', dataFile = null, indexes = true } = {}) {
  const engine = mongoUri ? await createMongoEngine({ uri: mongoUri, dbName: mongoDb }) : createMemoryEngine({ file: dataFile });
  if (indexes) await ensureIndexes(engine);
  const repository = { kind: engine.kind, ping: () => engine.ping(), close: () => engine.close() };
  for (const [property, name] of Object.entries(COLLECTIONS)) repository[property] = engine.collection(name);
  return repository;
}
