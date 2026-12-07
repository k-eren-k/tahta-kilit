# Android imza anahtarı yönetimi

Android, bir APK’nın mevcut uygulamanın üzerine güncelleme olarak kurulabilmesi için aynı imza anahtarını bekler. Bu araç TahtaKilit’in kalıcı imza anahtarını hazırlar ve GitHub Actions’ın imzalama sırasında kullanacağı gizli değerleri yapılandırır.

- `index.js`, hedef deponun imza ayarlarını denetler. Dört imza ayarı zaten varsa aracı tekrar çalıştırmak değerleri değiştirmez. Ayarlardan biri eksikse yerel yedeği kullanır veya yeni anahtar üretir ve dört değeri set olarak GitHub Secrets’a yazar. Mevcut kurulumu güncelleyecekseniz yedeğin dağıtılan APK’nın imzasına ait olduğunu kontrol edin.
- `openssl.js`, OpenSSL’i bulur ve PKCS#12 anahtar deposunu oluşturur.
- Yerel yedek kullanıcı dizinindeki `.tahtakilit/android/` altında `release.p12` ve `parola.txt` olarak saklanır. Bunlar üretim imzasını tekrar kullanmak için korunması gereken gizli dosyalardır.

Araç, GitHub CLI erişimiyle [`yayinla.bat`](../../scripts/yayinla.bat) akışında çağrılır. Burada anahtar hazırlanır. APK dosyasını imzalayan betik [`scripts/android/sign-apk.sh`](../../scripts/android/sign-apk.sh) içindedir. Ayrıntılar [derleme ve imzalama belgesinde](../../docs/build.md) yer alır.
