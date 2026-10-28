import { openDatabase } from '../db/index.js';

const database = await openDatabase({ mongoUri: process.env.MONGODB_URI, mongoDb: process.env.MONGODB_DB });
console.log(`İndeksler hazır (${database.kind})`);
await database.close();
