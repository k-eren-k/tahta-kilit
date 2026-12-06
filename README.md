<div align="center">

# TahtaKilit

**Okul akıllı tahtaları için kriptografik güvenlikli, çevrimdışı çalışabilen merkezi kilit ve yönetim platformu**

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Rust](https://img.shields.io/badge/Rust-Core%20%26%20Daemon-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Tauri](https://img.shields.io/badge/Tauri-2.x-24C8DB?style=flat-square&logo=tauri&logoColor=white)](https://tauri.app/)
[![Platforms](https://img.shields.io/badge/Platform-Pardus%20%7C%20Windows%20%7C%20Android-2563EB?style=flat-square)](#bileşenler-ve-teknoloji-yığını)

TahtaKilit, Pardus (X11) ve Windows akıllı tahtalarını uygulama başladığında kilitler. Öğretmen panelinden gönderilen komut, imzalı USB anahtarı (`anahtar.tkk`) veya günlük şifreyle açılabilir. USB anahtarı, eşleşmiş tahtada uygun saat ve geçerli anahtar koşullarıyla çevrimdışı çalışır.

</div>

---

## İçindekiler

- [Öne Çıkan Özellikler](#öne-çıkan-özellikler)
- [Sistem Mimarisi](#sistem-mimarisi)
- [Bileşenler ve Teknoloji Yığını](#bileşenler-ve-teknoloji-yığını)
- [Proje Dizin Yapısı](#proje-dizin-yapısı)
- [Hızlı Başlangıç](#hızlı-başlangıç)
- [Ortam Değişkenleri](#ortam-değişkenleri)
- [API Uç Noktaları](#api-uç-noktaları)
- [Güvenlik Modeli](#güvenlik-modeli)
- [Derleme ve Dağıtım](#derleme-ve-dağıtım)
- [Testler ve Kod Kalitesi](#testler-ve-kod-kalitesi)
- [Belgeler](#belgeler)

---

## Öne Çıkan Özellikler

### Çoklu Kilit Açma Yöntemleri
- **Öğretmen Mobil Uygulaması (Android APK):** Öğretmenler okul ağına veya internete bağlı tahtaları telefondan tek dokunuşla açabilir, kilitleyebilir ve favori sınıflarını sabitleyebilir.
- **Ed25519 İmzalı USB Flash Anahtarı (`anahtar.tkk`):** Öğretmen veya yönetici tarafından oluşturulan taşınabilir `.tkk` anahtar dosyaları (`.tahtakilit/anahtar.tkk`, `tahtakilit/anahtar.tkk` veya kök dizin `anahtar.tkk`) internet bağlantısı kesik olsa dahi akıllı tahta tarafından yerel olarak doğrulanır. Windows’ta cihaz bildirimleri USB taramasını tetikler. Pardus’ta bağlı birimler `lsblk` ile denetlenir.
- **Günün Şifresi (4 Haneli):** Öğretmen ekranında günlük üretilen (`Europe/Istanbul` saat dilimine göre HMAC-SHA256 türetmeli) 4 haneli şifre tahtanın tuş takımında girilir ve sunucuda doğrulanır. 5 hatalı denemede 10 dakika geçici koruma devreye girer.

### Kapanış, Uyku ve Güç Koruması
- **Başlangıçta kilitleme.** Tahta uygulaması veya servisi yeniden başladığında tahta kilitli duruma döner. Windows’ta uygulama kullanıcı oturumu başladığında açılır. Pardus ekranı X11 masaüstü oturumuyla başlar.
- **Güç ve Süre Sıçrama Algılama:** Windows üzerinde `WM_POWERBROADCAST` (`PBT_APMSUSPEND`, `PBT_APMRESUME*`), `WM_QUERYENDSESSION`, `WM_ENDSESSION` olayları ve arka plan tikleri arasındaki gerçek zaman / monoton saat sıçramaları (4 saniye eşiği) kilit çekirdeği tarafından değerlendirilir. Güç olayı veya beklenmeyen zaman sıçraması saptanırsa tahta kilitlenir ve bağlantı olduğunda durumunu sunucuya bildirir.
- **Zamanlı kilitleme.** Tahta yapılandırılmış `autoLockAt` değerini yerel saatle değerlendirir. Okul saatleri bağlantı sorgusu sıklığını belirler. Kilit saati geçtikten sonra açılan tahta bir sonraki günün kilit saatini kullanır.

### Kiosk Ekranı ve Sistem Koruması
- **Tam Ekran Kilidi (`Tauri 2`):** Sol üstte okul adı rozeti, sağ üstte anlık sunucu bağlantı durumu (`Bağlı` / `Çevrimdışı`), yeşil kilit durumu ikonu, saatin konumunu periyodik olarak değiştiren kaydırma (`DRIFT_STEPS`) ve sağ altta günlük şifre tuş takımı bulunur.
- **Tam ekran ve uygulama içinden kaldırma.** Pencereyi kapatma isteği yerel kilitleme işlemine gider. Uygulama içinden kaldırmak için yönetici panelindeki sekiz haneli kaldırma kodu gerekir. Cihaza özel tam ekran ve klavye davranışını [saha kontrolleriyle](docs/roadmap.md#sahada-doğrulanacaklar) doğrulayın.
- **Saat Güvenilirliği Denetimi:** Tahta sistem saati geriye alınırsa kilit çekirdeği saati güvensiz işaretleyerek açık tahtayı kilitler ve USB anahtar doğrulamasını ağ senkronizasyonuna kadar durdurur.

### Yönetim ve Gözlemlenebilirlik
- **Yönetici Mobil Uygulaması:** Özet durum panosu, altı haneli kod veya kamerayla QR okutarak tahta eşleştirme, sınıf adı düzenleme, öğretmen hesap yönetimi, toplu tümünü kilitle (`lock-all`), USB anahtarı üretme ve iptal etme (`revoke`).
- **Bağlantı ve sürüm teşhisi** Yönetici panelinde tahta sürümü, son bağlantı ve ekran onayı izlenir. `/v1/health/ready` ve zamanlanmış GitHub kontrolü veritabanı erişimini doğrular.

---

## Sistem Mimarisi

```mermaid
flowchart LR
    Admin["Yönetici Uygulaması<br/>(apps/admin-panel - Tauri APK)"] -->|HTTP + Bearer erişim belirteci| API["Merkezi API<br/>(apps/api - Node.js 22+)"]
    Teacher["Öğretmen Uygulaması<br/>(apps/teacher-panel - Tauri APK)"] -->|HTTP + Bearer erişim belirteci| API
    API <--> DB[("MongoDB Atlas<br/>veya JSON / Bellek")]

    API <-->|"Ed25519 imzalı istek, komut ve onay"| Daemon["Tahta Çekirdeği<br/>(apps/board/core - Rust)"]
    Daemon <-->|"Windows: Gömülü<br/>Linux: Unix Soket"| BoardUI["Kiosk Kilit Ekranı<br/>(apps/board/ui - Tauri 2)"]
    USB["USB Flash Bellek<br/>(anahtar.tkk - Ed25519)"] -.->|"Çevrimdışı Yerel Doğrulama"| Daemon
```

---

## Bileşenler ve Teknoloji Yığını

| Parça | Dizin | Teknoloji | Dağıtım Çıktısı |
|-------|-------|-----------|-----------------|
| **Tahta Çekirdeği** | `apps/board/core` | Rust (`tahta-board-core`) | Windows ekranına ve Pardus servisine gömülü |
| **Linux Tahta Servisi** | `apps/board/daemon` | Rust (`systemd` + Unix soket) | Pardus `.deb` paketi içinde |
| **Kiosk Kilit Ekranı** | `apps/board/ui` | Tauri 2 + Vanilla JS/CSS | Pardus `.deb`, Windows `.exe` |
| **Öğretmen Uygulaması** | `apps/teacher-panel` | Tauri 2 + Vite + `@tahta/web-kit` | Android `.apk` ve web |
| **Yönetici Uygulaması** | `apps/admin-panel` | Tauri 2 + Vite + `@tahta/web-kit` + QR Çözücü | Android `.apk` ve web |
| **Merkezi API** | `apps/api` | Node.js ESM (`>=22`), MongoDB sürücüsü | Vercel Serverless (`apps/api/api/index.js`) / Node |
| **USB Anahtar Yazıcı** | `apps/usb-writer` | Node.js CLI | Komut satırı aracı (`npm run writer`) |
| **Ortak Kripto Çekirdeği** | `shared/rust/common`, `shared/js/protocol` | Rust + Node.js Ed25519 / SHA-256 | Ortak uyumluluk test vektörleri ile doğrulanır |
| **Ortak Mobil UI Kiti** | `shared/js/web-kit` | Modüler Vanilla CSS & JS | Öğretmen ve yönetici uygulamaları tarafından paylaşılır |
| **Test araçları ve demo** | `tools/dev/`, `scripts/ci/` | Node.js ve Playwright | Geliştirme demosu, simülatör ve kurulum testleri |

---

## Proje Dizin Yapısı

```text
tahta-kilit/
├── apps/
│   ├── admin-panel/           # Yönetici web ve Android uygulaması
│   ├── api/                   # Node.js API, testler ve Vercel dağıtımı
│   ├── board/
│   │   ├── core/              # Rust kilit, bağlantı ve USB mantığı
│   │   ├── daemon/            # Pardus arka plan servisi
│   │   ├── ui/                # Windows ve Pardus kilit ekranı
│   │   └── packaging/         # Pardus kurulum ve servis dosyaları
│   ├── teacher-panel/         # Öğretmen web ve Android uygulaması
│   └── usb-writer/            # USB anahtar yazma komut satırı aracı
├── assets/                    # Ortak ikon kaynakları ve referans görselleri
├── shared/
│   ├── js/                    # Ortak protokol ve web arayüzü kütüphaneleri
│   │   ├── protocol/
│   │   └── web-kit/
│   └── rust/common/           # Ortak Rust protokolü
├── scripts/                   # Windows başlatıcıları, Android ve CI betikleri
├── tools/                     # Dağıtım, yerel demo, derleme ve kalite araçları
├── tests/browser/             # Birden fazla bileşeni kapsayan tarayıcı testleri
├── docs/                      # Kurulum, derleme ve teknik belgeler
└── .github/workflows/         # CI, derleme, yayın ve sağlık kontrolü
```

API kaynağı `apps/api/src/` içindedir. Vercel dağıtımı için `apps/api/api/index.js` ve `apps/api/public/` altındaki yönetici ve öğretmen web dosyaları yeniden üretilir. Dizinler ve çıktıların sahipliği [belge dizininde](docs/README.md) açıklanır.

---

## Hızlı Başlangıç

### Gereksinimler
- **Node.js** `>= 22` ve `npm`
- **Rust** (stable toolchain + `cargo`) — yalnızca tahta çekirdeği ve Tauri derlemeleri için
- **MongoDB** — Vercel üretiminde gerekir. Geliştirme ve demo bellekle çalışabilir. `DATA_FILE` yerel veriyi diske yazar.

### 1. Tek Tıkla Kurulum (Windows)
`scripts\kur.bat` dosyasına çift tıklayın ve MongoDB Atlas bağlantı adresini girin. Betik Vercel dağıtımını yapar, proje kökündeki `api-url.txt` dosyasını günceller ve GitHub derlemesini başlatır. Yerel kurulum bilgileri `%USERPROFILE%\.tahtakilit\kurulum.json` içinde saklanır. [Adım adım Windows kurulumu](docs/kurulum.md)

### 2. Yerel API Geliştirme Ortamı

```bash
npm ci
npm start
```

Varsayılan olarak `http://localhost:3000` adresinde başlar. İlk açılışta `ADMIN_PASS` verilmezse rastgele geçici yönetici parolası üretilip konsola yazılır.

### 3. Canlı HMR Demo Ortamı
Yönetici ve öğretmen arayüzlerini gerçek örnek verilerle (eşleştirilmiş tahtalar, öğretmenler, flash anahtarları ve kayıtlarla) tarayıcıda anlık yenileme ile görmek için:

```bash
npm ci
npm run demo
```

- **Yönetici Paneli:** `http://localhost:5001` (Kullanıcı: `mudur` / Parola: `Demo-1234`)
- **Öğretmen Paneli:** `http://localhost:5002` (Kullanıcı: `ayse` / Parola: `Demo-1234`)

### 4. Tahta ekranını yerelde deneyin

Tarayıcıda tahta ekranını görmek için önce yerel API’yi çalıştırın. Ayrı bir terminalde proje kökünden şu komutu başlatın ve `http://127.0.0.1:8787` adresini açın.

```bash
node tools/dev/board-simulator/main.js
```

Rust servisi ve Tauri ekranını birlikte çalıştırmak için [Linux geliştirme adımlarını](docs/development.md#linux-üzerinde-rust-servisi-ve-ekran) izleyin.

---

## Ortam Değişkenleri

Örnek değerler [`.env.example`](.env.example) dosyasındadır. Değerleri çalıştırdığınız kabuğun ortamına aktarın.

| Değişken | Varsayılan | Açıklama |
|----------|------------|----------|
| `PORT` | `3000` | API sunucusunun dinleyeceği HTTP portu |
| `MONGODB_URI` | *(boş)* | MongoDB bağlantı dizesi. Yerel geliştirmede boşsa bellek deposu kullanılır. |
| `MONGODB_DB` | `tahtakilit` | MongoDB veritabanı adı |
| `DATA_FILE` | *(boş)* | `MONGODB_URI` yokken verilerin JSON olarak kalıcı tutulacağı dosya yolu |
| `ADMIN_USER` | `mudur` | İlk kurulumda oluşturulacak yönetici kullanıcı adı |
| `ADMIN_PASS` | *(rastgele)* | Yönetici başlangıç parolası (verilmezse ilk girişte değişim zorunlu geçici parola üretilir) |
| `SCHOOL_PRIVATE_KEY` | *(otomatik)* | Üretim (`NODE_ENV=production`) için zorunlu Ed25519 PKCS#8 okul imza özel anahtarı |
| `ACCESS_TOKEN_SECRET` | *(otomatik)* | Üretim (`NODE_ENV=production`) için zorunlu HMAC erişim jetonu gizli anahtarı |
| `CORS_ORIGINS` | *(boş)* | Varsayılan Tauri/localhost kökenlerine ek virgülle ayrılmış izinli CORS adresleri |
| `API_URL` | Gömülü adres veya `http://localhost:3000` | Windows ve Pardus tahta uygulamasında çalışma zamanı adresini belirler. |
| `TAHTA_API_URL` | `api-url.txt` veya boş | Android ve tahta paketlerinin derleme adresini belirler. GitHub Actions, depo değişkeni `API_URL` değerini bu adla aktarır. |
| `DATA_DIR` | `/var/lib/tahtakilit` / `ProgramData\TahtaKilit` | Tahta kimliği, iptal listesi ve saat verilerinin saklandığı dizin |
| `SOCKET_PATH` | `/run/tahtakilit/ui.sock` | Linux daemon ↔ UI arası Unix soket yolu |
| `TAHTA_LONG_POLL_MS` | `0` | Tahta `poll` isteklerinde uzun bekletme süresi (milisaniye) |

---

## API Uç Noktaları

`GET /v1/health/live` API’nin yanıt verdiğini, `GET /v1/health/ready` depolamaya da erişebildiğini gösterir. `GET /v1/health` hazır olma kontrolünün uyum yoludur. Cihaz sürümü, pencere onayı ve sunucu istatistikleri yönetici oturumuyla `GET /v1/admin/diagnostics` üzerinden görüntülenir.

Oturum, eşleşme, komut, USB ve güncelleme uçlarının tamamı [API başvurusunda](docs/api.md) listelenir.

---

## Güvenlik Modeli

| Katman | Mekanizma |
|--------|-----------|
| **İmza ve Yetkilendirme** | Tüm komutlar ve USB anahtarları Ed25519 asimetrik anahtarla imzalanır; tahta komut ve USB anahtarlarını okulun açık anahtarıyla doğrular. |
| **Tekrar Saldırısı Önleme** | Tahta istekleri istemci anahtarıyla imzalanır. API zaman damgasını ve tekrar kullanılmayan istek kimliğini doğrular. Tahta, tekrar sunulan komutlar için sakladığı sonucu kullanır. |
| **Parola ve Oturum** | Parolalar `scrypt` ile özetlenir. Erişim belirteci 15 dakika geçerlidir. Yenileme belirteci rotasyonla değiştirilir. Önceki belirtecin yetkisiz yeniden kullanımında ilgili yenileme oturumu kapatılır. |
| **Hız Sınırlama** | Hatalı girişler (15 dakikada 5 deneme), günlük kodlar ve kaldırma kodları (5 denemede 10 dakika blok) otomatik engellenir. |

---

## Derleme ve Dağıtım

### Web ve API Paketleme
```bash
npm run build:web
npm run bundle -w @tahta/api
```
- `npm run build:web`: `apps/admin-panel`, `apps/teacher-panel` ve `apps/board/ui` arayüzlerini Vite ile derler.
- `npm run bundle -w @tahta/api`: Vercel dağıtımı için `apps/api/api/index.js` dosyasını oluşturur.

### Üretim Paketleri (APK / EXE / DEB)
GitHub’da **Actions → Release → Run workflow** seçilerek üretim paketleri yayımlanır. Yapılandırma ve doğrulama seçeneği [dağıtım belgesinde](docs/deployment.md#github-release) açıklanır. Yerelde Windows derlemesini şu komutla kontrol edebilirsiniz.

```bash
cargo check --manifest-path apps/board/ui/src-tauri/Cargo.toml --features embedded
```

---

## Testler ve Kod Kalitesi

Projede kaynak kodlarda yorum satırı bırakılmaması kuralı (`node tools/quality/no-comments-check.js`) zorunlu olarak uygulanır.

```bash
node tools/quality/no-comments-check.js
npm test
cargo test --locked -p tahta-common -p tahta-board-core
```

- `npm test`: Yorum denetimini ve API testlerini çalıştırır. Gerçek MongoDB testi için `TEST_MONGODB_URI` tanımlanabilir.
- `cargo test --locked -p tahta-common -p tahta-board-core`: Rust/Node token uyumluluğunu, USB ayrıştırma birim testlerini ve gerçek Node API sürecine bağlanan Rust `e2e` testlerini koşturur.
- `npx playwright test tests/browser/board-screen.spec.js` (web çıktıları ve Chromium hazırken) Tahtanın eşleşme ekranını, tuş takımını, çevrimdışı görünümü ve yeniden kilitlemeyi doğrular.
- GitHub Actions, Windows EXE ve Pardus DEB paketlerini kurar. Tahtanın kilit açma ve kapatma komutlarını onayladığını ve pencerenin her iki durumu uyguladığını denetler.

---

## Belgeler

- [Belge dizini ve kaynak haritası](docs/README.md)
- [Windows kullanıcı kurulumu](docs/kurulum.md)
- [Yerel derleme ve GitHub paketleri](docs/build.md)
- [Vercel dağıtımı ve GitHub Release](docs/deployment.md)
- [Arıza teşhisi](docs/troubleshooting.md)
- [Yerel geliştirme](docs/development.md) ve [testler](docs/testing.md)
- [API başvurusu](docs/api.md)
