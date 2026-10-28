# TahtaKilit Kurulum (Windows)

Toplam süre: yaklaşık 45 dakika. Çoğu bekleme. Hiçbir yere sunucu adresi yazmayacaksınız; adres uygulamaların içine otomatik gömülür.

## 1. Bir kere yapılacaklar (hesaplar)

1. **Node.js**: https://nodejs.org adresinden LTS sürümünü kurun. Kurulumda hep İleri deyin.
2. **GitHub hesabı**: https://github.com adresinden ücretsiz hesap açın.
3. **Vercel hesabı**: https://vercel.com adresinde "Continue with GitHub" ile girin.
4. **MongoDB Atlas hesabı**: https://www.mongodb.com/cloud/atlas adresinden ücretsiz hesap açın.

## 2. Veritabanı (Atlas)

1. Ücretsiz (M0) bir cluster oluşturun.
2. Sol menü **Database Access**: kullanıcı ekleyin. Parolayı **sadece harf ve rakamdan** seçin (örnek: Okul2026Kilit). Parolayı bir yere not edin.
3. Sol menü **Network Access**: Add IP Address, **Allow access from anywhere** (0.0.0.0/0).
4. **Connect > Drivers**: adresi kopyalayın. `<db_password>` yazan yere kendi parolanızı yazın. Şuna benzer olmalı:
   `mongodb+srv://kullanici:Parola123@cluster0.abcde.mongodb.net/`

## 3. Kurulumu çalıştırın

1. Zip dosyasını masaüstüne **Tümünü ayıkla** ile açın.
2. İçindeki **kur.bat** dosyasına çift tıklayın.
3. Atlas adresini sorunca yapıştırıp Enter'a basın.
4. Tarayıcı açılırsa Vercel girişini onaylayın. Pencerede "Install Vercel Plugin?" diye sorarsa `n` yazıp Enter'a basın.
5. Sonra GitHub girişi açılır, onaylayın.
6. Bekleyin. Önce sunucu kurulur (2 dakika), sonra APK ve exe derlenir (15-30 dakika). Pencereyi kapatmayın.

Bitince **cikti** klasörü açılır:
- `tahta-kilit-teacher.apk`: öğretmen telefonlarına
- `tahta-kilit-admin.apk`: müdür telefonuna
- Tahta için bir `.exe` (Windows) ve bir `.deb` (Pardus)

Yönetici girişi: kullanıcı `mudur`, parola `.kurulum.json` dosyasındaki `adminPass`. Bu dosyayı kimseyle paylaşmayın.

## Telefon APK dosyalarını bilgisayarda derlemek
APK için Android SDK ve NDK gerekir; bu yüzden APK `yayinla.bat` ile GitHub üzerinde derlenir. Windows tahta exe dosyasını ise `derle.bat` ile kendi bilgisayarınızda derleyebilirsiniz (cikti-pc klasörü).

## 4. Telefona kurulum

APK dosyasını telefona gönderin (kablo, Drive veya e-posta). Açınca "bilinmeyen kaynaklara izin ver" çıkarsa izin verin. Uygulama açılınca sunucu adresi sormaz, doğrudan giriş ekranı gelir.

## 5. Tahtaya kurulum

- **Windows tahta**: exe dosyasını çalıştırıp kurun. Açılışta kendiliğinden başlar.
- **Pardus tahta**: `.deb` dosyasına çift tıklayın veya terminalde `sudo apt install ./dosya.deb` yazın, sonra tahtayı yeniden başlatın.

## Sorun olursa

- Pencerede kırmızı **HATA** yazarsa o satırları (parolalar hariç) bana gönderin.
- Kurulumu tekrar çalıştırmak güvenlidir; ayarlar `.kurulum.json` içinde saklanır, tekrar sorulmaz.
