# TahtaKilit belgeleri

| İhtiyaç | Belge |
| --- | --- |
| Windows üzerinden ilk kurulum veya güncelleme | [Windows kurulum rehberi](kurulum.md) |
| Yerelde derleme, APK, EXE ve DEB paketleri | [Derleme](build.md) |
| Vercel, MongoDB, GitHub Release ve bağlantı teşhisi | [Dağıtım ve arıza teşhisi](deployment.md) |
| İstek ve yanıt biçimleri | [API](api.md) |
| Mobil ekranlar ve ortak bileşenler | [Arayüz](ui.md) |
| Mimari tercihler ve saha kontrolleri | [Kararlar](decisions.md) · [Yol haritası](roadmap.md) |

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
