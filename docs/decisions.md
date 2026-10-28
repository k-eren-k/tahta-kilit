# Kararlar

Mimari plana uygundur; aşağıdakiler plandan sapmalardır.

| Konu | Planda | Uygulanan | Neden |
|------|--------|-----------|-------|
| API dili | Hono + TypeScript | Düz JavaScript, Node `http`; Vercel için `apps/api/api/index.js` | Bağımlılık az, test kolay |
| Depo yöneticisi | pnpm | npm workspaces | Ortamda hazırdı |
| Veritabanı | MongoDB Atlas | MongoDB sürücüsü + bellek motoru (testler için) | Her iki motor aynı testlerden geçer; sahte Mongo (FerretDB) ile de denendi, gerçek `mongod` bu ortamda denenemedi |
| Parola | Argon2id | scrypt | Node yerleşik |
| Tahta ekranı | Tauri | Tauri 2; Linux'ta servisle soketten, Windows'ta gömülü servisle | Plan: root servis ile UI ayrı kullanıcı |
| Windows tahta | exe | Telefonla açma çalışır; flash algılama ve root ayrımı yok | Windows'ta aynı güvenlik modeli kurulamadı |
| Flash yazıcı | Tauri masaüstü | Node komut satırı | Aynı iş, daha az parça |
| Anahtar saklama | Keystore | Servis kimliği dosyada (0600, root) | Keystore entegrasyonu yapılmadı |
| Eşleştirme QR | – | Kendi yazdığımız QR üretici (OpenCV ile doğrulandı) | Bağımlılık yok |

Şüphede **kilitli kal** ilkesi korunur: ağ yok, saat geriye alınmış, doğrulama hatası = kilitli.
