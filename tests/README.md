# Bileşenler arası testler

Bu dizin, TahtaKilit’in farklı parçalarını birlikte çalıştıran testleri toplar. Buradaki [tarayıcı testleri](browser/README.md) bir kullanıcının ekranda gördüğü sonucu ve ilgili API veya tahta davranışını aynı senaryoda denetler.

## Hangi testi nerede aramalıyım?

| Sınanan iş | Konum |
| --- | --- |
| Kullanıcının tarayıcıda izlediği akışlar | [`tests/browser/`](browser/) |
| Sunucu yanıtları, oturumlar, komut kuyruğu ve veritabanı davranışı | [`apps/api/tests/`](../apps/api/tests/) |
| Rust tahta çekirdeği, gerçek API ile eşleşme ve yerel soket | [`apps/board/core/tests/`](../apps/board/core/tests/) |
| JavaScript ile Rust arasında imzalı veri uyumluluğu | [`shared/rust/common/tests/`](../shared/rust/common/tests/) |
| Kurulu paketler ve MongoDB kesintisi sonrası toparlanma | [`scripts/ci/`](../scripts/ci/) |

Bir ekrandaki işlem başka bir bileşenin durumuna bağlıysa tarayıcı senaryosunu burada arayın. Belirli bir kuralı veya hatalı API cevabını tek başına sınamak için ilgili uygulamanın testlerine gidin.
