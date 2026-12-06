# CI ortamındaki kurulum ve kesinti testleri

Bu dizindeki betikler, GitHub Actions üzerinde kurulan Windows ve Pardus paketlerini ve MongoDB kesintisi sırasında API’nin davranışını sınar. Böylece paketlerin kurulabildiği, tahtanın açılıp yeniden kilitlenebildiği ve veritabanı bağlantısı geri geldiğinde servisin toparlandığı doğrulanır.

| Dosya | Neyi doğrular? |
| --- | --- |
| `board-smoke.mjs` | `serve` kipinde yerel test API’sini başlatır ve test tahtasını eşleştirir. `verify` kipinde kilit açma ve yeniden kilitleme komutlarını gönderir, komut onayıyla pencere durumunu birlikte kontrol eder. |
| `mongo-recovery.mjs` | Geçici MongoDB konteynerini duraklatır. API’nin cevap vermeye devam ettiğini, hazır olma kontrolünün hata verdiğini ve MongoDB devam ettirildiğinde tekrar başarılı olduğunu doğrular. |

Tahta testi varsayılan olarak yerel `39187` portunu kullanır. İki kipte de `SMOKE_API_PORT` ile aynı alternatif portu verebilirsiniz. Kurulum adımları [paket derleme akışında](../../.github/workflows/build.yml) tanımlıdır. MongoDB testi için `TEST_MONGO_CONTAINER` ve `TEST_MONGODB_URI` değerlerini geçici test ortamı sağlar. [CI akışı](../../.github/workflows/ci.yml) bu ortamı kurar ve testi çalıştırır. Tarayıcıdan yürütülen senaryolar [test kılavuzunda](../../tests/browser/README.md) listelenir.
