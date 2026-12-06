import { MongoClient } from 'mongodb';
import { DuplicateKeyError } from './errors.js';

const DUPLICATE_CODE = 11000;
const NOT_IMPLEMENTED_CODE = 238;
const PROJECTION = { _id: 0 };

function translate(error) {
  if (error && error.code === DUPLICATE_CODE) throw new DuplicateKeyError();
  throw error;
}

function withoutId(document) {
  if (!document) return null;
  const { _id, ...rest } = document;
  return rest;
}

function applyOptions(cursor, options) {
  let next = cursor;
  if (options.sort) next = next.sort(options.sort);
  if (options.skip) next = next.skip(options.skip);
  if (options.limit) next = next.limit(options.limit);
  return next;
}

function isTransientMongoError(error) {
  if (!error || error instanceof DuplicateKeyError || error.code === DUPLICATE_CODE) return false;
  const name = String(error.name || '');
  const message = String(error.message || '');
  return (
    name === 'MongoNetworkError' ||
    name === 'MongoNetworkTimeoutError' ||
    name.includes('ServerSelection') ||
    name.includes('Topology') ||
    name.includes('NotConnected') ||
    name.includes('PoolCleared') ||
    name.includes('ExpiredSession') ||
    /ECONNRESET|ETIMEDOUT|EPIPE|closed|topology|reconnect/i.test(message)
  );
}

export async function createMongoEngine({ uri, dbName }) {
  const clientOptions = {
    maxPoolSize: 5,
    minPoolSize: 0,
    maxIdleTimeMS: 30_000,
    heartbeatFrequencyMS: 10_000,
    serverSelectionTimeoutMS: 6_000,
    connectTimeoutMS: 6_000,
    socketTimeoutMS: 12_000,
    retryReads: true,
    retryWrites: true,
  };
  let client = null;
  let database = null;
  let connecting = null;

  async function connectFresh() {
    const previous = client;
    client = null;
    database = null;
    if (previous) previous.close().catch(() => null);
    const next = new MongoClient(uri, clientOptions);
    next.on('error', () => {});
    await next.connect();
    client = next;
    database = next.db(dbName);
  }

  async function reconnect() {
    if (!connecting) {
      connecting = connectFresh().finally(() => {
        connecting = null;
      });
    }
    return connecting;
  }

  await reconnect();

  async function withRetry(operation, readOnly = false) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        if (!database) await reconnect();
        return await operation();
      } catch (error) {
        if (error && error.code === DUPLICATE_CODE) throw new DuplicateKeyError();
        if (readOnly && attempt < 2 && isTransientMongoError(error)) {
          await reconnect().catch(() => null);
          continue;
        }
        throw error;
      }
    }
  }

  function collection(name) {
    const target = () => database.collection(name);
    return {
      find: (filter = {}, options = {}) => withRetry(() => applyOptions(target().find(filter, { projection: PROJECTION }), options).toArray(), true),
      findOne: (filter = {}, options = {}) => withRetry(() => target().findOne(filter, { projection: PROJECTION, sort: options.sort }), true),
      insert: (document) => withRetry(() => target().insertOne({
        ...document, ...(typeof document.id === 'string' ? { _id: document.id } : {}),
      }).then(() => undefined, translate)),
      update: (filter, update) => withRetry(() => target().updateOne(filter, update).then((result) => ({ matched: result.matchedCount }))),
      updateMany: (filter, update) => withRetry(() => target().updateMany(filter, update).then((result) => ({ matched: result.matchedCount }))),
      findOneAndUpdate: (filter, update, options = {}) =>
        withRetry(() => target().findOneAndUpdate(filter, update, { returnDocument: 'after', sort: options.sort }).then(withoutId)),
      delete: (filter = {}) => withRetry(() => target().deleteMany(filter).then((result) => ({ deleted: result.deletedCount }))),
      count: (filter = {}) => withRetry(() => target().countDocuments(filter), true),
    };
  }

  return {
    kind: 'mongodb',
    collection,
    async ping() {
      if (!database) await reconnect();
      await database.command({ ping: 1 }, { timeoutMS: 1800 });
    },
    async createIndex(name, keys, options = {}) {
      try {
        if (!database) await reconnect();
        await database.collection(name).createIndex(keys, options);
      } catch (error) {
        const unsupportedTtl = error.code === NOT_IMPLEMENTED_CODE && 'expireAfterSeconds' in options;
        if (!unsupportedTtl) throw error;
      }
    },
    close: () => (client ? client.close() : Promise.resolve()),
  };
}
