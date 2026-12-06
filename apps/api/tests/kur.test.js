import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { interpret, waitForHealth } from '../../../tools/deploy/health.js';
import { createState, homeStateFile, mongoUriProblem, projectUrl, randomText } from '../../../tools/deploy/state.js';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareDeployDir } from '../../../tools/deploy/deploy-dir.js';
import { createVercel, parseUsername, productionEnv } from '../../../tools/deploy/vercel.js';

describe('kurulum betiği', () => {
  it('üretilen durum geçerli ve üretim kipinde API açılır', async () => {
    const state = createState();
    assert.match(state.projectName, /^tahta-kilit-[0-9a-f]{6}$/);
    assert.equal(state.adminPass.length, 14);
    assert.equal(projectUrl(state), `https://${state.projectName}.vercel.app`);
    const app = await createApp({ production: true, adminPass: state.adminPass, schoolPrivateKey: state.schoolPrivateKey, accessTokenSecret: state.accessTokenSecret });
    await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${app.server.address().port}`;
    const response = await fetch(`${url}/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'admin', username: 'mudur', password: state.adminPass }) });
    assert.equal(response.status, 200);
    await app.close();
  });

  it('rastgele metin her seferinde farklıdır', () => {
    assert.notEqual(randomText(14), randomText(14));
    assert.equal(randomText(20).length, 20);
  });

  it('hatalı Mongo adreslerini yakalar', () => {
    assert.match(mongoUriProblem('abc'), /mongodb/);
    assert.match(mongoUriProblem('mongodb+srv://mongo:<db_password>@c.mongodb.net/'), /parola/);
    assert.match(mongoUriProblem('mongodb+srv://mongo:...@c.mongodb.net/'), /parola/);
    assert.equal(mongoUriProblem('mongodb+srv://mongo:Abc123@c.mongodb.net/'), '');
  });

  it('Vercel ortam değişkenlerini eksiksiz ve stdin ile gönderir', () => {
    const calls = [];
    const vercel = createVercel((command, args, options) => {
      calls.push({ command, args, options });
      return { ok: true, output: '' };
    }, '/proje/apps/api');
    const state = { ...createState(), mongoUri: 'mongodb+srv://u:p@c.mongodb.net/' };
    const env = productionEnv(state);
    assert.deepEqual(Object.keys(env).sort(), ['ACCESS_TOKEN_SECRET', 'ADMIN_PASS', 'ADMIN_USER', 'MONGODB_DB', 'MONGODB_URI', 'NODE_ENV', 'SCHOOL_PRIVATE_KEY']);
    assert.equal(env.NODE_ENV, 'production');
    vercel.link(state.projectName);
    vercel.setEnv('ADMIN_PASS', 'abc');
    vercel.deploy();
    assert.deepEqual(calls[0].args.slice(-4), ['link', '--yes', '--project', state.projectName]);
    assert.equal(calls[1].options.input, 'abc\n');
    assert.deepEqual(calls[1].args.slice(2), ['env', 'add', 'ADMIN_PASS', '--environment', 'production', '--force', '--yes']);
    assert.equal(calls[2].args.at(-1), '--yes');
    assert.equal(calls[0].options.cwd, '/proje/apps/api');
  });

  it('Vercel hesap adını bulur ve her komuta ekler', () => {
    assert.equal(parseUsername('\nefsane\n'), 'efsane');
    assert.equal(parseUsername('Error: x y'), '');
    const calls = [];
    const vercel = createVercel((command, args) => {
      calls.push(args);
      return { ok: true, output: '', stdout: '' };
    }, '/x', 'efsane');
    vercel.deploy();
    vercel.link('p');
    assert.deepEqual(calls[0].slice(-2), ['--scope', 'efsane']);
    assert.deepEqual(calls[1].slice(-2), ['--scope', 'efsane']);
  });

  it('Vercel klasörü yalnızca paket, genel sayfa ve ayarları içerir', () => {
    const root = mkdtempSync(join(tmpdir(), 'kur-'));
    mkdirSync(join(root, 'apps/api/api'), { recursive: true });
    mkdirSync(join(root, 'apps/api/public'));
    writeFileSync(join(root, 'apps/api/api/index.js'), 'x');
    writeFileSync(join(root, 'apps/api/public/index.html'), 'y');
    writeFileSync(join(root, 'apps/api/vercel.json'), '{}');
    const target = prepareDeployDir(root);
    assert.ok(existsSync(join(target, 'api/index.js')));
    assert.ok(existsSync(join(target, 'public/index.html')));
    const pkg = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'));
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.dependencies, undefined);
  });

  it('durum dosyası kullanıcı klasöründe tutulur', () => {
    assert.equal(homeStateFile('/home/ali'), join('/home/ali', '.tahtakilit', 'kurulum.json'));
  });

  it('sağlık yanıtlarını anlaşılır yorumlar', () => {
    assert.equal(interpret(200, { storage: 'mongodb', ok: true, dbLatencyMs: 1 }).ok, true);
    assert.equal(interpret(200, { storage: 'mongodb', ok: true, dbLatencyMs: null }).ok, false);
    assert.equal(interpret(200, { storage: 'memory' }).ok, false);
    assert.match(interpret(503, { error: { code: 'database_unavailable', requestId: 'fixture' } }).message, /fixture/);
    assert.match(interpret(401, null).message, /HTTP 401/);
  });

  it('sunucu açılana kadar yeniden dener', async () => {
    const answers = [
      { status: 503, body: { error: { detail: 'bekle' } } },
      { status: 200, body: { storage: 'mongodb', ok: true, dbLatencyMs: 2 } },
    ];
    const fetchImpl = async () => {
      const next = answers.shift();
      return { status: next.status, json: async () => next.body };
    };
    const result = await waitForHealth('https://x.vercel.app', { fetchImpl, attempts: 5, delayMs: 0 });
    assert.equal(result.ok, true);
  });
});
