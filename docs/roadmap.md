# Yol haritası

## Doğrulananlar
- API ve arayüz mantığı, Rust ile Node arasında ortak protokol testleri
- Yönetici ve öğretmen arayüzü mobil boyutta (390x844, dokunmatik emülasyon) gerçek tarayıcıda uçtan uca denendi: giriş, açma/kilitleme (ara durumlar dahil), tahta ekleme/ad değiştirme/silme, öğretmen ve flash anahtar işlemleri, günlük süzme, ayar kaydetme, geri tuşuyla alt sayfa kapatma, boş durumlar
- Tahta motorunda gerçek Node API ile eşleşme, açma ve kilitleme, zamanlanmış kilit, USB anahtar doğrulama ve yeniden başlatma senaryoları
- Servis ↔ ekran soketi
- GitHub Actions üzerinde yönetici ve öğretmen APK derlemesi, Windows EXE ve Pardus DEB kurulumu, eşleşme, kilit açma ve yeniden kilitleme
- MongoDB ile API testleri ve bağlantı kesintisi sonrası toparlanma

## Henüz doğrulanmayanlar
- Gerçek Pardus tahtasında kiosk davranışı (klavye kısayolları, açılış süresi)
- Telefonda QR tarama eklentisi
- Android WebView'da geri tuşu, güvenli alan boşlukları, anahtar dosyasını indirme/paylaşma, titreşim
- Gerçek Vercel + Atlas gecikmesi (yerel ölçüm: açma yaklaşık 0,4 sn, kilitleme yaklaşık 0,8 sn)
- Windows'ta flash algılama kodu eklendi (PowerShell/CIM); gerçek USB bellekle fiziksel doğrulama

## Sıradaki
1. CI'dan çıkan APK'ları telefonda, .deb'i bir Pardus tahtada deneme
2. Pardus'ta klavye yakalama ve BIOS/GRUB sertleştirme (Faz 8)
3. Keystore ile anahtar saklama
4. Açma/kilitleme animasyonunu kısaltma, kullanıcı ve ayar için kısa süreli bellek önbelleği, Atlas'ı Vercel ile aynı bölgeye alma (hız)
