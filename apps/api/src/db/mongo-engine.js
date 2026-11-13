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

export async function createMongoEngine({ uri, dbName }) {
  const client = new MongoClient(uri, {
    maxPoolSize: 10,
    minPoolSize: 1,
    serverSelectionTimeoutMS: 10_000,
    connectTimeoutMS: 10_000,
    socketTimeoutMS: 25_000,
    retryReads: true,
    retryWrites: true,
  });
  await client.connect();
  const database = client.db(dbName);

  function collection(name) {
    const target = database.collection(name);
    return {
      find: (filter = {}, options = {}) => applyOptions(target.find(filter, { projection: PROJECTION }), options).toArray(),
      findOne: (filter = {}, options = {}) => target.findOne(filter, { projection: PROJECTION, sort: options.sort }),
      insert: (document) => target.insertOne({ ...document }).then(() => undefined, translate),
      update: (filter, update) => target.updateOne(filter, update).then((result) => ({ matched: result.matchedCount })),
      updateMany: (filter, update) => target.updateMany(filter, update).then((result) => ({ matched: result.matchedCount })),
      findOneAndUpdate: (filter, update, options = {}) =>
        target.findOneAndUpdate(filter, update, { returnDocument: 'after', sort: options.sort }).then(withoutId),
      delete: (filter = {}) => target.deleteMany(filter).then((result) => ({ deleted: result.deletedCount })),
      count: (filter = {}) => target.countDocuments(filter),
    };
  }

  return {
    kind: 'mongodb',
    collection,
    async createIndex(name, keys, options = {}) {
      try {
        await database.collection(name).createIndex(keys, options);
      } catch (error) {
        const unsupportedTtl = error.code === NOT_IMPLEMENTED_CODE && 'expireAfterSeconds' in options;
        if (!unsupportedTtl) throw error;
      }
    },
    close: () => client.close(),
  };
}
