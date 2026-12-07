# JavaScript protokolü

`@tahta/protocol`, TahtaKilit'in JavaScript bileşenlerinin anahtarları, imzalı istekleri ve komutları aynı kurallarla işlemesini sağlar. API, USB anahtar yazıcısı ve geliştirme amaçlı tahta simülatörü bu paketi kullanır. Öğretmen ve yönetici ekranlarının ortak bileşenleri [web arayüzü kitinde](../web-kit/README.md) bulunur.

## Dosya haritası

| Dosya | Görevi |
| --- | --- |
| `keys.js` | Ed25519 anahtar üretme, imzalama ve imza doğrulama |
| `request-signing.js` | Tahta ile sunucunun imzalı HTTP isteklerini aynı biçimde ele alması |
| `token.js` | İmzalı komut ve USB anahtarı verisini kodlama, okuma ve doğrulama |
| `token-rules.js` | Komut türü, geçerlilik süresi, cihaz ve iptal bilgisi gibi kabul kuralları |
| `drives.js` | Linux USB sürücülerinin listelenmesi ve seri numaralarının ortak biçime getirilmesi |

Gerçek tahta istemcisi protokolün [Rust tarafını](../../rust/common/README.md) kullanır. İmzalı veri biçiminde bir değişiklik yaparken iki uygulamanın aynı test vektörleriyle uyumlu kaldığını kontrol edin. JavaScript kullanımı [API testlerinde](../../../apps/api/tests/) da sınanır.
