# Kararlar

Mimari plana uygundur; aşağıdakiler plandan sapmalardır.

| Konu | Planda | Uygulanan | Neden |
|------|--------|-----------|-------|
| API dili | Hono + TypeScript | Düz JavaScript, Node `http`; Vercel için `apps/api/api/index.js` | Bağımlılık az, test kolay |
| Depo yöneticisi | pnpm | npm workspaces | Ortamda hazırdı |
| Veritabanı | MongoDB Atlas | MongoDB sürücüsü + bellek motoru (testler için) | Her iki motor aynı testlerden geçer; sahte Mongo (FerretDB) ile de denendi, gerçek `mongod` bu ortamda denenemedi |
| Parola | Argon2id | scrypt | Node yerleşik |
| Tahta ekranı | Tauri | Tauri 2; Linux'ta servisle soketten, Windows'ta gömülü servisle | Plan: root servis ile UI ayrı kullanıcı |
| Windows tahta | exe | Telefonla açma ve PowerShell/CIM üzerinden bağlı USB sürücüsü algılama; root ayrımı yok | Windows'ta Linux servis ayrımı ve aynı kiosk güvenlik modeli kurulamadı |
| Flash yazıcı | Tauri masaüstü | Node komut satırı | Aynı iş, daha az parça |
| Anahtar saklama | Keystore | Servis kimliği dosyada (0600, root) | Keystore entegrasyonu yapılmadı |
| Android imza anahtarı | – | `yayinla.bat` OpenSSL ile bir kez PKCS12 üretir; GitHub secrets + yerel yedek | Anahtar her derlemede değişirse telefonda güncelleme yapılamaz |
| Android sürüm kodu | – | Dakika cinsinden zaman damgası | Elle artırmaya gerek kalmaz, hiç azalmaz |
| Mobil arayüz | – | `shared/js/web-kit` ortak tasarım sistemi, çerçevesiz; iki uygulama aynı bileşenleri kullanır | Tutarlılık, az kod (`docs/ui.md`) |
| Eşleştirme QR | – | Kendi yazdığımız QR üretici (OpenCV ile doğrulandı) | Bağımlılık yok |

Şüphede **kilitli kal** ilkesi korunur: ağ yok, saat geriye alınmış, doğrulama hatası = kilitli.
| Mesai dışı yoklama 15 sn, hata geri çekilmesi en çok 10 sn | Mesai dışında açılış 1 dakikayı bulabiliyordu; kota ve hız dengesi için 15 sn |
| Komut önce uygulanır, olaylar sonra gönderilir; onay durumu hemen günceller | Kilit açma, olay yükleme ve onay turlarını beklemez |
| Kilit açma süresiz, okul saati 07:00-17:00 her gün sabit, ayar ve günlük ekranı yok | Öğretmen tek dokunuşla açar, kilitleyene veya 17:00 otomatik kilidine kadar açık kalır |
| Flash anahtarı belleğe değil öğretmene bağlı, seri numarası yok | Aynı klasör ve dosya olan her bellek tahtayı açar; iptal ve süre kontrolü sürer |
| Windows tahtada klavye engeli ve kayıt defteri kısıtları kaldırıldı; açılışta eski kısıtlar temizlenir | Görev yöneticisi, Win tuşu ve oturum seçenekleri serbest; yalnızca tam ekran pencere ve tek kopya kuralı kalır |
| Günün şifresi: 4 haneli, her gün değişir, tahtadaki kilit düğmesinden girilir; Linux kilit kısıtları (VT/Ctrl-Alt-Del/sysrq) kaldırıldı | Şifre sunucuda doğrulanır, 5 yanlışta 10 dk beklenir; kod okul sırrından türetilir, tahtada saklanmaz |
| Müdür uygulamasında kırmızı "Tahtadan kaldır": sabit 8 haneli şifre (profilde görünür) girilince tahtaya imzalı kaldır komutu gider, tahta onaylayıp kendini siler | Şifre okul sırrından türetilir, değiştirilemez; tahta çevrimdışıysa kaldırılamaz |
| Tahta kilit ekranında sol altta kırmızı kaldırma düğmesi: aynı 8 haneli şifre girilince tahta sunucudan imzalı komut alır ve kendini kaldırır | Şifre sunucuda doğrulanır; 4 hane günün şifresi, 8 hane kaldırma şifresi sayılır |
| Tüm uygulama simgeleri kullanıcının verdiği mavi kilit görseli | Müdür, öğretmen ve tahta uygulamalarının Android/Windows/Linux simgeleri ile giriş ekranı logosu aynı
