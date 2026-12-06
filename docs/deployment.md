# Kurulum

## Otomatik kurulum
`kur.bat` bu belgedeki sunucu adımlarını (Vercel proje oluşturma, ortam değişkenleri, yükleme, adresin `api-url.txt`'e yazılması) kendisi yapar. Aşağıdakiler elle yapmak isterseniz içindir.

## Sunucu adresi tek yerde: `api-url.txt`
Proje kökündeki `api-url.txt` dosyasının ilk satırı derleme için varsayılan API adresidir. GitHub Actions, depo değişkeni `API_URL` değerini derlemeye `TAHTA_API_URL` olarak aktarır. Web arayüzü aynı sunucunun API’sini kullanır. APK veya tahta paketi kendi derleme adresini kullanır. Pardus ve Windows tahta uygulamasında çalışma zamanı `API_URL` ayarı derleme adresine göre önceliklidir.

## Sunucu (Vercel + MongoDB Atlas)
1. Atlas'ta ücretsiz küme açın; Database Access'ten kullanıcı (yalnız harf ve rakamdan oluşan parola), Network Access'ten `0.0.0.0/0` ekleyin; Connect > Drivers adresini alın.
2. `npm install` ve `npm run secrets -w @tahta/api`: iki gizli anahtar üretir. Bunları yalnız Vercel'e girin, kimseyle paylaşmayın.
3. Bir kez: `MONGODB_URI=... npm run indexes -w @tahta/api`
4. Vercel'de projeyi ekleyin, **Root Directory: `apps/api`**. Ortam değişkenleri: `MONGODB_URI`, `MONGODB_DB=tahtakilit`, `ADMIN_USER=mudur`, `ADMIN_PASS`, `SCHOOL_PRIVATE_KEY`, `ACCESS_TOKEN_SECRET`, `NODE_ENV=production`.
5. `https://ADRES/v1/health/ready` isteğinin HTTP 200, `ok: true`, `storage: "mongodb"` ve sayısal `dbLatencyMs` döndürdüğünü kontrol edin. HTTP 503 durumunda `error.requestId` değerini sunucu kayıtlarında arayın. `/v1/health/live` yalnızca API işlemini kontrol eder.

Sunucu kodunu değiştirirseniz `npm run bundle -w @tahta/api` ile `apps/api/api/index.js` yeniden üretilmelidir. Vercel bu dosyayı olduğu gibi çalıştırır, kurulum yapmaz; testlerden biri dosyanın güncel olup olmadığını denetler.

## Tahta (Pardus, X11)
`sudo apt install ./tahta-kilit_0.3.0_amd64.deb`. Tahta servisi systemd ile, ekran masaüstü oturumunun otomatik başlatmasıyla açılır. Adresi değiştirmek için `/etc/tahtakilit/daemon.env` dosyasındaki `API_URL=` satırını güncelleyin ve `sudo systemctl restart tahtakilit-daemon.service` çalıştırın.
Ekran, servisle `/run/tahtakilit/ui.sock` üzerinden durum ve ekran onayı paylaşır. Bu kanal aynı zamanda yerel kilitleme ve tuş takımı işlemlerini taşır.

## Arıza teşhisi

1. Bunun hangi paket olduğunu ve hangi API adresine bağlandığını tahtanın `startup` kaydından alın. Pardus için `journalctl -u tahtakilit-daemon.service -n 100` ve `journalctl -t tahtakilit-ui -n 100` kullanılabilir. Windows bağlantı ve işlem günlüğü varsayılan olarak `%ProgramData%\TahtaKilit\connection.log` dosyasındadır.
2. Aynı tahtada, sorunlu ağda `/v1/health/ready` yanıtını kontrol edin. HTTP durumunu, `x-request-id` başlığını ve tahta günlüğündeki `network_failure` alanlarını karşılaştırın. DNS, TLS, HTTP ve geçersiz yanıt hatalarının farklı nedenleri vardır.
3. Komut kabul edildiyse yönetici panelinde komut kimliğini ve sonucunu kontrol edin. Sunucuda komutun kuyruğa alınması, sunulması ve onayı aynı kimlikle kayıtlıdır. Tahtanın bildirdiği ekran durumu ve derleme sürümü **Bağlantı ve sürüm teşhisi** bölümündedir.
4. USB yazımında cihaz izin hatası ve dosya doğrulama hatasını ayırın. Yeni anahtar dosyasının yazımı tamamlandığında etkinleştirin. İnceleme için günlükteki işlem kimliklerini ve hata kodlarını kullanın.

Güncelleme paketleri HTTPS üzerinden indirilir ve imzalı komuttaki SHA-256 özetiyle doğrulanır. Paket çalıştırıldıktan sonra güncelleme, cihaz yeni sürümü bildirince tamamlanmış sayılır. Yönetici son aşamayı ve cihazın çalışan sürümünü panelden kontrol edebilir.
