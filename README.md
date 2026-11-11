# TahtaKilit

Pardus akıllı tahtalarını açılışta kilitleyen; öğretmenin telefondan ya da müdürün hazırladığı flash bellekle açtığı sistem.

## Parçalar

| Parça | Teknoloji | Çıktı |
|-------|-----------|-------|
| Tahta servisi (`apps/board/core`, `apps/board/daemon`) | Rust, root systemd servisi | Pardus `.deb` içinde |
| Tahta ekranı (`apps/board/ui`) | Tauri 2 (kiosk) | Pardus `.deb`, Windows `.exe` |
| Öğretmen uygulaması (`apps/teacher`) | Tauri 2 mobil | Ayrı APK |
| Yönetici uygulaması (`apps/admin`) | Tauri 2 mobil | Ayrı APK |
| API (`apps/api`) | Node, Vercel uyumlu, MongoDB | Sunucu |
| Flash yazıcı (`apps/usb-writer`) | Node komut satırı | – |
| Mobil arayüz kiti (`packages/web-kit`) | Düz HTML/CSS/JS | Yönetici ve öğretmen uygulamalarında ortak |
| Ortak kod (`crates/common`, `packages/protocol`) | Rust ve JS | – |

Rust ve JS tarafı aynı imza/token biçimini kullanır; uyumluluk `crates/common/tests` ile ortak test vektörlerinden doğrulanır.

## Tek tıkla kurulum (Windows)

`kur.bat` dosyasını çift tıklayın. Atlas adresini bir kez yapıştırırsınız; gerisini kendisi yapar: gizli anahtarları ve müdür parolasını üretir (`.kurulum.json`, repoya girmez), veritabanını dener, Vercel'e yükler, adresi `api-url.txt` dosyasına yazar, GitHub'a yükler ve APK/exe/deb derlemesini başlatıp indirir. Tekrar çalıştırırsanız aynı ayarları kullanır.

## Sunucu adresi

Proje kökündeki `api-url.txt` dosyasına API adresinizi yazın; APK, exe ve tahta servisi derlenirken adresi içine alır, kullanıcıdan adres istenmez. Ayrıntı: `docs/deployment.md`.

## Hızlı başlangıç (geliştirme)

```
npm install
ADMIN_PASS=BirParola123 npm start
```

API `http://localhost:3000` adresinde açılır. `MONGODB_URI` verilmezse bellekte çalışır (`DATA_FILE` ile JSON'a yazılabilir). Ortam değişkenleri `.env.example` içindedir; `.env` otomatik okunmaz.

Tahta servisini ve ekranını denemek için (Linux):

```
cargo run -p tahta-kilit-daemon
cd apps/board/ui && npx tauri dev
```

## Anlık tasarım düzenlemeli demo

```
npm install
npm run demo
```

Yönetici ve öğretmen sitelerini HMR ile açar; CSS/JS değişiklikleri tarayıcıya kaydedince yansır. Gerçek akışlarla (eşleşme, açma, flash anahtarı, iptal) 4 öğretmen, 6 tahta ve günlük kayıtları oluşturur. Açılan adresler: yönetici `http://localhost:5001` (mudur / Demo-1234), öğretmen `http://localhost:5002` (ayse / Demo-1234). Ctrl+C ile kapanır; veriler bellekte tutulur, kalıcı değildir.

## Test

```
npm test
cargo test -p tahta-common -p tahta-board-core
```

Önce yorum denetimi (kodda yorum yasak), sonra API testleri, ardından Rust testleri çalışır. Rust uçtan uca testleri gerçek Node API sürecini başlatıp tahta motorunu ona bağlar. Gerçek MongoDB ile denemek için `TEST_MONGODB_URI` verin.

## Derleme

APK ve Windows `.exe` bu repoda GitHub Actions ile üretilir (`.github/workflows/build.yml`). Ayrıntı: `docs/build.md`.

## Belgeler

- `docs/build.md`: APK, exe, deb üretimi
- `docs/deployment.md`: sunucu (Vercel + MongoDB Atlas) ve tahta kurulumu
- `docs/decisions.md`: plandan farklar ve nedenleri
- `docs/roadmap.md`: faz durumu
- `docs/api.md`: uç noktalar
- `docs/ui.md`: mobil arayüz kiti ve ekranlar
