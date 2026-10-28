# Kurulum

## Otomatik kurulum
`kur.bat` bu belgedeki sunucu adımlarını (Vercel proje oluşturma, ortam değişkenleri, yükleme, adresin `api-url.txt`'e yazılması) kendisi yapar. Aşağıdakiler elle yapmak isterseniz içindir.

## Sunucu adresi tek yerde: `api-url.txt`
Proje kökündeki `api-url.txt` dosyasının ilk satırına API adresinizi yazın (örn. `https://tahta-kilit-api.vercel.app`). Yönetici ve öğretmen APK'ları, Windows ekranı ve Pardus servisi bu adresi derlenirken içine gömer; kimse adres girmez. Dosya boşsa uygulamalar ilk açılışta adres sorar. GitHub'da `API_URL` değişkeni verilirse dosyaya göre önceliklidir.

## Sunucu (Vercel + MongoDB Atlas)
1. Atlas'ta ücretsiz küme açın; Database Access'ten kullanıcı (yalnız harf ve rakamdan oluşan parola), Network Access'ten `0.0.0.0/0` ekleyin; Connect > Drivers adresini alın.
2. `npm install` ve `npm run secrets -w @tahta/api`: iki gizli anahtar üretir. Bunları yalnız Vercel'e girin, kimseyle paylaşmayın.
3. Bir kez: `MONGODB_URI=... npm run indexes -w @tahta/api`
4. Vercel'de projeyi ekleyin, **Root Directory: `apps/api`**. Ortam değişkenleri: `MONGODB_URI`, `MONGODB_DB=tahtakilit`, `ADMIN_USER=mudur`, `ADMIN_PASS`, `SCHOOL_PRIVATE_KEY`, `ACCESS_TOKEN_SECRET`, `NODE_ENV=production`.
5. `https://ADRES/v1/health` açılıp `"storage":"mongodb"` yazmalı. Hata varsa yanıttaki `detail` alanı nedeni söyler (ör. eksik değişken, hatalı Atlas parolası).

Sunucu kodunu değiştirirseniz `npm run bundle -w @tahta/api` ile `apps/api/api/index.js` yeniden üretilmelidir. Vercel bu dosyayı olduğu gibi çalıştırır, kurulum yapmaz; testlerden biri dosyanın güncel olup olmadığını denetler.

## Tahta (Pardus, X11)
`sudo apt install ./tahta-kilit_0.2.0_amd64.deb`. Paket kullanıcıyı, servisi ve ekranı kurar ve etkinleştirir. Adres pakete gömülüdür; değiştirmek için `/etc/tahtakilit/daemon.env` içindeki `API_URL=` satırına yazıp `sudo systemctl restart tahtakilit-daemon tahtakilit-ui` çalıştırın.
Ekran, servisle `/run/tahtakilit/ui.sock` üzerinden konuşur; bu kanalda yalnızca durum okunur, komut kabul edilmez.
