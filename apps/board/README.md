# Akıllı tahta uygulaması

Bu uygulama Windows ve Pardus tahtalarında kilit ekranını yönetir. Kendini [sunucuyla](../api/README.md) eşleştirir, uzaktan açma ve kilitleme komutlarını işler, günlük şifreyi veya uygun USB anahtarını değerlendirir. Uygulanan komutları ve ekran durumunu sunucuya bildirir.

## Dizin haritası

| Dizin | Görevi |
| --- | --- |
| `core/` | Rust ile yazılmış kilit, bağlantı, eşleştirme, USB, zamanlama ve güncelleme mantığı |
| `daemon/` | Pardus’ta çalışan arka plan servisi |
| `ui/` | Kilit ekranı, tuş takımı ve pencere durumunu yöneten Tauri uygulaması |
| `packaging/` | Pardus DEB paketinin servis, masaüstü otomatik başlatma ve kurulum dosyaları |

Pardus’ta systemd servisi ve X11 oturumunda açılan ekran yerel soket üzerinden haberleşir. Windows’ta tahta çekirdeği kullanıcı oturumunda açılan ekran uygulamasına gömülüdür. Her iki platformun kullandığı ortak doğrulama kodu [Rust protokol kütüphanesinde](../../shared/rust/common/README.md) bulunur.

Çekirdek ve API entegrasyonu için proje kökünden `cargo test --locked -p tahta-board-core` çalıştırın. Ekranı tarayıcıda denemek için [tahta simülatörünü](../../tools/dev/board-simulator/README.md) kullanabilirsiniz. [Paket derleme](../../docs/build.md) ve [bağlantı teşhisi](../../docs/troubleshooting.md) adımları ayrı belgelerde bulunur.
