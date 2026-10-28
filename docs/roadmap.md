# Yol haritası

## Doğrulananlar
- API (123 test), ortak kripto: Rust ↔ Node birebir uyumlu (test vektörleri)
- Tahta motoru (Rust): gerçek Node API'ye karşı eşleşme, telefonla aç/kilitle, süre dolumu, saat güvenilmezse kilit, flash seri numarası bağlama, iptal, tahta silinince yeniden eşleşme
- Servis ↔ ekran soketi

## Henüz doğrulanmayanlar
- APK (admin, teacher) ve Windows exe: yalnız CI'da üretilir, burada derlenemedi
- Gerçek MongoDB (`mongod`) ile tam test
- Gerçek Pardus tahtasında kiosk davranışı (klavye kısayolları, açılış süresi)
- Telefonda QR tarama eklentisi
- Windows'ta flash algılama

## Sıradaki
1. CI'dan çıkan APK'ları telefonda, .deb'i bir Pardus tahtada deneme
2. Pardus'ta klavye yakalama ve BIOS/GRUB sertleştirme (Faz 8)
3. Keystore ile anahtar saklama
