# TahtaKilit belgeleri

| İhtiyaç | Belge |
| --- | --- |
| İlk kurulum, telefona APK ve tahtaya paket yükleme | [Windows üzerinden kurulum](kurulum.md) |
| Bileşenler, eşleşme, kilit ve çevrimdışı çalışma | [Sistem mimarisi](architecture.md) |
| Demo, simülatör ve kaynak değiştirme | [Yerel geliştirme](development.md) |
| Yerelde veya GitHub Actions üzerinde APK, EXE ve DEB üretme | [Derleme ve paketler](build.md) |
| Vercel, MongoDB, sunucu adresi ve GitHub Release | [Dağıtım ve işletim](deployment.md) |
| Bağlantı, eşleşme, komut onayı veya güncelleme hatası | [Arıza teşhisi](troubleshooting.md) |
| HTTP uçları, kimlik doğrulama ve komut durumları | [API başvurusu](api.md) |
| Paneller, tahta ekranı ve ortak bileşenler | [Arayüz ve kullanıcı akışları](ui.md) |
| Yerel testleri çalıştırma ve CI sonucunu okuma | [Test ve doğrulama](testing.md) |
| Var olan mimari tercihlerin gerekçeleri | [Mimari kararlar](decisions.md) |
| Gerçek telefon, tahta ve okul ağı üzerinde doğrulama | [Yol haritası ve saha doğrulaması](roadmap.md) |

## Kaynak haritası

| Dizin | Burada ne var? |
| --- | --- |
| [`apps/api/src/`](../apps/api/src/) | `auth/` kimlik ve erişim denetimini, `boards/` tahta komutları ve anahtar işlemlerini, `routes/` HTTP uç noktalarını, `db/` veri depolamayı içerir. |
| [`apps/admin-panel/`](../apps/admin-panel/) ve [`apps/teacher-panel/`](../apps/teacher-panel/) | Yönetici ve öğretmen ekranlarının kaynağı `src/` altında. Android paket ayarları `src-tauri/` altında. |
| [`apps/board/`](../apps/board/) | `core/` tahta mantığı, `daemon/` Pardus servisi, `ui/` ekran ve Tauri uygulaması, `packaging/` Pardus kurulum dosyaları. |
| [`apps/usb-writer/`](../apps/usb-writer/) | Komut satırından USB anahtarı yazma uygulaması. |
| [`shared/js/web-kit/`](../shared/js/web-kit/) | Ortak API istemcisi, hesap ve giriş ekranları, tahta kartları, bileşenler ve çeviriler. |
| [`shared/js/protocol/`](../shared/js/protocol/) ve [`shared/rust/common/`](../shared/rust/common/) | JavaScript ve Rust için paylaşılan protokol kodu. |
| [`scripts/`](../scripts/) | Windows başlatıcıları, Android paketleme betikleri ve CI yardımcıları. |
| [`tools/`](../tools/) | Vercel dağıtım yardımcısı, Android anahtar yönetimi, demo, tahta simülatörü, derleme ve kalite araçları. |
| [`assets/`](../assets/) | Ortak ikon kaynakları, ikon manifesti ve referans görselleri. Uygulamaların kendi paket ikonları ilgili uygulama dizininde bulunur. |

API testleri [`apps/api/tests/`](../apps/api/tests/), tahta entegrasyon testleri [`apps/board/core/tests/`](../apps/board/core/tests/) ve tarayıcı testleri [`tests/browser/`](../tests/browser/) altındadır.

## Vercel için üretilen dosyalar

- `npm run bundle -w @tahta/api` sunucu kaynağından [`apps/api/api/index.js`](../apps/api/api/index.js) dosyasını üretir.
- `npm run build:web` yönetici ve öğretmen derlemelerini [`apps/api/public/idare/`](../apps/api/public/idare/) ve [`apps/api/public/ogretmen/`](../apps/api/public/ogretmen/) altına kopyalar. [Durum sayfasının](../apps/api/public/durum/index.html) kaynağı kendi dizinindedir.
- Geliştirme demosu ve simülatör [`tools/dev/`](../tools/dev/) altında yer alır. Demo proje kökünden `npm run demo` ile başlatılır.
