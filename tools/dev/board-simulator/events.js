import { join } from 'node:path';
import { readJson, removeFile, writeJson } from './store.js';

const MAX_QUEUED = 500;

export function createEventQueue(directory) {
  const file = join(directory, 'event-queue.json');

  return {
    push(event) {
      const list = readJson(file, []);
      list.push(event);
      writeJson(file, list.slice(-MAX_QUEUED));
    },
    all: () => readJson(file, []),
    clear: () => removeFile(file),
  };
}
