# Arıza teşhisi

Teşhise sorunun yaşandığı cihazdan ve ağdan başlayın. Tahtanın açılması, API’ye ulaşması ve bir komutu ekranda uygulaması ayrı ayrı kontrol edilebilir.

## Önce sunucu adresini ve ağı kontrol edin

Tahta günlüğündeki `startup` kaydından API kökenini (`fields.apiOrigin`), sürümü ve işletim sistemini alın. Adresi [yapılandırmayla](deployment.md#sunucu-adresi) karşılaştırın. Aşağıdaki istekte örnek adresi kendi sunucunuzla değiştirin. Windows PowerShell’de `curl` yerine `curl.exe` kullanın.

```bash
curl -i --max-time 10 https://okul.example/v1/health/live
curl -i --max-time 10 https://okul.example/v1/health/ready
```

| Gözlem | Bir sonraki kontrol |
| --- | --- |
| `/live` 200, `/ready` 200 ve `storage: "mongodb"` | API ve veritabanı bu ağdan erişilebilir. Tahta günlüğündeki gerçek uç noktasına, eşleşmeye veya komut onayına bakın. |
| `/live` 200, `/ready` 503 | Vercel işlev kayıtlarını, Atlas ağ erişimini ve veritabanı bağlantı dizesini kontrol edin. |
| `startup_failed` kodlu 503 | İstek kimliğiyle Vercel kaydını bulun. Üretim ortamı değişkenlerini ve MongoDB bağlantısını kontrol edin. |
| HTTP 200 ve HTML | Temel adresi ve API yolunu kontrol edin. Yanıt bir site sayfası, giriş sayfası veya ağ aracısının iletisi olabilir. Tahta geçerli JSON alamadığında `invalid_response` kaydeder. |
| HTTP 403 | Yanıtın beklenen API hata biçiminde ve istek kimliğiyle gelip gelmediğine bakın. Ağ aracısının HTML yanıtında ağ yöneticisiyle, API’nin JSON yanıtında yetkilendirme ve uç nokta kurallarıyla ilerleyin. |
| `timeout`, `dns`, `tls`, `connection` veya `proxy` | Hata türüne göre ad çözümlemesini, sistem saatini ve sertifika zincirini, bağlantı yolunu veya ağın vekil ayarlarını kontrol edin. |

Sorun yalnız okul ağındaysa aynı cihaz ve adres için çalıştığı bilinen başka bir yetkili ağdaki sonucu da kaydedin. Alan adı, uç nokta, saat ve hata sınıfını okul ağ yöneticisiyle paylaşın. Genel Vercel sitesinin açılması okulun API adresine erişildiğini göstermez.

## Tahta ve sunucu günlükleri

Pardus’ta servis ve masaüstü ekranının günlüklerini ayrı alın.

```bash
systemctl status tahtakilit-daemon.service
journalctl -u tahtakilit-daemon.service -n 100 --no-pager
journalctl -t tahtakilit-ui -n 100 --no-pager
```

Windows’ta varsayılan dosya `%ProgramData%\TahtaKilit\connection.log` konumundadır. `DATA_DIR` tanımlıysa günlüğü o dizinde arayın. Bir önceki günlük `connection.log.1` dosyasında bulunabilir.

```powershell
Get-Content "$env:ProgramData\TahtaKilit\connection.log" -Tail 50
```

- `startup` satırından API adresini, paket sürümünü ve varsa derleme kimliğini alın. `network_failure` kaydının `fields.context` alanındaki uç nokta, durum, hata nedeni ve istek kimliğini not edin. Tekrarlanan aynı hatalar bir süre özetlenir. İlk başarılı bağlantı ardından `network_recovered` görülebilir.
- API’nin `x-request-id` başlığını veya JSON içindeki `error.requestId` değerini Vercel kayıtlarında arayın. Aynı işlemde farklı HTTP istekleri farklı istek kimlikleri alabilir. Açma ve kilitleme zincirini izlemek için komut kimliğini kullanın.
- Yönetici panelinde **Özet → Bağlantı ve sürüm teşhisi** bölümünden API sürümünü, depolama durumunu, veritabanı gecikmesini ve tahtaların raporladığı bilgileri kontrol edin.

## Eşleşme, kilit ve ekran

| Belirti | Kontrol |
| --- | --- |
| Eşleşme kodu çıkmıyor | Tahta servisinin çalıştığını doğrulayın. `/v1/pairing/start` için günlükteki HTTP durumu ve hata nedenini kontrol edin. |
| Yönetici kodu giriyor ama eşleşme tamamlanmıyor | Telefon ve tahtanın aynı okul API’sini kullandığını, kodun güncel olduğunu ve tahta sorgularının sürdüğünü kontrol edin. |
| Aç veya Kilitle komutu bekliyor | Tahtanın son görülme zamanına ve komut kimliğine bakın. API çevrimdışı tahtaya yeni açma veya kilitleme isteğinde `409 board_offline` döndürebilir. Daha önce kabul edilmiş komut bağlantı kesildiyse bekleyebilir. Okul saatleri dışında kilitli tahtanın sorgu aralığı uzar. |
| Komut onaylı görünüyor ama pencere değişmiyor | Tahta kartındaki kilit durumunu teşhis ekranındaki pencere onayıyla karşılaştırın. Pardus’ta oturumu, ekran günlüğünü ve servis bağlantısını kontrol edin. Windows’ta uygulamanın oturumda çalıştığını doğrulayın. |
| `clock_skew` veya saat uyarısı | Tahtanın sistem saatini ve zaman eşitlemesini kontrol edin. Günlük şifre, imzalı istekler ve USB geçerliliği için saat önemlidir. |

[Komut durumlarının anlamı](api.md#komut-sonucunu-okuma) · [Kilit mimarisi](architecture.md#kilit-açma-ve-kapatma)

## Günlük şifre ve USB

Günlük şifre tahtadan sunucuya doğrulama gerektirir. Şifre reddediliyorsa öğretmen panelindeki güncel şifreyi, tahta saatini ve API bağlantısını kontrol edin. `403 code_wrong` şifrenin reddedildiğini, `429 code_blocked` geçici deneme engelini gösterir.

USB’de önce telefonun veya bilgisayarın belleği gördüğünü doğrulayın. Android USB izni, dosyanın belleğe yazılması ve sunucuda anahtarın etkinleşmesi ayrı adımlardır. Yazma başarısızsa eski anahtar durumunu panelden kontrol edin. Tahta anahtarı okumuyorsa bellekteki dosyayı, anahtarın geçerlilik süresini, iptal durumunu ve cihaz saatini inceleyin. İptal bilgisinin tahtaya ulaşması için bağlantı gereklidir.

## Tahta ve Android güncellemeleri

- Tahta için çalışan sürüm, hedef sürüm, komut kimliği ve son güncelleme aşamasını karşılaştırın. İndirme hatasında paket adresini ve erişimi, doğrulama hatasında yayın dosyasının özetini, kurulum hatasında cihaz kayıtlarını inceleyin. `restarted` aşamasından sonra sunucunun tamamlandı demesi için cihazın hedef sürümü bildirmesi gerekir. [Paketler ve yayın](deployment.md#github-release)
- Android mevcut uygulamanın üstüne kurulamıyorsa eski ve yeni APK imzalarını, paket kimliğini ve `versionCode` değerini kontrol edin. Actions işinde geçici imza uyarısını arayın. [Android imzası](build.md#android-imzası)

## Hata bildirimi için gerekli bilgiler

- Tarih, saat ve saat dilimi, cihaz işletim sistemi, tahta ve API sürümü
- Sorunu tekrar oluşturan kısa adımlar ve hangi ağda görüldüğü
- HTTP durum kodu, hata türü, varsa istek veya komut kimliği
- Sorun sırasında alınan ilgili günlük satırları ve panelde görülen son durum

Parolaları, Atlas bağlantı dizesini, oturum belirteçlerini, eşleşme kodlarını, kaldırma kodunu ve imza anahtarlarını çıkardıktan sonra kayıtları paylaşın.
