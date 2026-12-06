# Kod ve protokol denetimleri

Bu araçlar kaynak dosyalarının depo kurallarına uymasını ve Rust ile JavaScript’in aynı protokol verisini işleyebilmesini kontrol etmeye yardımcı olur.

| Dosya | Görevi |
| --- | --- |
| `no-comments-check.js` | Kaynak dosyalarını tarar ve depo kuralına aykırı yorum satırlarını dosya ve satır bilgisiyle bildirir. |
| `generate-vectors.js` | JavaScript tarafıyla imzalı komut, USB anahtarı, tahta isteği ve dosya özeti için örnek test verisi üretir. |

Kaynak denetimi proje kökünden `npm run check` ile çalıştırılır ve `npm test` akışının başında da yapılır. Vektör üreticisi, [Rust uyumluluk testlerinin örnek veri dosyasını](../../shared/rust/common/tests/vectors.json) yeniden yazar. Protokol örneklerini yenilemek için proje kökünde `node tools/quality/generate-vectors.js` çalıştırın ve ardından `cargo test --locked -p tahta-common` ile uyumluluğu kontrol edin.
