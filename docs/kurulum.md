# TahtaKilit Kurulum (Windows)

Kurulumun çoğu Vercel dağıtımını ve GitHub paketlerinin derlenmesini beklemekle geçer. Kurulum betiği sunucu adresini uygulamalara aktarır.

## 1. Bir kere yapılacaklar (hesaplar)

1. **Node.js**: https://nodejs.org adresinden Node.js 22 veya daha yeni bir sürüm kurun. Kurulumda hep İleri deyin.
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
2. İçindeki **`scripts\kur.bat`** dosyasına çift tıklayın.
3. Atlas adresini sorunca yapıştırıp Enter'a basın.
4. Tarayıcı açılırsa Vercel girişini onaylayın. Pencerede "Install Vercel Plugin?" diye sorarsa `n` yazıp Enter'a basın.
5. Sonra GitHub girişi açılır, onaylayın.
6. Bekleyin. Önce sunucu kurulur (2 dakika), sonra APK ve exe derlenir (15-30 dakika). Pencereyi kapatmayın.

Bitince **cikti** klasörü açılır:
- `tahta-kilit-teacher.apk`: öğretmen telefonlarına
- `tahta-kilit-admin.apk`: müdür telefonuna
- Tahta için bir `.exe` (Windows) ve bir `.deb` (Pardus)

Yönetici girişi: kullanıcı `mudur`, parola şu dosyadaki `adminPass` değeri: `C:\Users\KULLANICI_ADINIZ\.tahtakilit\kurulum.json`. Bu dosyayı kimseyle paylaşmayın.

## Telefon APK dosyalarını bilgisayarda derlemek
APK için Android SDK ve NDK gerekir; bu yüzden APK `scripts\yayinla.bat` ile GitHub üzerinde derlenir. Windows tahta exe dosyasını ise `scripts\derle.bat` ile kendi bilgisayarınızda derleyebilirsiniz (cikti-pc klasörü).

## 4. Telefona kurulum

APK dosyasını telefona gönderin (kablo, Drive veya e-posta). Açınca "bilinmeyen kaynaklara izin ver" çıkarsa izin verin. Uygulama açılınca sunucu adresi sormaz, doğrudan giriş ekranı gelir.

Yeni sürüm geldiğinde eski uygulamayı silmeyin; yeni APK'yı üzerine kurun. Giriş ve tercihler korunur.

### Android imza anahtarı (kaybetmeyin)

`scripts\yayinla.bat` (ve onu çağıran `scripts\kur.bat`, `scripts\guncelle.bat`) ilk çalışmada bir imza anahtarı üretir ve GitHub'a gizli olarak yükler. Yedeği şu klasöre konur:

`C:\Users\KULLANICI_ADINIZ\.tahtakilit\android`

Bu klasörü bir flash belleğe de kopyalayın ve kimseyle paylaşmayın. Kaybolursa telefonlardaki iki uygulamayı silip yeniden kurmanız gerekir. Anahtar üretilemezse pencere bir uyarı yazar; APK yine kurulur ama sonraki sürümü üzerine kurmak yerine silip yeniden kurmanız gerekir.

## Uygulamalar (kısaca)

**Yönetici uygulaması** (alt sekmeler):
- **Özet**: açık, kilitli ve çevrimdışı tahta sayıları (dokununca o tahtalar listelenir), şu an açık tahtalar ve "Tümünü kilitle", son hareketler.
- **Tahtalar**: her tahtayı açın veya kilitleyin, komutun onayını karttan takip edin. Üç nokta menüsünden adı değişir veya tahta silinir. "Tahta ekle" ile tahtadaki 6 haneli kodu girin (ya da QR kodu kameraya gösterin).
- **Öğretmen**: öğretmen ekleyin, parolasını sıfırlayın, devre dışı bırakın. "Flash anahtarlar" bölümünde belleğin seri numarasıyla anahtar verin veya iptal edin.
- **Günlük**: kim, ne zaman, hangi tahtayı açtı; süzün ve arayın.
- **Ayarlar**: okul saatleri ve günleri, otomatik kilit saati. Değişiklik yapınca altta "Kaydet" çıkar.

**Öğretmen uygulaması**: Tahtalar listelenir. **Aç** komutu açık duruma geçirir, **Kilitle** kapatır. Pencere durumu ve komut sonucu kartta izlenir. Okul için otomatik kilit saati ayarlandıysa tahta o saatte kilitlenir. Yıldızla sık kullanılan tahtalar başa alınır.

## 5. Tahtaya kurulum

- **Windows tahta**: exe dosyasını çalıştırıp kurun. Açılışta kendiliğinden başlar.
- **Pardus tahta**: `.deb` dosyasına çift tıklayın veya terminalde `sudo apt install ./dosya.deb` yazın, sonra tahtayı yeniden başlatın.

## Sorun olursa

- Pencerede kırmızı **HATA** yazarsa o satırları (parolalar hariç) bana gönderin.
- Kurulumu tekrar çalıştırmak güvenlidir; ayarlar `%USERPROFILE%\.tahtakilit\kurulum.json` dosyasında saklanır.

## Tahtanın açılışta kilitlenmesi

- **Pardus** Arka plan servisi systemd ile başlar. Tahta ekranı kullanıcı masaüstü oturumu açıldığında otomatik çalışır.
- **Windows** Tahta uygulaması bilgisayar başlangıcında çalışır. Arka plan servisi ve tahta ekranı aynı uygulamanın içindedir.
- Tahta yeniden başladığında kilitli açılır. Yönetici uygulamasında tahta kaydı silinirse cihaz sunucuyla yeniden bağlantı kurduğunda eşleşme ekranına döner.
- Bağlantı veya ekran davranışıyla ilgili sorunlarda [arıza teşhisi adımlarını](deployment.md#arıza-teşhisi) izleyin.

## Güncelleme (sonraki sürümler)

İlk kurulumdan sonra yeni zip geldiğinde kurulumu baştan yapmayın:
1. Yeni zip'i herhangi bir klasöre açın (eski klasörü silmenize gerek yok).
2. **`scripts\guncelle.bat`** dosyasına çift tıklayın.
3. Mevcut Vercel projeniz güncellenir, aynı GitHub deposuna yüklenir ve yeni APK/exe derlenip `cikti` klasörüne iner.

Atlas adresi, parolalar ve sunucu adresi korunur; tekrar sorulmaz. Bunun için ilk kurulumun (`scripts\kur.bat`) başarıyla bitmiş olması gerekir. Bilgiler `C:\Users\KULLANICI_ADINIZ\.tahtakilit` klasöründe saklanır.
