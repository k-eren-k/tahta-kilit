import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { waitForHealth } from './health.js';
import { run } from './shell.js';
import { createState, loadState, mongoUriProblem, projectUrl, saveState } from './state.js';
import { createVercel, productionEnv } from './vercel.js';
import { prepareDeployDir } from './deploy-dir.js';

const ROOT = resolve(import.meta.dirname, '..', '..');
const STATE_FILE = resolve(ROOT, '.kurulum.json');
const URL_FILE = resolve(ROOT, 'api-url.txt');

function fail(message, output = '') {
  console.error(`\nHATA: ${message}`);
  if (output) console.error(output.split('\n').slice(-15).join('\n'));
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
  if (!result.ok) fail('Veritabanına bağlanılamadı. Parolayı, kullanıcı adını ve Atlas > Network Access > 0.0.0.0/0 ayarını kontrol edin.', result.output);
}

async function deploy(state) {
  const directory = prepareDeployDir(ROOT);
  const plain = createVercel(run, directory);
  if (!plain.loggedIn()) {
    console.log('\nTarayıcıda Vercel girişi açılacak, onaylayın.');
    console.log('Sonra "Install Vercel Plugin..." diye sorarsa n yazıp Enter basın (gerekmiyor).');
    if (!plain.login().ok) fail('Vercel girişi tamamlanamadı.');
  }
  const vercel = plain;
  console.log('\nVercel projesi hazırlanıyor...');
  console.log('Soru gelirse hesabınızı/ekibinizi seçin (ok tuşları + Enter). Diğer sorulara Enter basın.');
  const linked = vercel.link(state.projectName);
  if (!linked.ok) fail('Vercel projesi oluşturulamadı. Yukarıdaki mesajı gönderin.');
  for (const [key, value] of Object.entries(productionEnv(state))) {
    const added = vercel.setEnv(key, value);
    if (!added.ok) fail(`${key} Vercel'e yazılamadı.`, added.output);
  }
  console.log('Sunucu yükleniyor (1-2 dakika)...');
  const deployed = vercel.deploy();
  if (!deployed.ok) fail('Vercel yüklemesi başarısız.', deployed.output);
}

async function main() {
  const state = loadState(STATE_FILE) || createState();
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
  writeFileSync(URL_FILE, `${url}\n`);
  console.log(`\nSunucu adresi: ${url}`);
  console.log('Yönetici girişi: kullanıcı mudur, parola .kurulum.json dosyasındaki adminPass değeri.');
}

main();
