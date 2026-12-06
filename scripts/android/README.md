# Android paketleme betikleri

Bu dizin, yönetici ve öğretmen uygulamalarının Android paketlerini hazırlayan betikleri içerir. Tauri Android projesi oluşturulduktan sonra dosya kaydetme ve USB bağlantısı için gereken köprüler eklenir. Derleme tamamlanınca APK imzalanır ve imzası doğrulanır.

| Dosya | Görevi |
| --- | --- |
| `android-key-file-bridge.sh` | Android projelerine dosya kaydetme köprüsünü ve ilgili WebView ayarlarını ekler. |
| `android-key-file-bridge.kt` | Dosyayı kaydedip geri okuyarak doğrulayan Kotlin köprüsünün şablonudur. |
| `android-usb-bridge.sh` | Öğretmen uygulamasının USB sürücülerine erişmesini sağlayan Android köprüsünü ekler. |
| `android-allow-cleartext.sh` | `ALLOW_CLEARTEXT=true` seçildiğinde HTTP kullanılan test ortamı için Android manifestini düzenler. |
| `sign-apk.sh` | Derlenen APK’yı hizalar, imzalar ve paket imzasını doğrular. |

GitHub derlemesinde iki Android işi, kendi Gradle önbellek anahtarını arar. Tam eşleşme bulunamazsa önceden başarıyla tamamlanmış bir Linux Android işinin önbelleğinden ortak Gradle bağımlılıklarını alabilir. Gradle, gerekli dosyaları mevcut sürüm ve bağımlılık tanımlarına göre seçer. Gradle çalıştırıcısının indirdiği dağıtım ve derlemenin kullandığı NDK ayrı önbelleklerde tutulur. [CI önbellekleri](../../docs/build.md#ci-önbellekleri)

Betiklerin çalışma sırası ve hangi uygulamaya uygulandığı [GitHub derleme akışında](../../.github/workflows/build.yml) tanımlıdır. Kalıcı imza anahtarının hazırlanması [Android anahtar yönetimi](../../tools/android-key/README.md) aracının görevidir. Yerel derleme ve yayın ayarları [derleme belgesinde](../../docs/build.md) açıklanır.
