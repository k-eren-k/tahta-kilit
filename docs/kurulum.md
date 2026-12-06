# Windows üzerinden TahtaKilit kurulumu

Kurulumu Windows olan bir bilgisayardan başlatabilirsiniz. Aynı sunucuya bağlı yönetici ve öğretmen APK’ları ile Windows ve Pardus tahta paketleri GitHub derlemesinden indirilir.

## 1. Hesapları ve veritabanını hazırlayın

1. [Node.js](https://nodejs.org/) 22 veya daha yeni bir sürüm ve [Git for Windows](https://git-scm.com/install/windows) kurun. GitHub, Vercel ve MongoDB Atlas hesaplarınızın hazır olduğundan emin olun.
2. Atlas’ta bir küme ve uygulama için veritabanı kullanıcısı oluşturun. **Connect → Drivers** bölümünden bağlantı dizesini alın. Paroladaki özel karakterleri bağlantı dizesi için URL kodlayın.
3. Atlas ağ erişiminde kurulum bilgisayarınızın ve Vercel dağıtımının veritabanına erişebildiğini kontrol edin. [Dağıtım ve ağ ayarları](deployment.md#sunucu-vercel--mongodb-atlas)

## 2. Kurulum betiğini çalıştırın

1. Proje ZIP dosyasını bir klasöre çıkarın ve `scripts\kur.bat` dosyasını açın.
2. Atlas bağlantı dizesi sorulduğunda yapıştırın. Tarayıcı açıldığında Vercel ve ardından GitHub girişini onaylayın.
3. Sunucunun hazır olduğu doğrulandıktan sonra `yayinla.bat` kaynakları GitHub’daki `main` dalına gönderir ve derlemeyi bekler. İlk çalıştırmada GitHub CLI kurulursa yeni bir komut penceresinde `scripts\yayinla.bat` ile devam edin. Betik tamamlandığında paketleri proje içindeki `cikti` klasörünün ilgili Actions çıktı alt klasörlerinde arayın.

| Dosya | Nereye kurulur? |
| --- | --- |
| `tahta-kilit-admin.apk` | Yönetici Android telefonu |
| `tahta-kilit-teacher.apk` | Öğretmen Android telefonları |
| Windows `.exe` | Windows tahta |
| Pardus `.deb` | X11 masaüstü kullanan Pardus tahta |

İlk yönetici hesabı `mudur` kullanıcısıdır. Kurulumun ürettiği parola `%USERPROFILE%\.tahtakilit\kurulum.json` dosyasının `adminPass` alanında bulunur. Bu dosyada veritabanı bağlantı dizesi ve sunucu anahtarları da yer alır. Dosyayı kurulum sorumlusu dışındaki kişilerle paylaşmayın. Daha sonra parola değiştirmek için yönetici panelindeki profil menüsünü kullanın.

## 3. Telefon uygulamalarını kurun

APK dosyalarını yetkili kullanıcıların telefonlarına iletin. Android izin isterse kurumunuzun kurulum politikasını izleyin. Sunucu adresi pakete gömülmüşse giriş ekranı açılır. Adres ayarı görünürse kurulumun doğruladığı HTTPS sunucu adresini girin. Tarayıcıdan giriş için aynı sunucuda `/idare/` ve `/ogretmen/` yolları kullanılabilir.

Yeni APK’nın mevcut kurulumla aynı paket kimliğini ve imzayı taşıdığını, yeni dağıtımın sürüm kodunun arttığını kontrol edin. Yerel kurulumun Android imza yedeği `%USERPROFILE%\.tahtakilit\android` dizininde tutulur. Bu dizini yetkili, korumalı bir yedekte saklayın. [İmza ve APK derleme ayrıntıları](build.md#android-imzası)

## 4. Tahta paketini kurun ve eşleştirin

- **Windows** EXE kurucusunu çalıştırın. Tahta ekranı ve arka plan bağlantısı aynı uygulamada çalışır. Kurucu uygulamayı hemen açar ve sonraki Windows kullanıcı oturumlarında başlaması için kayıt oluşturur.
- **Pardus** Uygun DEB dosyasının olduğu dizinde `sudo apt install ./paket-adi.deb` çalıştırın. Servis sistemle, ekran X11 masaüstü oturumuyla başlar. [Pardus servis ayarları](deployment.md#tahta-pardus-x11)

Tahta ekranındaki eşleşme kodunu yönetici panelinde **Tahtalar → Tahta ekle** bölümüne girin. Telefon kamerasıyla QR okutma seçeneğini de kullanabilirsiniz. Bir sınıf adı verin. Tahta listede göründükten sonra açma ve kilitleme komutlarının sonucunu panelde ve ekranda kontrol edin.

Tahta yeniden başlatıldığında kilitli açılır. Yönetici panelinde **Tahtalar** sekmesinden yapılan kayıt silme, cihaz bu durumu sunucudan öğrendiğinde eşleşme ekranına dönmesini sağlar. **Uygulamayı tahtadan kaldır** ise yetkili bir kaldırma komutu gönderir ve yönetici profilindeki kaldırma koduyla onay ister.

## 5. İlk çalışmayı doğrulayın

1. Yönetici panelinde **Özet** bölümünü açın. Tahtanın çevrimiçi göründüğünü ve **Bağlantı ve sürüm teşhisi** bölümünde beklenen sürümü raporladığını kontrol edin.
2. **Öğretmenler** bölümünden bir öğretmen hesabı hazırlayın. Öğretmen uygulamasından giriş yapıp eşleşen tahtayı açın. Ardından kilitleyin.
3. Gerekiyorsa günlük şifre ve USB anahtarını, sonra tahta yeniden başlatma davranışını deneyin. [Saha kontrol listesi](roadmap.md#sahada-doğrulanacaklar)

## Sonraki sürüme geçiş

Yeni kaynak ZIP’ini çıkarıp `scripts\guncelle.bat` çalıştırın. Betik ilk kurulumda kaydedilen sunucu bağlantısını kullanır, aynı Vercel projesini günceller ve yeni Actions paketlerini indirir. Sunucu hazır olma kontrolünü yaptıktan sonra önce bir telefon ve bir tahtada yeni paketi doğrulayın. [GitHub Release ve tahta güncellemesi](deployment.md#github-release)

Yerelde yalnız Windows EXE üretmek için `scripts\derle.bat` çalıştırılabilir. Dosya `cikti-pc` klasörüne kopyalanır. [Yerel derleme](build.md#yerel-derleme)

## Sorun olursa

Betik hatasında hangi adımın durduğunu, HTTP durumunu ve varsa istek kimliğini not edin. Tahta açılıyor ama bağlanmıyorsa aynı tahtada API adresini ve hazır olma yanıtını kontrol edin. [Arıza teşhisi](troubleshooting.md)
