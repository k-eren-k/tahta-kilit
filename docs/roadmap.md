# Yol haritası

## Doğrulananlar
- API ve arayüz mantığı (157 test), ortak kripto: Rust ↔ Node birebir uyumlu (test vektörleri)
- Yönetici ve öğretmen arayüzü mobil boyutta (390x844, dokunmatik emülasyon) gerçek tarayıcıda uçtan uca denendi: giriş, açma/kilitleme (ara durumlar dahil), tahta ekleme/ad değiştirme/silme, öğretmen ve flash anahtar işlemleri, günlük süzme, ayar kaydetme, geri tuşuyla alt sayfa kapatma, boş durumlar
- Tahta motoru (Rust): gerçek Node API'ye karşı eşleşme, telefonla aç/kilitle, süre dolumu, saat güvenilmezse kilit, flash seri numarası bağlama, iptal, tahta silinince yeniden eşleşme
- Servis ↔ ekran soketi

## Henüz doğrulanmayanlar
- APK (admin, teacher) ve Windows exe: yalnız CI'da üretilir, burada derlenemedi
- Gerçek MongoDB (`mongod`) ile tam test
- Gerçek Pardus tahtasında kiosk davranışı (klavye kısayolları, açılış süresi)
- Telefonda QR tarama eklentisi
- Android WebView'da geri tuşu, güvenli alan boşlukları, anahtar dosyasını indirme/paylaşma, titreşim
- Android imza anahtarı akışı (`yayinla.bat` → GitHub secrets → imzalama) gerçek GitHub'da çalıştırılmadı; bileşenleri sahte `gh` ile denendi
- Gerçek Vercel + Atlas gecikmesi (yerel ölçüm: açma yaklaşık 0,4 sn, kilitleme yaklaşık 0,8 sn)
- Windows'ta flash algılama kodu eklendi (PowerShell/CIM); gerçek USB bellekle fiziksel doğrulama

## Sıradaki
1. CI'dan çıkan APK'ları telefonda, .deb'i bir Pardus tahtada deneme
2. Pardus'ta klavye yakalama ve BIOS/GRUB sertleştirme (Faz 8)
3. Keystore ile anahtar saklama
4. Açma/kilitleme animasyonunu kısaltma, kullanıcı ve ayar için kısa süreli bellek önbelleği, Atlas'ı Vercel ile aynı bölgeye alma (hız)
