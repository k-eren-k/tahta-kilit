# Derleme

## GitHub Actions (önerilen)
`.github/workflows/ci.yml` API, Rust, MongoDB ve tarayıcı testlerini çalıştırır. `build.yml` bu testleri paketlemeden önce çağırır ve aşağıdaki dosyaları Actions çıktısı olarak yükler.

| Artifact | İçerik |
|----------|--------|
| `apk-admin` | `tahta-kilit-admin.apk` |
| `apk-teacher` | `tahta-kilit-teacher.apk` |
| `pardus-deb` | Tahta paketi (servis + ekran + systemd ve masaüstü otomatik başlatma dosyaları) |
| `windows-exe` | Tahta ekranı kurulum `.exe` (NSIS) |

Yayın için **Actions → Release → Run workflow** seçilir veya paket sürümüyle eşleşen `vX.Y.Z` etiketi gönderilir. [Yayın ve önizleme adımları](deployment.md#github-release)

Repo ayarları:
- Variables: `API_URL` (paketlere gömülen API adresi), `ALLOW_CLEARTEXT=true` (yalnız `http://` API ile denemede)
- Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. `scripts\yayinla.bat` bunları `tools/android-key` ile bir kere üretip GitHub'a yükler (PKCS12, 10000 gün; OpenSSL Git for Windows ile gelir). Yedek `%USERPROFILE%\.tahtakilit\android` klasörüne yazılır. Secret yoksa `scripts/android/sign-apk.sh` geçici anahtar kullanır ve iş günlüğüne uyarı yazar; bu APK kurulur ama bir sonraki sürüm üzerine kurulamaz (silip yeniden kurmak gerekir).
- Android sürüm kodu (`versionCode`) derleme zamanının dakika değerinden üretilir. Android’in güncelleme kabul etmesi için yeni paketin sürüm kodu daha büyük, imzası aynı olmalıdır.

## Kaynaklar ve paketleme

- Yönetici ve öğretmen uygulamaları `apps/admin-panel/` ve `apps/teacher-panel/` içindedir. Tauri yapılandırmaları her uygulamanın `src-tauri/` altındadır.
- `scripts/android/` Android köprüleri ve paket imzalama betiklerini, `scripts/ci/` kurulu paket ve MongoDB kontrollerini içerir.
- `npm run build:web` arayüzleri derler ve mobil web uygulamalarının Vercel kopyalarını günceller. `npm run bundle -w @tahta/api` Vercel’in sunucu dosyasını üretir.

## Yerelde (Linux)
```
npm install
cargo build --release -p tahta-kilit-daemon
cd apps/board/ui && npx tauri build --bundles deb
```
Paket proje kökündeki `target/release/bundle/deb/` altına çıkar. Ekran masaüstü oturumuyla birlikte başlar. Kurulum: `sudo apt install ./Tahta*.deb`, sonra `/etc/tahtakilit/daemon.env` içindeki `API_URL` değerini düzeltip `sudo systemctl restart tahtakilit-daemon.service`.

## Windows exe (kendi bilgisayarınızda)
`scripts\derle.bat` dosyasına çift tıklayın. Rust ve Visual Studio C++ araçlarını yoksa kendisi kurar (kurulum sonrası bir kez yeniden çalıştırmanız gerekir), sonra exe'yi `cikti-pc` klasörüne koyar. APK için Android SDK gerektiği için GitHub derlemesi (`scripts\yayinla.bat`) kullanılır.

Elle yapmak isterseniz:
`cd apps\board\ui` ardından `npx tauri build --bundles nsis -- --features embedded`. Windows'ta servis ekranın içinde çalışır; kilit ekranındayken yeni bir USB birim takıldığında Windows olay bildirimi taramayı tetikler. PowerShell/CIM taraması gizli çalışır; sürekli USB taraması yapılmaz. Windows kurucusu uygulamayı bilgisayar başlangıcında çalıştırmak için tek bir makine-geneli kayıt ekler.
