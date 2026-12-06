<div align="center">

# TahtaKilit

**Okul akıllı tahtaları için kriptografik güvenlikli, çevrimdışı çalışabilen merkezi kilit ve yönetim platformu**

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Rust](https://img.shields.io/badge/Rust-Core%20%26%20Daemon-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Tauri](https://img.shields.io/badge/Tauri-2.x-24C8DB?style=flat-square&logo=tauri&logoColor=white)](https://tauri.app/)
[![Platforms](https://img.shields.io/badge/Platform-Pardus%20%7C%20Windows%20%7C%20Android-2563EB?style=flat-square)](#bileşenler-ve-mimari)

Pardus (ETAP / systemd) ve Windows akıllı tahtalarını açılışta kilitleyen; öğretmen mobil uygulaması, Ed25519 imzalı USB flash bellek anahtarı (`anahtar.tkk`) veya günlük şifre ile kilit açmayı sağlayan uçtan uca akıllı tahta kilitleme sistemi.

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
- **Ed25519 İmzalı USB Flash Anahtarı (`anahtar.tkk`):** Öğretmen veya yönetici tarafından oluşturulan taşınabilir `.tkk` anahtar dosyaları (`.tahtakilit/anahtar.tkk`, `tahtakilit/anahtar.tkk` veya kök dizin `anahtar.tkk`) internet bağlantısı kesik olsa dahi akıllı tahta tarafından yerel olarak doğrulanır. Windows cihaz olay penceresi (`WM_DEVICECHANGE`) ve Linux `lsblk` taraması ile takılan bellek anında algılanır.
- **Günün Şifresi (4 Haneli):** Öğretmen ekranında günlük üretilen (`Europe/Istanbul` saat dilimine göre HMAC-SHA256 türetmeli) 4 haneli şifre ile acil durumlarda tahta üzerinden doğrudan kilit açılabilir. 5 hatalı denemede 10 dakika geçici koruma devreye girer.

### Kapanış, Uyku ve Güç Koruması
- **Her Kapanıp Açılmada Otomatik Kilitleme:** Tahta "kilitleyene kadar açık" konumunda bırakılmış olsa bile bilgisayar kapatıldığında, yeniden başlatıldığında, uyku / hazırda bekletme moduna girdiğinde veya Windows Hızlı Başlatma kapanışı geçirdiğinde kilit durumu sıfırlanır ve tahta kilitli açılır.
- **Güç ve Süre Sıçrama Algılama:** Windows üzerinde `WM_POWERBROADCAST` (`PBT_APMSUSPEND`, `PBT_APMRESUME*`), `WM_QUERYENDSESSION`, `WM_ENDSESSION` olayları ve arka plan tikleri arasındaki gerçek zaman / monoton saat sıçramaları (4 saniye eşiği) yakalanarak tahta uyandığı anda otomatik kilitlenir ve durumu sunucuya bildirilir.
- **Otomatik Mesai Kilidi:** Yapılandırılan okul bitiş saatinde (`17:00`) açık kalan tahtalar yerel zamanlayıcı tarafından kendiliğinden kilitlenir.

### Kiosk Ekranı ve Sistem Koruması
- **Tam Ekran Kilidi (`Tauri 2`):** Sol üstte okul adı rozeti, sağ üstte anlık sunucu bağlantı durumu (`Bağlı` / `Çevrimdışı`), yeşil kilit durumu ikonu, OLED/LCD ekran yanmasını önleyen saat kaydırma (`DRIFT_STEPS`) ve sağ altta günlük şifre tuş takımı bulunur.
- **Kurcalama ve Kaldırma Koruması:** Kilitli ekranda pencere kapatma engellenir, tam ekran ve her zaman üstte zorlaması aktif kalır. Yalnızca yöneticiye özel 8 haneli kaldırma şifresi (`removal-code`) ile sistemden güvenli kaldırma yapılabilir.
- **Saat Güvenilirliği Denetimi:** Tahta sistem saati geriye alınırsa kilit çekirdeği saati güvensiz işaretleyerek açık tahtayı kilitler ve USB anahtar doğrulamasını ağ senkronizasyonuna kadar durdurur.

### Yönetim ve Gözlemlenebilirlik
- **Yönetici Mobil Uygulaması:** Özet durum panosu, QR kod okuyucu ile 6 haneli tahta eşleştirme (yerleşik saf JS QR matris çözücü + kamera desteği), sınıf adı düzenleme, öğretmen hesap yönetimi, toplu tümünü kilitle (`lock-all`), USB anahtarı üretme ve iptal etme (`revoke`).
- **Gerçek Zamanlı Sağlık ve Uyku Önleyici:** `/v1/health` durumu ve durum kartlarıyla sunucu belleği, çalışma süresi, istek istatistikleri ve veritabanı bağlantısı izlenir; `.github/workflows/keepalive.yml` ve veritabanı nabız mekanizması ile sunucu/küme uykuya dalması engellenir.

---

## Sistem Mimarisi

```mermaid
flowchart LR
    Admin["Yönetici Uygulaması<br/>(apps/admin - Tauri APK)"] -->|REST + Bearer JWT| API["Merkezi API<br/>(apps/api - Node.js 22+)"]
    Teacher["Öğretmen Uygulaması<br/>(apps/teacher - Tauri APK)"] -->|REST + Bearer JWT| API
    API <--> DB[("MongoDB Atlas<br/>veya JSON / Bellek")]

    API <-->|"Ed25519 İmzalı İstek & Long-Poll"| Daemon["Tahta Çekirdeği<br/>(apps/board/core - Rust)"]
    Daemon <-->|"Windows: Gömülü<br/>Linux: Unix Soket"| BoardUI["Kiosk Kilit Ekranı<br/>(apps/board/ui - Tauri 2)"]
    USB["USB Flash Bellek<br/>(anahtar.tkk - Ed25519)"] -.->|"Çevrimdışı Yerel Doğrulama"| Daemon
```

---

## Bileşenler ve Teknoloji Yığını

| Parça | Dizin | Teknoloji | Dağıtım Çıktısı |
|-------|-------|-----------|-----------------|
| **Tahta Çekirdeği** | `apps/board/core` | Rust (`tahta-board-core`) | `tahtakilit-ui` ve `daemon` içine gömülü |
| **Linux Tahta Servisi** | `apps/board/daemon` | Rust (`systemd` + Unix soket) | Pardus `.deb` paketi içinde |
| **Kiosk Kilit Ekranı** | `apps/board/ui` | Tauri 2 + Vanilla JS/CSS | Pardus `.deb`, Windows `.exe` |
| **Öğretmen Uygulaması** | `apps/teacher` | Tauri 2 + Vite + `@tahta/web-kit` | Android `.apk` |
| **Yönetici Uygulaması** | `apps/admin` | Tauri 2 + Vite + `@tahta/web-kit` + QR Çözücü | Android `.apk` |
| **Merkezi API** | `apps/api` | Node.js ESM (`>=22`), MongoDB sürücüsü | Vercel Serverless (`apps/api/api/index.js`) / Node |
| **USB Anahtar Yazıcı** | `apps/usb-writer` | Node.js CLI | Komut satırı aracı (`npm run writer`) |
| **Ortak Kripto Çekirdeği** | `crates/common`, `packages/protocol` | Rust + Node.js Ed25519 / SHA-256 | Ortak uyumluluk test vektörleri ile doğrulanır |
| **Ortak Mobil UI Kiti** | `packages/web-kit` | Modüler Vanilla CSS & JS | Öğretmen ve yönetici uygulamaları tarafından paylaşılır |
| **Test Araçları & Demo** | `tools/` | Node.js simülatör & HMR sunucusu | Geliştirme demosu ve yorum denetleyicisi |

---

## Proje Dizin Yapısı

```text
tahta-kilit-main/
├── apps/
│   ├── admin/                  # Yönetici mobil/web uygulaması ve yerleşik QR çözücü
│   ├── api/                    # Node.js HTTP API, yönlendiriciler, MongoDB/Bellek katmanı ve testler
│   │   ├── public/             # Sunucu kök durum ve API bilgi sayfası
│   │   ├── src/                # Kimlik doğrulama, komut kuyruğu, yönlendiriciler ve veritabanı motoru
│   │   └── tests/              # 30 test grubunda 165 otomatik API & arayüz testi
│   ├── board/
│   │   ├── core/               # Tahta durum makinesi, zamanlayıcı, saat, USB ve kilit mantığı (Rust)
│   │   ├── daemon/             # Pardus Linux root systemd servisi (Unix soket sunucusu)
│   │   └── ui/                 # Kiosk kilit arayüzü (HTML/CSS/JS) ve Tauri 2 pencere koruyucu
│   ├── teacher/                # Öğretmen mobil/web uygulaması ve OTG/dosya USB anahtarı modülü
│   └── usb-writer/             # Masaüstünden flash belleğe anahtar yazma CLI aracı
├── crates/
│   └── common/                 # Rust Ed25519 token, istek imzalama ve uyumluluk testleri
├── packages/
│   ├── protocol/               # JS Ed25519 token ve istek imzalama kütüphanesi
│   └── web-kit/                # Ortak mobil bileşenler (kartlar, bottom-sheet, toast, tema, metinler)
├── packaging/                  # Pardus .deb, Windows NSIS ve servis yapılandırma dosyaları
├── tools/
│   ├── board-simulator/        # Testler ve demo için JS tahta istemcisi simülatörü
│   ├── demo/                   # HMR destekli anlık tasarım geliştirme ve veri simülasyon ortamı
│   ├── no-comments-check.js    # Tüm kaynak dosyalarda yorum satırı yasağı denetleyicisi
│   └── android-key-file-bridge.sh
├── .github/workflows/          # Otomatik derleme (build.yml) ve canlı tutma (keepalive.yml)
├── kur.bat                     # Windows tek tıkla kurulum ve dağıtım yardımcısı
└── package.json                # npm workspaces kök yapılandırması
```

---

## Hızlı Başlangıç

### Gereksinimler
- **Node.js** `>= 22` ve `npm`
- **Rust** (stable toolchain + `cargo`) — yalnızca tahta çekirdeği ve Tauri derlemeleri için
- **MongoDB** *(isteğe bağlı)* — verilmezse API bellek içinde veya `DATA_FILE` JSON dosyasıyla çalışır

### 1. Tek Tıkla Kurulum (Windows)
Kök dizindeki `kur.bat` dosyasını çalıştırıp MongoDB Atlas bağlantı adresini girdiğinizde gizli anahtarları ve yönetici parolasını `.kurulum.json` içine üretir (depoya eklenmez), veritabanını sınar, Vercel dağıtımını yapar, `api-url.txt` dosyasını günceller ve GitHub Actions üzerinden APK / `.exe` / `.deb` derlemelerini başlatır.

### 2. Yerel API Geliştirme Ortamı

```bash
npm install
ADMIN_PASS=BirParola123 npm start
```

Varsayılan olarak `http://localhost:3000` adresinde başlar. İlk açılışta `ADMIN_PASS` verilmezse rastgele geçici yönetici parolası üretilip konsola yazılır.

### 3. Canlı HMR Demo Ortamı
Yönetici ve öğretmen arayüzlerini gerçek örnek verilerle (eşleştirilmiş tahtalar, öğretmenler, flash anahtarları ve kayıtlarla) tarayıcıda anlık yenileme ile görmek için:

```bash
npm install
npm run demo
```

- **Yönetici Paneli:** `http://localhost:5001` (Kullanıcı: `mudur` / Parola: `Demo-1234`)
- **Öğretmen Paneli:** `http://localhost:5002` (Kullanıcı: `ayse` / Parola: `Demo-1234`)

### 4. Tahta İstemcisini Çalıştırma (Geliştirme)
Linux ortamında ayrık servis ve kiosk arayüzü:

```bash
cargo run -p tahta-kilit-daemon
cd apps/board/ui && npx tauri dev
```

Windows ortamında tahta servisi `--features embedded` ile Tauri uygulamasının içine gömülü çalışır.

---

## Ortam Değişkenleri

Örnek yapılandırma `.env.example` dosyasında bulunur (`.env` otomatik yüklenmez; ortam değişkeni olarak aktarılmalıdır):

| Değişken | Varsayılan | Açıklama |
|----------|------------|----------|
| `PORT` | `3000` | API sunucusunun dinleyeceği HTTP portu |
| `MONGODB_URI` | *(boş)* | MongoDB bağlantı dizesi; boşsa bellek motoru kullanılır |
| `MONGODB_DB` | `tahtakilit` | MongoDB veritabanı adı |
| `DATA_FILE` | *(boş)* | `MONGODB_URI` yokken verilerin JSON olarak kalıcı tutulacağı dosya yolu |
| `ADMIN_USER` | `mudur` | İlk kurulumda oluşturulacak yönetici kullanıcı adı |
| `ADMIN_PASS` | *(rastgele)* | Yönetici başlangıç parolası (verilmezse ilk girişte değişim zorunlu geçici parola üretilir) |
| `SCHOOL_PRIVATE_KEY` | *(otomatik)* | Üretim (`NODE_ENV=production`) için zorunlu Ed25519 PKCS#8 okul imza özel anahtarı |
| `ACCESS_TOKEN_SECRET` | *(otomatik)* | Üretim (`NODE_ENV=production`) için zorunlu HMAC erişim jetonu gizli anahtarı |
| `CORS_ORIGINS` | *(boş)* | Varsayılan Tauri/localhost kökenlerine ek virgülle ayrılmış izinli CORS adresleri |
| `API_URL` | `http://localhost:3000` | Tahta servisinin bağlanacağı API kök adresi (`api-url.txt` derleme zamanında gömülür) |
| `DATA_DIR` | `/var/lib/tahtakilit` / `ProgramData\TahtaKilit` | Tahta kimliği, iptal listesi ve saat verilerinin saklandığı dizin |
| `SOCKET_PATH` | `/run/tahtakilit/ui.sock` | Linux daemon ↔ UI arası Unix soket yolu |
| `TAHTA_LONG_POLL_MS` | `0` | Tahta `poll` isteklerinde uzun bekletme süresi (milisaniye) |

---

## API Uç Noktaları

Tüm `/v1/*` uç noktaları platform uyumluluğu için `/api/v1/*` önekiyle de erişilebilir.

### Genel ve Eşleştirme
| Yöntem | Yol | Yetki | Açıklama |
|--------|-----|-------|----------|
| `GET` | `/v1/health` | Açık | Sunucu durumu, depolama türü, bellek ve istek istatistikleri |
| `POST` | `/v1/pairing/start` | Açık | Yeni 6 haneli eşleşme oturumu ve Ed25519 açık anahtar kaydı |
| `GET` | `/v1/pairing/:id/status` | Açık | Eşleşme onayı ve okul yapılandırması sorgulama |

### Kimlik Doğrulama
| Yöntem | Yol | Yetki | Açıklama |
|--------|-----|-------|----------|
| `POST` | `/v1/auth/login` | Açık | Yönetici veya öğretmen girişi (hız sınırlamalı) |
| `POST` | `/v1/auth/refresh` | Açık | Tek kullanımlık refresh token rotasyonu (yeniden kullanım tespitinde tüm oturumları kapatır) |
| `POST` | `/v1/auth/logout` | Açık | Oturum ve refresh token sonlandırma |
| `POST` | `/v1/auth/change-password` | Kullanıcı | Parola güncelleme ve mevcut oturumları sıfırlama |

### Akıllı Tahta İstemcisi (Ed25519 İmzalı + Nonce)
| Yöntem | Yol | Yetki | Açıklama |
|--------|-----|-------|----------|
| `POST` | `/v1/board/poll` | Tahta | Anlık kilit durumu bildirimi, bekleyen komut alma, sunucu saati ve iptal edilen USB listesi eşitleme |
| `POST` | `/v1/board/command-ack` | Tahta | Alınan açma/kilitleme/kaldırma komutunun sonucunu sunucuya onaylama |
| `POST` | `/v1/board/events` | Tahta | Çevrimdışı USB kullanım/reddetme olaylarını toplu aktarma |
| `POST` | `/v1/board/code` | Tahta | Tahtadan girilen 4 haneli günlük şifreyi doğrulama |
| `POST` | `/v1/board/removal` | Tahta | Tahtadan girilen 8 haneli kaldırma şifresini doğrulama ve kaydı silme |

### Öğretmen İşlemleri
| Yöntem | Yol | Yetki | Açıklama |
|--------|-----|-------|----------|
| `GET` | `/v1/teacher/boards` | Öğretmen | Yetkili olunan tahtaları ve durumlarını listeleme |
| `POST` | `/v1/teacher/boards/:id/unlock` | Öğretmen | Tahta açma komutu gönderme |
| `POST` | `/v1/teacher/boards/:id/lock` | Öğretmen | Tahtayı kilitleme komutu gönderme |
| `GET` | `/v1/teacher/daily-code` | Öğretmen | Günün 4 haneli şifresini görüntüleme |
| `POST` | `/v1/teacher/usb-keys/issue` | Öğretmen | Kendisi için yeni USB anahtar jetonu (`anahtar.tkk`) üretme (öncekileri iptal eder) |

### Yönetici İşlemleri
| Yöntem | Yol | Yetki | Açıklama |
|--------|-----|-------|----------|
| `GET` | `/v1/admin/overview` | Yönetici | Tahta, öğretmen, aktif anahtar özetleri ve okul ayarları |
| `GET` | `/v1/admin/boards` | Yönetici | Tüm tahtaları listeleme |
| `POST` | `/v1/admin/boards/pair` | Yönetici | 6 haneli kod veya QR ile tahta eşleştirme |
| `PATCH` | `/v1/admin/boards/:id` | Yönetici | Tahta sınıf adını güncelleme |
| `DELETE` | `/v1/admin/boards/:id` | Yönetici | Tahta kaydını silme |
| `POST` | `/v1/admin/boards/:id/unlock` | Yönetici | Tahta açma komutu gönderme |
| `POST` | `/v1/admin/boards/:id/lock` | Yönetici | Tahtayı kilitleme komutu gönderme |
| `POST` | `/v1/admin/boards/lock-all` | Yönetici | Tüm tahtalara toplu kilitleme komutu gönderme |
| `POST` | `/v1/admin/boards/:id/uninstall` | Yönetici | 8 haneli şifre doğrulaması ile tahtadan uzaktan kaldırma |
| `GET` | `/v1/admin/removal-code` | Yönetici | Okulun 8 haneli kaldırma şifresini alma |
| `GET` | `/v1/admin/teachers` | Yönetici | Öğretmenleri listeleme |
| `POST` | `/v1/admin/teachers` | Yönetici | Yeni öğretmen ekleme ve tek kullanımlık geçici parola üretme |
| `PATCH` | `/v1/admin/teachers/:id` | Yönetici | Öğretmen bilgisini veya aktif/pasif durumunu güncelleme |
| `DELETE` | `/v1/admin/teachers/:id` | Yönetici | Öğretmeni ve oturumlarını silme |
| `POST` | `/v1/admin/teachers/:id/reset-password` | Yönetici | Öğretmen parolasını sıfırlama |
| `GET` | `/v1/admin/usb-keys` | Yönetici | Üretilmiş USB anahtarlarını ve durumlarını listeleme |
| `POST` | `/v1/admin/usb-keys/issue` | Yönetici | Seçilen öğretmen için yeni USB anahtarı üretme |
| `POST` | `/v1/admin/usb-keys/:jti/revoke` | Yönetici | Belirli bir USB anahtarını iptal listesine ekleme |
| `GET` | `/v1/admin/logs` | Yönetici | Son denetim kayıtlarını listeleme (en fazla 500 kayıt) |

---

## Güvenlik Modeli

| Katman | Mekanizma |
|--------|-----------|
| **İmza ve Yetkilendirme** | Tüm komutlar ve USB anahtarları Ed25519 asimetrik anahtarla imzalanır; tahta yalnızca okul açık anahtarıyla doğrulanan token'ları kabul eder. |
| **Tekrar Saldırısı Önleme** | Tahta isteklerinde `x-board-id`, `x-timestamp` (±180 sn tolerans) ve veritabanında TTL indeksli tek kullanımlık `x-nonce` imzası zorunludur; komut `jti` değerleri tahta belleğinde saklanır. |
| **Parola ve Oturum** | Parolalar rastgele 16 bayt tuz ve `scrypt` (64 bayt) ile saklanır; `timingSafeEqual` ile karşılaştırılır. Refresh token çalınması (reuse) tespitinde kullanıcının tüm aktif oturumları düşürülür. |
| **Hız Sınırlama** | Hatalı girişler (15 dakikada 5 deneme), günlük kodlar ve kaldırma kodları (5 denemede 10 dakika blok) otomatik engellenir. |

---

## Derleme ve Dağıtım

### Web ve API Paketleme
```bash
npm run build:web
npm run bundle -w @tahta/api
```
- `npm run build:web`: `apps/admin`, `apps/teacher` ve `apps/board/ui` arayüzlerini Vite ile derler.
- `npm run bundle -w @tahta/api`: Vercel dağıtımı için `apps/api/api/index.js` dosyasını oluşturur.

### Üretim Paketleri (APK / EXE / DEB)
GitHub’da **Actions → Release → Run workflow** seçilerek üretim paketleri yayımlanır. Yapılandırma ve doğrulama seçeneği [kurulum belgesinde](docs/deployment.md#github-release) açıklanır. Yerelde Windows derlemesini şu komutla kontrol edebilirsiniz.

```bash
cargo check --manifest-path apps/board/ui/src-tauri/Cargo.toml --features embedded
```

---

## Testler ve Kod Kalitesi

Projede kaynak kodlarda yorum satırı bırakılmaması kuralı (`node tools/no-comments-check.js`) zorunlu olarak uygulanır.

```bash
node tools/no-comments-check.js
npm test
cargo test -p tahta-common -p tahta-board-core
```

- `npm test`: Önce yorum denetimini (`no-comments-check.js`), ardından `@tahta/api` içindeki 30 test grubunu (165 uçtan uca ve birim testi; gerçek MongoDB testi için `TEST_MONGODB_URI` tanımlanabilir) çalıştırır.
- `cargo test -p tahta-common -p tahta-board-core`: Rust/Node token uyumluluğunu, USB ayrıştırma birim testlerini ve gerçek Node API sürecine bağlanan Rust `e2e` testlerini koşturur.
- `npx playwright test tests/browser/board-screen.spec.js`: Tahtanın eşleşme ekranını, tuş takımını, çevrimdışı görünümü ve yeniden kilitlemeyi doğrular.
- GitHub Actions, Windows EXE ve Pardus DEB paketlerini kurar. Tahtanın kilit açma ve kapatma komutlarını onayladığını ve pencerenin her iki durumu uyguladığını denetler.

---

## Belgeler

- `docs/build.md` — APK, `.exe` ve `.deb` üretim adımları
- `docs/deployment.md` — Vercel + MongoDB Atlas sunucu ve tahta kurulumu
- `docs/api.md` — Ayrıntılı API şemaları ve hata kodları
- `docs/ui.md` — Mobil arayüz kiti ve ekran akışları
- `docs/decisions.md` — Mimari kararlar ve tasarım gerekçeleri
- `docs/roadmap.md` — Geliştirme fazları ve yol haritası
