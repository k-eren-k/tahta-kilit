# Derleme

## GitHub Actions (önerilen)
`.github/workflows/build.yml` her push'ta test eder; ardından şunları üretir ve artifact olarak yükler:

| Artifact | İçerik |
|----------|--------|
| `apk-admin` | `tahta-kilit-admin.apk` |
| `apk-teacher` | `tahta-kilit-teacher.apk` |
| `pardus-deb` | Tahta paketi (servis + ekran + systemd/LightDM dosyaları) |
| `windows-exe` | Tahta ekranı kurulum `.exe` (NSIS) |

`v1.0.0` gibi bir etiket (tag) atılırsa hepsi bir GitHub sürümüne eklenir.

Repo ayarları:
- Variables: `API_URL` (Windows exe'ye gömülen API adresi), `ALLOW_CLEARTEXT=true` (yalnız `http://` API ile denemede)
- Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. `yayinla.bat` bunları `tools/android-key` ile bir kere üretip GitHub'a yükler (PKCS12, 10000 gün; OpenSSL Git for Windows ile gelir). Yedek `%USERPROFILE%\.tahtakilit\android` klasörüne yazılır. Secret yoksa `tools/sign-apk.sh` geçici anahtar kullanır ve iş günlüğüne uyarı yazar; bu APK kurulur ama bir sonraki sürüm üzerine kurulamaz (silip yeniden kurmak gerekir).
- Sürüm kodu (`versionCode`): `build.yml` her derlemede dakika cinsinden zaman damgasını verir; yeni APK her zaman eskisinden büyük olur ve güncelleme olarak kurulur.

## Yerelde (Linux)
```
npm install
cargo build --release -p tahta-kilit-daemon
cd apps/board/ui && npx tauri build --bundles deb
```
Paket `target/release/bundle/deb/` altına çıkar. Kurulum: `sudo apt install ./Tahta*.deb`, sonra `/etc/tahtakilit/daemon.env` içindeki `API_URL` değerini düzeltip `sudo systemctl restart tahtakilit-daemon tahtakilit-ui`.

## Windows exe (kendi bilgisayarınızda)
`derle.bat` dosyasına çift tıklayın. Rust ve Visual Studio C++ araçlarını yoksa kendisi kurar (kurulum sonrası bir kez yeniden çalıştırmanız gerekir), sonra exe'yi `cikti-pc` klasörüne koyar. APK için Android SDK gerektiği için GitHub derlemesi (`yayinla.bat`) kullanılır.

Elle yapmak isterseniz:
`cd apps\board\ui` ardından `npx tauri build --bundles nsis -- --features embedded`. Windows'ta servis ekranın içinde çalışır; kilit ekranındayken yeni bir USB birim takıldığında Windows olay bildirimi taramayı tetikler. PowerShell/CIM taraması gizli çalışır; sürekli USB taraması yapılmaz. Windows kurucusu uygulamayı bilgisayar başlangıcında çalıştırmak için tek bir makine-geneli kayıt ekler.
