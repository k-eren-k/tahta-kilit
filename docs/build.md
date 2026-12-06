# Derleme ve paketler

Proje kökünde Node.js 22 veya daha yeni bir sürümle `npm ci` çalıştırın. Tahta paketleri Rust ve Tauri gerektirir. Derleme için gereken sistem araçlarını hedef platforma göre kurun. [Tauri önkoşulları](https://v2.tauri.app/start/prerequisites/)

## GitHub Actions

[CI iş akışı](../.github/workflows/ci.yml) API, Rust, MongoDB ve tarayıcı testlerini çalıştırır. [Build iş akışı](../.github/workflows/build.yml) CI’ı çağırır ve paketleri kurulum kontrolleriyle birlikte üretir.

| Actions çıktısı | İçerik |
| --- | --- |
| `apk-admin` | Yönetici için `tahta-kilit-admin.apk` |
| `apk-teacher` | Öğretmen için `tahta-kilit-teacher.apk` |
| `pardus-deb` | Tahta servisi, ekran, açılış dosyaları ve yardımcı `kur.sh` |
| `windows-exe` | Windows tahta uygulamasının NSIS kurulum dosyası |

Test paketlerine sunucu adresi vermek için depo değişkeni `API_URL` kullanılır. HTTP üzerinden çalışan test sunucusunda Android için `ALLOW_CLEARTEXT=true` seçeneği vardır. Üretim paketlerine HTTPS adresi verin. Dosyaları Releases bölümüne eklemek veya yalnız indirmek için [yayın ve önizleme adımlarını](deployment.md#github-release) izleyin.

## Android imzası

- Kalıcı imza ile derlemek için GitHub Actions secrets bölümünde `ANDROID_KEYSTORE_BASE64` ve `ANDROID_KEYSTORE_PASSWORD` tanımlayın. Anahtarın diğer değerleri için gerektiğinde `ANDROID_KEY_ALIAS` ve `ANDROID_KEY_PASSWORD` kullanılır.
- `scripts\yayinla.bat` akışının çağırdığı [Android anahtar yönetimi](../tools/android-key/README.md) aracı anahtarı hazırlayabilir. Windows’ta yerel yedek `%USERPROFILE%\.tahtakilit\android` dizinindedir.
- Önizleme veya normal Build çalıştırmasında kalıcı anahtar yoksa geçici imza kullanılabilir. Gerçek Release çalıştırması kalıcı imza ister. Mevcut uygulamanın üzerine kurmak için paket kimliğini ve imza sertifikasını koruyun. Android, daha düşük `versionCode` değerli APK’yı kurmaz. Her yeni dağıtım için sürüm kodunun arttığını kontrol edin. İş akışı kodu derleme zamanının dakikasından üretir. Aynı dakika içinde oluşturulan iki paketin kodu eşit olabilir. [Android paketleme betikleri](../scripts/android/README.md) · [Android sürümleme kuralları](https://developer.android.com/studio/publish/versioning)

## Yerel derleme

### Web ve Vercel

```bash
npm run build:web
npm run bundle -w @tahta/api
```

İlk komut yönetici, öğretmen ve tahta arayüzlerini derler. İlk iki panelin kopyaları `apps/api/public/idare/` ve `apps/api/public/ogretmen/` altına gider. İkinci komut Vercel işlevi olan `apps/api/api/index.js` dosyasını üretir. [Kaynaklar ve çıktılar](development.md#üretilen-dosyalar)

### Pardus DEB (Linux)

Rust derlemesinde Tauri’nin Linux paketleri ve Pardus paketi için sistem araçları gerekir. CI’ın paket listesi [Build iş akışında](../.github/workflows/build.yml) tanımlıdır. Proje kökünden çalıştırın.

```bash
cargo build --release -p tahta-kilit-daemon
cd apps/board/ui
npx tauri build --bundles deb
```

Paket `target/release/bundle/deb/` altında oluşur. Servis ve ekranın kurulum sonrası kontrolü için [Pardus dağıtım adımlarına](deployment.md#tahta-pardus-x11) bakın.

### Windows EXE

Windows’ta `scripts\derle.bat` çalıştırılabilir. Betik Rust ve Visual Studio C++ araçlarını kontrol eder, eksik araçlardan sonra yeniden çalıştırılmasını isteyebilir ve derlenen EXE’yi `cikti-pc\` klasörüne kopyalar. Elle derlemek için proje kökündeki PowerShell’de şu komutları çalıştırın.

```powershell
Set-Location apps/board/ui
npx tauri build --bundles nsis -- --features embedded
```

Elle derlemenin çıktısı `target/release/bundle/nsis/` altındadır. `embedded` özelliği tahta çekirdeğini Windows arayüzünün içinde çalıştırır.

### Android APK

Android SDK, NDK, Java ve Rust hedefleri gerekir. Her panel kendi `src-tauri/` yapılandırmasını kullanır. Yerel derlemede [Build iş akışındaki](../.github/workflows/build.yml) hazırlama sırasını izleyin. İş akışı önce Tauri Android projelerini hazırlar. İki panele dosya kaydetme köprüsü, öğretmen paneline ayrıca yerel USB köprüsü ekler. ARM64 ve ARMv7 hedeflerini derler ve her panelin çıkış APK’sını imzalar. [Android betiklerinin görevleri](../scripts/android/README.md)

## CI önbellekleri

| Önbellek | Ne zaman yeniden kullanılır? |
| --- | --- |
| npm bağımlılıkları | Node kurulum adımı paket kilidiyle uyumlu indirmeleri geri yükler. `npm ci` her işte çalışır. |
| Rust bağımlılıkları | Cargo önbelleği işletim sistemi, araç zinciri ve bağımlılıklara göre seçilir. Testler ve paketleme normal adımlarını çalıştırır. |
| Gradle bağımlılıkları | Önce panelin kendi anahtarı aranır. Tam eşleşme olmayan Android işleri önceki bir Linux önbelleğindeki ortak bağımlılıkları kullanabilir. |
| Gradle dağıtımı | Tauri’nin Android için oluşturduğu `gradle-wrapper.properties` dosyasının özetiyle seçilir. İki panel aynı dağıtımı kullanıyorsa aynı önbellekten yararlanır. |
| Android NDK | Tam NDK sürümü, işletim sistemi ve mimariyle anahtarlanır. Android SDK adımı seçilen sürümleri kontrol eder ve eksik parçaları kurar. |

Önbellek isteğinin sonucunu ilgili işin adım günlüğünde görebilirsiniz. İlk derleme eksik dosyaları indirir ve başarılı iş sonunda kayıt oluşturur. APK, EXE ve DEB paketleri ayrı Actions çıktıları olarak yüklenir.

## Paketleri doğrulama

Actions çıktısını ilgili çalıştırmanın **Artifacts** bölümünden, yayımlanmış paketi **Releases** bölümünden indirin. Release dosyasını açmadan önce `SHA256SUMS.txt` içindeki özeti dosyanın yerel SHA-256 değeriyle karşılaştırabilirsiniz. Linux’ta tüm yayın dosyaları aynı klasördeyse `sha256sum --check SHA256SUMS.txt`, Windows’ta tek dosya için `Get-FileHash -Algorithm SHA256 .\paket.exe` kullanılabilir. Kurulum ve uygulama davranışını doğrulamak için [test rehberine](testing.md#kurulu-paket-ve-kesinti-testleri) bakın.
