import { pathToFileURL } from 'node:url';
import { issueKey, listKeys, revokeKey, showDrives } from './commands.js';
import { tr } from './tr.js';

export function parseArguments(argv) {
  const positional = [];
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item.startsWith('--')) {
      options[item.slice(2)] = argv[index + 1];
      index += 1;
    } else {
      positional.push(item);
    }
  }
  return { positional, options };
}

export async function run(argv) {
  const { positional, options } = parseArguments(argv);
  const [command, argument] = positional;
  if (command === 'drives') return showDrives();
  if (command === 'issue') return issueKey(options);
  if (command === 'list') return listKeys(options);
  if (command === 'revoke' && argument) return revokeKey(argument, options);
  return tr.usage;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2))
    .then((message) => console.log(message))
    .catch((error) => {
      console.error(tr.failed(error.message));
      process.exitCode = 1;
    });
}
