import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const GIT_SUBFOLDERS = [join('usr', 'bin', 'openssl.exe'), join('mingw64', 'bin', 'openssl.exe'), join('mingw32', 'bin', 'openssl.exe')];
const FIXED_FOLDERS = ['C:\\Program Files\\Git', 'C:\\Program Files (x86)\\Git'];
const COMPATIBLE_FLAGS = ['-keypbe', 'PBE-SHA1-3DES', '-certpbe', 'PBE-SHA1-3DES', '-macalg', 'SHA1'];

export function gitRootFromExecPath(execPath) {
  const parts = String(execPath || '').trim().split(/[\\/]+/);
  const index = parts.findIndex((part) => part.toLowerCase() === 'mingw64' || part.toLowerCase() === 'mingw32');
  if (index <= 0) return '';
  return parts.slice(0, index).join('\\');
}

export function opensslCandidates(gitExecPath) {
  const roots = [gitRootFromExecPath(gitExecPath), ...FIXED_FOLDERS].filter(Boolean);
  const files = roots.flatMap((root) => GIT_SUBFOLDERS.map((sub) => join(root, sub)));
  return ['openssl', ...files];
}

function works(command) {
  const result = spawnSync(command, ['version'], { encoding: 'utf8' });
  return result.status === 0;
}

export function findOpenssl(exists = existsSync, probe = works) {
  const git = spawnSync('git', ['--exec-path'], { encoding: 'utf8' });
  const candidates = opensslCandidates(git.status === 0 ? git.stdout : '');
  return candidates.find((candidate) => (candidate === 'openssl' || exists(candidate)) && probe(candidate)) || null;
}

function runOpenssl(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  return { ok: result.status === 0, output: `${result.stdout || ''}${result.stderr || ''}` };
}

const REQUEST_CONFIG = ['[req]', 'distinguished_name = dn', 'prompt = no', 'x509_extensions = ext', '[dn]', 'CN = TahtaKilit', '[ext]', 'basicConstraints = CA:FALSE'].join('\n');

export function createKeystore({ opensslPath, directory, alias, password }) {
  writeFileSync(join(directory, 'req.cnf'), REQUEST_CONFIG);
  const made = runOpenssl(opensslPath, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-config', 'req.cnf', '-keyout', 'key.pem', '-out', 'cert.pem', '-days', '10000'], directory);
  if (!made.ok) return { ok: false, output: made.output };
  const base = ['pkcs12', '-export', '-inkey', 'key.pem', '-in', 'cert.pem', '-name', alias, '-out', 'release.p12', '-passout', `pass:${password}`];
  const compatible = runOpenssl(opensslPath, [...base, ...COMPATIBLE_FLAGS], directory);
  if (compatible.ok) return { ok: true, file: join(directory, 'release.p12') };
  const plain = runOpenssl(opensslPath, base, directory);
  return plain.ok ? { ok: true, file: join(directory, 'release.p12') } : { ok: false, output: plain.output };
}
