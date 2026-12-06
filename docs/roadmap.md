# Yol haritası ve saha doğrulaması

Otomatik kapsam, [test rehberinde](testing.md) ayrıntılıdır. CI’da API ve MongoDB, Rust protokolü, tarayıcı akışları ve kurulan Windows/Pardus paketleri için kontroller bulunur. Aşağıdaki adımlar gerçek telefon, tahta ve okul ağı gerektirir.

## Sahada doğrulanacaklar

| Öncelik | Deneme | Tamamlanma ölçütü |
| --- | --- | --- |
| 1 | Okul ağında ilk bağlantı | Aynı tahtadan hazır olma yanıtı alınır. Cihaz eşleşir, panelde çevrimiçi görünür ve sürümünü raporlar. Sorun olduğunda hata türü ve varsa istek kimliği ilgili günlükte görülebilir. |
| 1 | Öğretmen hesabıyla açma ve kilitleme | Paneldeki bekleyen işlem cihaz onayıyla sonuçlanır. Tahta ekranında beklenen görünüm uygulanır. |
| 1 | Tahtayı yeniden başlatma | Windows uygulaması veya Pardus servis ve X11 ekranı açılır. Tahta kilitli görünür. Varsa servis ve pencere hataları kendi günlüğünde bulunabilir. |
| 1 | Fiziksel USB anahtarı | İzin ve yazma işlemleri doğrulanır. Geçerli anahtar cihazı açar. Geçerlilik süresi dolmuş, değiştirilmiş veya iptal bilgisi tahtaya ulaşmış anahtar reddedilir. |
| 2 | Gerçek Android telefon | QR izni ve eşleşme, USB yazma, paylaşım, geri tuşu ve alt güvenli alan kontrol edilir. Aynı imza ve daha yüksek sürüm koduna sahip APK önceki kurulumun üzerine yüklenir. |
| 2 | Bağlantı kesintisi ve toparlanma | Tahta durumunu korur. Bağlantı döndüğünde çevrimdışı olaylar gönderilir ve sonraki komut onaylanır. |
| 2 | Tahta paket güncellemesi | Windows ve Pardus’ta paket seçimi, indirme, doğrulama ve kurulum sonucu izlenir. Yeni sürüm panelde görünür. |
| 3 | Üretim gecikmesini ölçme | Vercel ve Atlas ile API yanıtı, komutun sunulması ve pencere onayı ayrı ayrı ölçülür. Ölçüm kullanılan paket, ağ ve komut kimliğiyle paylaşılır. |

## Bir sonraki değişikliği seçme

Önce bağlantı, eşleşme, yeniden başlama veya durum tutarlılığını bozan bulguları ele alın. Her saha bulgusuna cihaz ve API sürümü, ağ, tekrar adımları ve beklenen sonuç ekleyin. Ölçüm sonucuna göre performans veya arayüz işi açın. Otomatik olarak tekrar edilebilen bir bulgu için ilgili test katmanını [test rehberinden](testing.md) seçin.

Pardus’ta tam ekran davranışı, klavye kısayolları ve masaüstü oturumu gerçek X11 tahtada ayrıca denenir. Cihaza özel işletim sistemi ve açılış ayarları kurumun cihaz yönetimiyle planlanır.
