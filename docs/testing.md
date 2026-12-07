# Test ve doğrulama

| Test katmanı | Konum | Neyi doğrular? |
| --- | --- | --- |
| API ve ortak JavaScript davranışı | [`apps/api/tests/`](../apps/api/tests/) | Oturum, erişim yetkisi, eşleşme, komut onayı, USB, sağlık uçları ve üretilmiş Vercel paketi |
| Rust protokolü | [`shared/rust/common/tests/`](../shared/rust/common/tests/) | JavaScript ve Rust arasında imza, özet ve veri biçimi uyumu |
| Rust tahta çekirdeği | [`apps/board/core/tests/`](../apps/board/core/tests/) | Gerçek yerel API ile eşleşme, kilit, USB ve yerel soket |
| Tarayıcı | [`tests/browser/`](../tests/browser/README.md) | Yönetici, öğretmen ve tahta ekranındaki kullanıcı akışları |
| CI kurulum ve kesinti testleri | [`scripts/ci/`](../scripts/ci/README.md) | Kurulu Windows/Pardus paketleri ve MongoDB bağlantısının toparlanması |

## Yerelde çalıştırma

Proje kökünden bağımlılıkları kurup kapsamına uygun komutları çalıştırın.

```bash
npm ci
npm run check
npm test
cargo test --locked -p tahta-common -p tahta-board-core
```

`npm test` kaynak yorumu denetimini ve API testlerini çalıştırır. Rust entegrasyon testleri gerçek bir yerel Node.js API açtığı için Node bağımlılıklarının da kurulmuş olması gerekir. Android anahtar deposu testi OpenSSL veya `keytool` eksikse atlanır.

Tarayıcı testleri API’nin sunduğu derlenmiş web dosyalarını kullanır. Panel veya ortak web kiti değiştiyse testten önce bu dosyaları üretin.

```bash
npm run build:web
npx playwright install chromium
npx playwright test tests/browser --workers=1
```

Chromium’un işletim sistemi bağımlılıklarına da ihtiyaç varsa Playwright kurulum seçeneğini kullanın. [Playwright tarayıcı kurulumu](https://playwright.dev/docs/browsers)

## Tahta bağlantı hataları

Tahta çekirdeğinin bağlantı testleri Ubuntu ve Windows CI işlerinde çalışır. Belirli senaryoları proje kökünden `cargo test --locked -p tahta-board-core connection_tests` ile yeniden çalıştırabilirsiniz. [Test kaynağı](../apps/board/core/src/connection_tests.rs)

| Senaryo | Beklenen sonuç |
| --- | --- |
| HTTP 200 ve HTML | Tahta eşleşmemiş kalır, kod göstermez ve geçersiz yanıt kaydı üretir. |
| HTTP 403 | Durum kodu 403 olarak izlenir. HTML gövdesi ve özel eşleşme kimliği tanılama kaydında yer almaz. |
| Yanıtın zamanında gelmemesi | Tahta isteği `timeout` olarak sınıflandırır. |
| Eksik JSON alanı veya HTML içeren 410 | Tahta kilitli ve çevrimdışı kalır. Cihaz kimliği ile USB iptal listesi korunur. |

Yerel API entegrasyon testlerinde komut teslimi ve onayı, cihazın yeniden başlaması, USB iptali ve soket üzerinden ekran bildirimleri de doğrulanır. [Tahta entegrasyon testleri](../apps/board/core/tests/)

## Kurulu paket ve kesinti testleri

- **Tahta paketi** CI, EXE veya DEB’i kurar ve test API’sinde tahtayı eşleştirir. Açma ve kapatma komutlarının onaylandığını ve ekranın iki durumu da uyguladığını doğrular.
- **MongoDB** CI, geçici gerçek MongoDB ile API testlerini tekrar çalıştırır. Ardından konteyneri duraklatıp hazır olma kontrolünün 503 verdiğini, canlılık kontrolünün yanıt verdiğini ve bağlantının toparlandığını doğrular.
- **Android** Yönetici ve öğretmen APK’ları üretilir ve imza doğrulanır. Tarayıcı testi, web arayüzünün örnek bir Android USB izin hatasına verdiği tepkiyi kontrol eder.

MongoDB ile yerel tekrar için `TEST_MONGODB_URI` değişkenini yalnızca bir test sunucusunun bağlantı adresine ayarlayın. Kesinti betiğinin ayrıca duraklatılabilecek geçici bir Docker konteynerine ihtiyacı vardır. MongoDB işi, `TEST_MONGODB_URI` kullanan testleri gerçek veritabanına yönlendirir. Çalıştırma ayrıntıları [CI betiklerinde](../scripts/ci/README.md) bulunur.

## GitHub Actions sonucunu okuma

- [`ci.yml`](../.github/workflows/ci.yml) Ubuntu, Windows, gerçek MongoDB ve tarayıcı işlerini çalıştırır.
- [`build.yml`](../.github/workflows/build.yml) test akışını çağırır ve başarılı paketleri Actions çıktısı olarak ekler.
- [`release.yml`](../.github/workflows/release.yml) sürümü doğrular ve paketleri toplar. Önizleme seçeneği ile yayın adımları [dağıtım rehberinde](deployment.md#github-release) yer alır.

Hata ayıklarken önce başarısız işin adına ve adımına bakın. Android indirme veya derleme gecikmelerinde Gradle ve NDK önbellek adımlarının sonucunu kontrol edin. [CI önbellekleri](build.md#ci-önbellekleri) Tarayıcı işi hata alırsa `browser-failures` çıktısı yüklenir. Okul ağı, fiziksel USB cihazı, telefon ve gerçek tahta ekranı için ayrıca [saha kontrollerini](roadmap.md#sahada-doğrulanacaklar) uygulayın.
