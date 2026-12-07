# Yönetici paneli

Okul yöneticisi bu uygulamayla tahtaları eşleştirir, sınıf adlarını düzenler, öğretmen hesaplarını yönetir ve USB anahtarlarını takip eder. Panel ayrıca tahtalara kilitleme, güncelleme veya kaldırma komutu göndermek ve cihazların bağlantı durumunu incelemek için kullanılır. Web ve Android sürümleri aynı ekran kaynaklarından derlenir.

## Nereden başlanır?

| Konum | Görevi |
| --- | --- |
| `src/main.js` | Oturum açma akışı ve alt gezinme sekmeleri |
| `src/overview.js` | Okul özeti, bağlantı ve sürüm teşhisi |
| `src/boards-tab.js`, `src/board-actions.js` ve `src/board-sheets.js` | Tahta listesi, eşleştirme ve yönetim işlemleri |
| `src/people.js`, `src/teachers.js` ve `src/keys.js` | Öğretmen ve USB anahtarı ekranları |
| `src/scanner.js` ve `src/qr-decode.js` | Eşleştirme sırasında QR kodunu okuma |
| `src-tauri/` | Android uygulamasının Tauri yapılandırması ve paket kaynakları |

Uygulama [API’ye](../api/README.md) bağlanır ve [ortak web kitini](../../shared/js/web-kit/README.md) kullanır. Örnek verilerle denemek için [geliştirme demosunu](../../tools/dev/demo/README.md) çalıştırın. `npm run build:web` web çıktısını oluşturur ve Vercel’in `/idare/` adresinde sunduğu `apps/api/public/idare/` dizinine kopyalar. APK üretimi [derleme belgesinde](../../docs/build.md) anlatılır.
