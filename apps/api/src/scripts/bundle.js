import { build } from 'esbuild';
import { resolve } from 'node:path';

const OPTIONAL_DRIVER_PACKAGES = ['kerberos', '@mongodb-js/zstd', '@aws-sdk/credential-providers', 'gcp-metadata', 'snappy', 'socks', 'aws4', 'mongodb-client-encryption'];
const ROOT = resolve(import.meta.dirname, '..', '..');
const OUTPUT = process.argv[2] ? resolve(process.argv[2]) : resolve(ROOT, 'api/index.js');

await build({
  entryPoints: [resolve(ROOT, 'src/vercel-handler.js')],
  outfile: OUTPUT,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: OPTIONAL_DRIVER_PACKAGES,
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  legalComments: 'none',
  logLevel: 'info',
});
