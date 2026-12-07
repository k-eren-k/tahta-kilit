# Vercel dağıtım yardımcısı

Bu program TahtaKilit sunucusunun ilk Vercel kurulumunu ve sonraki güncellemelerini yürütür. MongoDB bağlantısını sınar, gereken indeksleri oluşturur, uygulamaları derler ve dağıtımın hazır olup olmadığını kontrol eder. Başarılı kurulumda proje kökündeki `api-url.txt` dosyasını günceller.

| Dosya | Görevi |
| --- | --- |
| `index.js` | İlk kurulum ve güncelleme adımlarını sıralama |
| `state.js` | Kullanıcıya ait kurulum bilgileri ve sonraki güncellemede kullanılacak durum |
| `vercel.js` ve `shell.js` | Vercel CLI ve diğer komut satırı işlemleri |
| `deploy-dir.js` | Vercel’e gönderilecek dosyaları geçici dağıtım dizininde toplama |
| `health.js` | Dağıtımdan sonra API ve MongoDB hazır olma sonucunu doğrulama |

Windows kullanıcısı ilk çalıştırmada [`kur.bat`](../../scripts/kur.bat), sonraki dağıtımda [`guncelle.bat`](../../scripts/guncelle.bat) üzerinden buraya gelir. Adım adım kullanım için [kurulum rehberine](../../docs/kurulum.md), sunucu yapılandırması ve teşhis için [dağıtım belgesine](../../docs/deployment.md) bakın.
