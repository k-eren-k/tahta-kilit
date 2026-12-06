# USB anahtar yazıcısı

`@tahta/usb-writer`, yönetici hesabıyla USB anahtarını komut satırından yönetmeye yarar. Takılı USB sürücülerini listeler, [API’den](../api/README.md) aldığı anahtarı seçilen belleğe yazar ve yazdığı dosyayı doğrular. Sunucudaki anahtarları listeleme ve iptal etme işlemlerini de destekler.

## Dosya haritası

| Dosya | Görevi |
| --- | --- |
| `writer.js` | Komut satırı giriş noktası ve seçenekleri işleme |
| `commands.js` | Sürücü listeleme, anahtar yazma, listeleme ve iptal komutları |
| `api.js` | Sunucuya yapılan istekler |
| `key-writer.js` | Anahtar dosyasını belleğe yazma ve geri okuyarak doğrulama |
| `tr.js` | Kullanım metni ve hata mesajları |

Komutları proje kökünden çalıştırın.

| Komut | Parametreler ve davranış |
| --- | --- |
| `npm run writer -- drives` | Linux’ta `lsblk` ile USB birimlerini ve bağlı dizinlerini listeler. |
| `npm run writer -- issue` | Yönetici girişi, `--teacher` kullanıcı adı ve bağlı belleğin `--target` dizini gerekir. İsteğe bağlı `--days` geçerlilik süresini belirler. |
| `npm run writer -- list` | Yönetici girişiyle kayıtlı anahtarları listeler. |
| `npm run writer -- revoke JTI` | Yönetici girişiyle belirtilen anahtarı iptal eder. |

Yönetici girişi isteyen komutlar `--api`, `--user` ve `--pass` seçeneklerini kullanır. Anahtar `<hedef>/.tahtakilit/anahtar.tkk` dosyasına yazılır ve yeniden okunarak doğrulanır. Yazma veya doğrulama başarısızsa araç yeni anahtarı API üzerinden iptal etmeyi dener. Geçerlilik süresi gün olarak ayarlanır. CLI’ın ilettiği `--minutes` değeri yönetici API’sinde uygulanmaz.

 Sürücü bilgilerini okuyan ortak kod [JavaScript protokolü](../../shared/js/protocol/README.md) içindedir. USB akışı [API testlerinde](../api/tests/usb.test.js) sınanır.
