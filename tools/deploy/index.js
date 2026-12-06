import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { waitForHealth } from './health.js';
import { run } from './shell.js';
import { createState, homeStateFile, loadState, mongoUriProblem, projectUrl, saveState } from './state.js';
import { createVercel, productionEnv } from './vercel.js';
import { prepareDeployDir } from './deploy-dir.js';

const ROOT = resolve(import.meta.dirname, '..', '..');
const STATE_FILE = homeStateFile();
const LEGACY_STATE_FILE = resolve(ROOT, '.kurulum.json');
const UPDATE_MODE = process.argv.includes('--guncelle');
const URL_FILE = resolve(ROOT, 'api-url.txt');
const CONFIGURED_PROJECT = (process.env.TAHTA_VERCEL_PROJECT || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');

function fail(message, output = '') {
  console.error(`\nHATA: ${message}`);
  if (output) console.error(output.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[MongoDB adresi]').split('\n').slice(-15).join('\n'));
  process.exit(1);
}

async function askMongoUri(state) {
  const reader = createInterface({ input: process.stdin, output: process.stdout });
  console.log('\nAtlas > Connect > Drivers ekranındaki adresi, <db_password> yerine gerçek parolanızı yazarak yapıştırın.');
  for (;;) {
    const answer = (await reader.question('MongoDB adresi: ')).trim();
    const problem = mongoUriProblem(answer);
    if (!problem) {
      reader.close();
      state.mongoUri = answer;
      return;
    }
    console.log(problem);
  }
}

function checkDatabase(state) {
  console.log('\nVeritabanı bağlantısı deneniyor ve indeksler oluşturuluyor...');
  const result = run('node', ['apps/api/src/scripts/create-indexes.js'], { cwd: ROOT, env: { MONGODB_URI: state.mongoUri, MONGODB_DB: 'tahtakilit' } });
  if (!result.ok) fail('Veritabanına bağlanılamadı. Kimlik bilgilerini ve Atlas ağ erişim ayarlarını kontrol edin.', result.output);
}

function linkFile(directory) {
  return join(directory, '.vercel', 'project.json');
}

function restoreLink(directory, state) {
  mkdirSync(dirname(linkFile(directory)), { recursive: true });
  writeFileSync(linkFile(directory), JSON.stringify(state.vercelLink));
}

function loginIfNeeded(vercel) {
  if (vercel.loggedIn()) return;
  console.log('\nTarayıcıda Vercel girişi açılacak, onaylayın.');
  console.log('Sonra "Install Vercel Plugin..." diye sorarsa n yazıp Enter basın (gerekmiyor).');
  if (!vercel.login().ok) fail('Vercel girişi tamamlanamadı.');
}

function firstSetup(vercel, directory, state) {
  console.log('\nVercel projesi hazırlanıyor...');
  console.log('Soru gelirse hesabınızı/ekibinizi seçin (ok tuşları + Enter). Diğer sorulara Enter basın.');
  if (!vercel.link(state.projectName).ok) fail('Vercel projesi oluşturulamadı. Yukarıdaki mesajı gönderin.');
  state.vercelLink = JSON.parse(readFileSync(linkFile(directory), 'utf8'));
  for (const [key, value] of Object.entries(productionEnv(state))) {
    const added = vercel.setEnv(key, value);
    if (!added.ok) fail(`${key} Vercel'e yazılamadı.`, added.output);
  }
}

async function deploy(state) {
  if (!run('npm', ['run', 'build:web'], { cwd: ROOT, inherit: true, env: { TAHTA_API_URL: projectUrl(state) } }).ok) fail('Web arayüzü derlenemedi.');
  if (!run('npm', ['run', 'bundle', '-w', '@tahta/api'], { cwd: ROOT, inherit: true }).ok) fail('API paketi derlenemedi.');
  const directory = prepareDeployDir(ROOT);
  const vercel = createVercel(run, directory);
  loginIfNeeded(vercel);
  if (UPDATE_MODE) restoreLink(directory, state);
  else firstSetup(vercel, directory, state);
  console.log('Sunucu yükleniyor (1-2 dakika)...');
  const deployed = vercel.deploy();
  if (!deployed.ok) fail('Vercel yüklemesi başarısız.', deployed.output);
  state.deployed = true;
}

async function main() {
  const state = loadState(STATE_FILE) || loadState(LEGACY_STATE_FILE) || (UPDATE_MODE ? null : createState());
  if (!state || (UPDATE_MODE && !(state.deployed && state.vercelLink))) fail('Önce kur.bat ile ilk kurulumu bir kez tamamlayın; güncelleme ondan sonra çalışır.');
  if (!UPDATE_MODE && CONFIGURED_PROJECT && state.projectName !== CONFIGURED_PROJECT) {
    state.projectName = CONFIGURED_PROJECT;
    state.vercelLink = null;
    state.deployed = false;
  }
  if (!state.mongoUri) await askMongoUri(state);
  saveState(STATE_FILE, state);
  if (!existsSync(resolve(ROOT, 'node_modules'))) run('npm', ['install'], { cwd: ROOT, inherit: true });
  checkDatabase(state);
  await deploy(state);
  const url = projectUrl(state);
  console.log(`\nSunucu kontrol ediliyor: ${url}`);
  const health = await waitForHealth(url);
  console.log(health.message);
  if (!health.ok) fail('Sunucu hazır değil. Yukarıdaki mesajı bana gönderin; parolaları göndermeyin.');
  saveState(STATE_FILE, state);
  writeFileSync(URL_FILE, `${url}\n`);
  console.log(`\nSunucu adresi: ${url}`);
  console.log(`Yönetici girişi: kullanıcı mudur, parola şu dosyadaki adminPass değeri: ${STATE_FILE}`);
}

main();
