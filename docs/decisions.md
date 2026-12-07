# Mimari kararlar

Bu belge, TahtaKilit’in güncel yapısını belirleyen tercihleri ve bir değişiklik sırasında korunması gereken davranışları kaydeder. Bileşenler arasındaki akış [sistem mimarisinde](architecture.md) anlatılır.

| Karar | Gerekçe ve sonucu |
| --- | --- |
| JavaScript ve Rust ortak kodu `shared/` altında | Node.js paketlerini npm çalışma alanı, Rust kütüphanesini Cargo çalışma alanı yönetir. Dil sınırı dizinden anlaşılır ve iki protokol uygulamasının uyumu ortak vektörlerle sınanır. |
| Yönetici ve öğretmen için ortak web kiti | Kart, form, oturum ve hata gösterimi iki panelde aynı davranır. Uygulamaya özel işlemler kendi panel dizininde kalır. |
| API’de Node.js HTTP sunucusu ve üretilen Vercel paketi | Yerel sunucu ve Vercel giriş noktası aynı uygulamayı kullanır. Derleme çıktıları değişen kaynaklarla birlikte güncellenir. |
| Üretimde MongoDB, yerelde bellek veya dosya | Demo ve testler kendi verilerini oluşturabilir. Vercel üretiminde MongoDB yapılandırması gerekir. Hazır olma kontrolü veritabanına gerçek sorgu gönderir. |
| Kullanıcı parolaları için scrypt | Sunucu parolaların doğrulanabilir özetini saklar. Oturum yenileme, kısa ömürlü erişim anahtarından ayrı yürür. |
| Kilit mantığı için Rust, pencere için Tauri | Tahtanın komutu uygulaması ve pencerenin bunu göstermesi ayrı ayrı izlenir. Pardus ekranı yerel servise soketle bağlanır. Windows aynı çekirdeği uygulamanın içinde çalıştırır. |
| Komutların kimlikle ve tahta onayıyla izlenmesi | Ağ hatasında aynı komut tekrar sunulabilir. Tahta önceki işlem sonucunu saklayarak aynı eylemin yeniden uygulanmasını önler. |
| Günlük şifre için sunucu doğrulaması, USB için yerel doğrulama | Günlük şifre sunucuda denetlenir. USB anahtarı uygun saat, imza ve iptal bilgisi varsa çevrimdışı değerlendirilebilir. Yeni USB anahtarı dosya kaydı tamamlandıktan sonra etkinleştirilir. |
| APK güncellemelerinde kalıcı imza | Android mevcut uygulamaya güncelleme kurarken imza eşleşmesini ve artan sürüm kodunu kontrol eder. Üretim yayını kalıcı anahtar kullanır. |
| Tahta güncellemelerinde hedef sürüm ve dosya özeti | Güncelleme komutu paket bilgilerini imzaya bağlar. Tahta dosya özetini doğrular ve hedef sürüm çalışınca sunucu kurulumu tamamlandı olarak kaydeder. |

## Değişiklik sırasında birlikte kontrol edilecek yerler

- Protokol alanı değiştiğinde [JavaScript](../shared/js/protocol/README.md) ve [Rust](../shared/rust/common/README.md) uygulamalarını ve uyumluluk testlerini birlikte inceleyin.
- Komut veya ekran durumu değiştiğinde tahta çekirdeğini, API durum sözleşmesini ve panel göstergelerini birlikte kontrol edin. [API başvurusu](api.md#komut-sonucunu-okuma)
- Dağıtım veya derleme yolu değiştiğinde uygulama kaynaklarını, üretilen dosyaları ve ilgili GitHub akışını birlikte doğrulayın. [Derleme](build.md) · [Test ve doğrulama](testing.md)
