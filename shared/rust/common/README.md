# Ortak Rust protokolü

`tahta-common`, gerçek tahta istemcisinin sunucudan aldığı imzalı komutları ve USB anahtarlarını işlemesi için gereken Rust kütüphanesidir. Tahtanın kilit durumunu ve ekranını [tahta uygulaması](../../../apps/board/README.md) yönetir. Bu kütüphane onun kullandığı ortak veri türlerini ve doğrulama kurallarını sağlar.

## Kaynak ve testler

| Konum | Görevi |
| --- | --- |
| `src/config.rs` | Tahta ayarları, okul saatleri, imza anahtarı bilgileri ve güncelleme paketi verisi |
| `src/crypto/` | Ed25519 ve SHA-256 işlemleri |
| `src/request_signing.rs` | Tahta isteklerini imzalamak için kullanılan ortak biçim |
| `src/token.rs` | İmzalı veriyi okuma ve komut ya da USB anahtarını bağlamına göre değerlendirme |
| `tests/` | Rust ve JavaScript uyumluluğunu doğrulayan testler ve örnek veriler |

[JavaScript protokolü](../../js/protocol/README.md) aynı kuralların Node.js tarafını uygular. Uyumluluk testlerini proje kökünden çalıştırabilirsiniz.

```bash
cargo test --locked -p tahta-common
```
