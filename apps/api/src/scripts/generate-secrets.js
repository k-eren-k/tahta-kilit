import { randomBytes } from 'node:crypto';
import { generateKeyPair } from '@tahta/protocol/keys.js';

const pair = generateKeyPair();
console.log(`SCHOOL_PRIVATE_KEY=${pair.privateKey}`);
console.log(`ACCESS_TOKEN_SECRET=${randomBytes(32).toString('base64url')}`);
