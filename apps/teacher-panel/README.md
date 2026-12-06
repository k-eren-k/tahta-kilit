# Öğretmen paneli

Öğretmenler bu uygulamadan tahtaları görür, favori sınıflarına ulaşır ve açma ya da kilitleme komutu gönderir. Panel komutun tahta tarafından onaylanmasını izler. Günlük şifre ve flash bellek anahtarı işlemleri de buradadır. Web ve Android sürümleri aynı ekran kaynaklarından derlenir.

## Nereden başlanır?

| Konum | Görevi |
| --- | --- |
| `src/main.js` | Öğretmen oturumu ve gezinme |
| `src/boards-screen.js` | Tahta listesi, favoriler ve açma ile kilitleme akışı |
| `src/daily-code-card.js` ve `src/account-screen.js` | Günlük şifre ve hesap ekranları |
| `src/flash-sheet.js` ve `src/flash-bridge.js` | USB sürücüsü seçme, anahtarı yazdırma ve dosya işlemleri |
| `android/UsbBridge.kt` ve `src-tauri/` | Android USB köprüsü ve Tauri paket yapılandırması |

Uygulama [API’ye](../api/README.md) bağlanır ve [ortak web kitini](../../shared/js/web-kit/README.md) kullanır. Örnek tahtalarla denemek için [geliştirme demosuna](../../tools/dev/demo/README.md) bakın. `npm run build:web` web çıktısını oluşturur ve Vercel’in `/ogretmen/` adresinde sunduğu `apps/api/public/ogretmen/` dizinine kopyalar. Android paketleme adımları [derleme belgesindedir](../../docs/build.md).
