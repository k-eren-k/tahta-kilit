# Sistem mimarisi

TahtaKilit üç kullanıcı akışını bir araya getirir. Öğretmen ve yönetici uygulamaları sunucuya istek gönderir. Tahta istemcisi komutları sunucudan alır, yerel kilit durumunu uygular ve sonucu bildirir. API eşleşmeleri, komutları, ayarları ve işlem kayıtlarını saklar.

```mermaid
flowchart LR
    Teacher["Öğretmen paneli"] --> API["TahtaKilit API"]
    Admin["Yönetici paneli"] --> API
    Writer["USB anahtar yazıcısı"] --> API
    API <--> Storage["MongoDB veya yerel geliştirme deposu"]
    Board["Tahta çekirdeği"] <-->|"İmzalı istek, komut ve onay"| API
    Board <--> Window["Tahta ekranı"]
    USB["USB anahtarı"] --> Board
```

## Bileşenlerin sorumlulukları

| Bileşen | Sorumluluk |
| --- | --- |
| [API](../apps/api/README.md) | Kullanıcı ve cihaz erişimi, eşleşme, komut kuyruğu, anahtarlar ve kayıtlar |
| [Yönetici paneli](../apps/admin-panel/README.md) | Tahta ve öğretmen yönetimi, okul ayarları, komut takibi ve teşhis |
| [Öğretmen paneli](../apps/teacher-panel/README.md) | Sınıf tahtalarını açma ve kilitleme, günlük şifre ve USB anahtarı |
| [Tahta](../apps/board/README.md) | Yerel kilit durumu, komut doğrulama, USB, ekran ve güncelleme |
| [USB anahtar yazıcısı](../apps/usb-writer/README.md) | Yönetici hesabıyla komut satırından anahtar kaydetme ve doğrulama |
| [JavaScript protokolü](../shared/js/protocol/README.md) ve [Rust protokolü](../shared/rust/common/README.md) | Tahta isteği ve imzalı komutların ortak biçimi ile doğrulama kuralları |

Web panelleri siteyle aynı kökenden API’ye bağlanır. Android uygulamaları derleme sırasında verilen sunucu adresini kullanır. Pardus’ta tahta servisi ve ekran ayrı süreçlerdir ve yerel Unix soketi üzerinden görüşür. Windows’ta servis ekran uygulamasının içinde çalışır. Adres seçim sırası [dağıtım belgesinde](deployment.md#sunucu-adresi) ayrıntılandırılır.

## İlk eşleşme ve yeniden bağlanma

1. Tahta bir eşleşme oturumu başlatır ve ekranda altı haneli kod veya QR gösterir.
2. Yönetici kodu girip sınıf adını seçer. Sunucu cihazı kaydeder ve tahtanın sorgusuna onay ile ayarları döndürür.
3. Tahta kimliğini diske kaydeder ve sonraki isteklerini cihaz anahtarıyla imzalar.
4. Eşleşme oturumu kaybolmuş ancak cihaz sunucuda kayıtlıysa tahta kayıtlı anahtarıyla eşleşmeyi geri alabilir. Silinmiş bir cihaz kaydı sunucudan doğrulandığında tahta tekrar eşleşme ekranına döner.

## Kilit açma ve kapatma

1. Panelden gelen yetkili istek için sunucu bir komut kimliği oluşturur. Komut sırada bekler.
2. Tahta sorgu yaptığında sunucu geçerli komutu sunar. Aynı tahta için daha yeni bir açma veya kilitleme isteği eski kontrol komutunun yerini alabilir. Güncelleme ve kaldırma komutları ayrı izlenir.
3. Tahta imzayı doğrular, komutu uygular ve sonucu saklar. Onay bağlantıda kaybolursa aynı komut tekrar sunulabilir. Tahta saklanan sonucu yeniden bildirir.
4. Panel komut kimliğinden sonucu sorgular. Cihazın kilit durumu ve pencerenin bunu uyguladığına dair bildirim ayrı bilgilerdir. Yönetici **Bağlantı ve sürüm teşhisi** bölümünde ikisini karşılaştırabilir.

Tahta yeniden başladığında kilitli açılır. Yapılandırılan otomatik kilit saati cihazın yerel saatine göre değerlendirilir. Kilit saati geçtikten sonra açılan tahta bir sonraki günün kilit saatini kullanır. Günlük şifrenin doğrulanması sunucu bağlantısı ister. USB anahtarı ise gerekli ayarlar, güvenilir saat ve kullanılabilir iptal bilgisi cihazda varsa çevrimdışı doğrulanabilir. Çevrimdışı olaylar yerel kuyrukta tutulur ve bağlantı döndüğünde gönderilir.

## USB anahtarı değişimi

Öğretmen uygulaması yeni anahtarı önce hazırlar. Dosya başarıyla kaydedildiğinde uygulama anahtarı etkinleştirir. Android köprüsü dosyanın gerçekten yazıldığını doğrulayabilir. Tarayıcı veya paylaşım akışında kullanıcı dosyayı kaydettiğini onaylar. Etkinleştirme adımı, öğretmenin önceki anahtarlarını sunucuda iptal eder. Dosya yazımı başarısız olduğunda bu adım atlandığı için eski anahtar iptal edilmez. Tahtalar iptal bilgilerini sunucu sorgularıyla günceller.

## Tahta güncellemeleri

Yönetici güncellemeyi bir tahtaya veya okul genelinde gönderebilir. Sunucu hedef sürüm, HTTPS paket adresi ve SHA-256 özeti içeren bilgiyi imzalı komuta bağlar. Tahta işletim sistemine uygun paketi seçer, özeti doğrular ve kurulum aşamasını bildirir. Okul geneline gönderilen güncelleme hedefi ayarlarda saklanır. Daha eski sürüm bildiren cihaz ilerleyen sorgularda hedef için komut alabilir. Sunucu, cihaz hedef sürümü raporladığında komutu `installed` olarak işaretler. İndirme, engelleme ve kurulum sorunları teşhis ekranında izlenebilir.

## Veriler ve dağıtım çıktıları

| Konum | Ne saklanır? |
| --- | --- |
| MongoDB | Kullanıcılar, tahtalar, komutlar, okul ayarları ve olay kayıtları |
| Yerel API geliştirme deposu | Bellekte test ve demo verileri. `DATA_FILE` verilirse geliştirme verileri dosyada saklanabilir. |
| Tahtanın veri dizini | Cihaz kimliği, saat bilgisi, USB iptalleri, komut sonuçları, olay kuyruğu ve güncelleme durumu |
| `apps/api/api/index.js` | Kaynak API’den üretilen Vercel sunucu paketi |
| `apps/api/public/idare/` ve `apps/api/public/ogretmen/` | Yönetici ve öğretmen web derlemeleri |

Dağıtım dosyalarının hangi komutlarla üretildiği [geliştirme rehberinde](development.md#üretilen-dosyalar) yer alır.
