# TahtaKilit API

Okulun merkezi sunucusu burada çalışır. Yönetici ve öğretmen oturumları, tahta eşleştirme, kilit komutları, USB anahtarları ve işlem kayıtları API üzerinden yönetilir. Tahtalar komutları sunucudan alır ve uyguladıkları durumu geri bildirir.

## Dizin haritası

| Konum | Görevi |
| --- | --- |
| `src/app.js` ve `src/server.js` | HTTP uygulamasını oluşturma ve yerel Node.js sunucusunu başlatma |
| `src/routes/` | Yönetici, öğretmen, tahta ve sağlık uç noktaları |
| `src/auth/` ve `src/boards/` | Erişim kuralları, komut kuyruğu ve anahtar işlemleri |
| `src/db/` | MongoDB ve bellek depolama katmanları |
| `tests/` | İş kuralları ve HTTP akışları için otomatik testler |
| `api/index.js` ve `public/` | Vercel’in kullandığı sunucu paketi, durum sayfası ve web derlemeleri |

Yerel geliştirme için proje kökünden `npm start`, API testleri için `npm test -w @tahta/api` çalıştırın. Sunucu kaynağı değiştiğinde Vercel paketini `npm run bundle -w @tahta/api` ile yeniden üretin. API çalışırken `/v1/health/live` işlemi, `/v1/health/ready` depolama erişimini kontrol eder. Vercel ve MongoDB ayarları [dağıtım belgesinde](../../docs/deployment.md), uç noktalar [API başvurusunda](../../docs/api.md) yer alır.
