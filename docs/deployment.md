# Dağıtım ve işletim

Üretim kurulumu üç parçadan oluşur. Vercel API’yi ve tarayıcı panellerini sunar. MongoDB Atlas okul verilerini saklar. GitHub Actions telefona ve tahtaya kurulacak paketleri üretir. İlk defa Windows üzerinden kurulum yapanlar [adım adım kurulum rehberini](kurulum.md) izleyebilir.

## Otomatik kurulum

`scripts\kur.bat` Vercel projesini hazırlar, Atlas bağlantısını doğrular ve üretim dağıtımını yapar. Hazır olma kontrolü başarılı olduğunda proje kökündeki `api-url.txt` güncellenir ve GitHub derlemesi başlatılır. `scripts\guncelle.bat` aynı kurulumu sonraki kaynak sürümüyle günceller. Betiklerin dağıtım ve GitHub adımları [Windows betikleri](../scripts/README.md) ve [dağıtım aracı](../tools/deploy/README.md) belgelerinde açıklanır.

## Sunucu adresi

| İstemci | API adresi nasıl seçilir? |
| --- | --- |
| Tarayıcı panelleri | Açıldıkları site kökeni üzerinden `/v1` çağrılır. Yerel demoda Vite istekleri demo API’sine yönlendirir. |
| Android panelleri | Derleme varsayılanı sırasıyla `VITE_API_URL`, `TAHTA_API_URL` ve kökteki `api-url.txt` dosyasından alınır. Adres yoksa uygulama ilk açılışta sunucu ayarını gösterir. |
| Windows ve Pardus tahta | Önce çalışma ortamındaki `API_URL` kullanılır. Paket derlemesinde sırasıyla `TAHTA_API_URL` ve kökteki `api-url.txt` okunur. Adres verilmemişse `http://localhost:3000` kullanılır. |
| GitHub Actions | Depo değişkeni `API_URL` derleme ortamına `TAHTA_API_URL` olarak aktarılır. |

Üretim adresi olarak `https://okul.example` biçiminde temel adresi kullanın. Uygulamalar `/v1` yollarını ekler. Bir paket farklı bir dağıtım için hazırlanmışsa önce etkili adresi kontrol edin. [Ağ ve adres teşhisi](troubleshooting.md#önce-sunucu-adresini-ve-ağı-kontrol-edin)

## Sunucu (Vercel + MongoDB Atlas)

1. Atlas’ta bir veritabanı kullanıcısı oluşturun ve bağlantı dizesini **Connect → Drivers** bölümünden alın. Bağlantı dizesine parola yazarken özel karakterler için URL kodlaması kullanın. [Atlas bağlantı adımları](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/) · [MongoDB bağlantı dizesi](https://www.mongodb.com/docs/manual/reference/connection-string-options/)
2. Atlas ağ erişim listesine Vercel dağıtımının ve kurulumu çalıştıran ortamın yetkili çıkış kaynaklarını ekleyin. Kurumunuzun onayladığı bağlantı düzenini kullanın. [Atlas IP erişim listesi](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
3. Elle dağıtım yapıyorsanız proje kökünde `npm ci` çalıştırın. İlk kurulum için `npm run secrets -w @tahta/api` iki sunucu anahtarını üretir. Atlas değişkenlerini kullanarak `npm run indexes -w @tahta/api` komutuyla indeksleri hazırlayın.
4. Git bağlantılı Vercel projesinde **Root Directory** olarak `apps/api` seçin. Yönetici veya öğretmen kaynakları değiştiğinde `npm run build:web`, sunucu kaynağı değiştiğinde `npm run bundle -w @tahta/api` ile dağıtımda kullanılan çıktıları üretin. [Vercel proje ayarları](https://vercel.com/docs/project-configuration/general-settings#root-directory) · [Üretilen dosyalar](development.md#üretilen-dosyalar)
5. Üretim ortamındaki değişkenleri Vercel’e tanımlayın. Ortam değişkenlerini değiştirdikten sonra yeni bir dağıtım oluşturun. [Vercel ortam değişkenleri](https://vercel.com/docs/environment-variables)

| Değişken | Kullanımı |
| --- | --- |
| `MONGODB_URI` | Atlas kimlik bilgilerini içeren bağlantı dizesi |
| `MONGODB_DB` | Veritabanı adı. Varsayılan değer `tahtakilit`. |
| `ADMIN_USER`, `ADMIN_PASS` | Yeni veritabanında ilk yönetici hesabını oluşturur. Mevcut yönetici parolası panelden değiştirilir. |
| `SCHOOL_PRIVATE_KEY`, `ACCESS_TOKEN_SECRET` | Üretimde gereken okul imza anahtarı ve oturum sırrı. Aynı okulun sürüm güncellemelerinde mevcut değerleri koruyun. |
| `NODE_ENV` | Üretimde `production` |
| `TAHTA_REQUIRE_MONGODB` | Vercel dışındaki kurulumlarda da MongoDB’yi zorunlu yapmak için `true` |
| `CORS_ORIGINS` | Ayrı kökenden sunulan web istemcileri için izinli kökenler |
| `TAHTA_GITHUB_REPO` | Tahta güncelleme paketlerinin alınacağı `sahip/depo`. API ayrıca `GITHUB_REPO` veya Vercel’in Git depo bilgisini kullanabilir. |

### Dağıtımı doğrulama

- `GET /v1/health/live` API’nin yanıt verdiğini gösterir. `GET /v1/health/ready` veritabanına da erişir. Üretim dağıtımında hazır olma yanıtında HTTP 200, `ok: true`, `storage: "mongodb"` ve sayısal `dbLatencyMs` arayın. [API sağlık uçları](api.md#sağlık-ve-oturum)
- `/idare/` ve `/ogretmen/` adreslerinin açıldığını kontrol edin. Yeni kurulumda bir tahtayı eşleştirip hem açma hem kilitleme onayını deneyin.
- Üretim güncellemesinden sonra aynı okul verilerinin açıldığını, eşleşmiş tahtanın yeniden bağlandığını ve beklenen sürümün raporlandığını kontrol edin. Başarısızlıkta istek kimliğiyle [arıza teşhisine](troubleshooting.md) geçin.

## GitHub Release

1. Kök `package.json`, `apps/admin-panel/src-tauri/tauri.conf.json`, `apps/teacher-panel/src-tauri/tauri.conf.json`, `apps/board/ui/src-tauri/tauri.conf.json` ve `apps/board/core/Cargo.toml` sürümlerini eşitleyin. Release akışı `X.Y.Z` biçiminden `vX.Y.Z` etiketini üretir. Etiket başka bir commit’i gösteriyorsa akış durur.
2. Dağıtılacak paketler için depo ayarlarında `API_URL` ve [kalıcı Android imzasını](build.md#android-imzası) kontrol edin.
3. GitHub’da **Actions → Release → Run workflow** yolundan derlenecek dalı seçin. Çıktıları incelemek için **Paketleri derle ve doğrula, release yayımlama** seçeneğini işaretleyin. Dosyalar çalıştırmanın `release-preview` çıktısına yüklenir. Gerçek yayın için seçeneği boş bırakın. Sürümle eşleşen bir `vX.Y.Z` etiketi gönderildiğinde de yayın akışı başlar.
4. Başarılı yayın, iki APK, Windows EXE, Pardus DEB, `kur.sh` ve `SHA256SUMS.txt` dosyalarını **Releases** bölümüne koyar. [Release iş akışı](../.github/workflows/release.yml) · [Paketler ve doğrulama](build.md)

Tahta güncellemesi göndermeden önce API’nin doğru GitHub deposunu kullandığını ve hedef sürümün paket listesinde göründüğünü kontrol edin. API, GitHub Release bilgilerini kimlik bilgisi olmadan sorgular ve dosyanın yayımlanmış HTTPS adresini kullanır. `yayinla.bat` ilk çalıştırmada yeni depo açarsa bunu özel oluşturur. Özel depodaki **Actions** paketlerini yetkili kullanıcı Actions üzerinden indirebilir. Tahtanın uzaktan güncellemesi için herkese açık bir Release veya [API üzerinden](api.md#komut-sonucunu-okuma) cihazın ulaşabildiği HTTPS paket adresi ve dosya özeti gerekir. [GitHub Releases erişim kuralları](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) Tahta çalıştıracağı paketin SHA-256 özetini doğrular. Güncellemenin tamamlanması için tahtanın hedef sürümle yeniden bağlanması gerekir. [Tahta güncelleme akışı](architecture.md#tahta-güncellemeleri)

## Zamanlanmış sağlık kontrolü

[Uyanık Tut iş akışı](../.github/workflows/keepalive.yml) altı saatte bir ve elle çalıştırıldığında depo değişkeni `API_URL` veya `api-url.txt` üzerinden `/v1/health/ready` isteği gönderir. MongoDB hazır değilse veya yanıt beklenen JSON alanlarını içermiyorsa iş başarısız olur. Bu kontrol GitHub çalıştırıcısının erişimini ölçer. Okul ağı erişimi için [tahtadaki kontrolleri](troubleshooting.md#önce-sunucu-adresini-ve-ağı-kontrol-edin) uygulayın.

## Tahta (Pardus, X11)

Pardus paketini `sudo apt install ./paket-adi.deb` ile kurun. Arka plan servisi `tahtakilit-daemon.service` üzerinden, ekran ise X11 masaüstü oturumu başladığında açılır. Ekran ve servis yerel `/run/tahtakilit/ui.sock` soketi üzerinden haberleşir.

Çalışma zamanı sunucu adresini değiştirmek için `/etc/tahtakilit/daemon.env` dosyasında `API_URL` değerini düzenleyip servisi yeniden başlatın. Ardından durumunu kontrol edin.

```bash
sudo systemctl restart tahtakilit-daemon.service
systemctl is-active tahtakilit-daemon.service
```

## Arıza teşhisi

Vercel hazır olma kontrolü, tahta bağlantı günlükleri, açma ve kilitleme onayı, USB ve paket güncellemeleri için belirtilere göre ilerleyin. [Arıza teşhisi rehberi](troubleshooting.md)
