# API başvurusu

TahtaKilit API’si yönetici ve öğretmen oturumlarını, tahta eşleşmesini, komutları ve USB anahtarlarını yönetir. Tablolar tam `/v1` yollarını gösterir. Node.js HTTP uygulaması `/api/v1/…` önekini de kabul eder. Vercel için yapılandırılmış API yolu `/v1/…` biçimindedir. Uç noktaların kaynak kodu [`apps/api/src/routes/`](../apps/api/src/routes/) altındadır.

## İstek ve yanıt kuralları

- Gövdeli isteklerde JSON kullanılır. Yanıtlarda HTTP durumunu ve beklenen JSON yapısını birlikte kontrol edin.
- Yetkili kullanıcı uçları `Authorization: Bearer <accessToken>` bekler. Yönetici ve öğretmen yetkileri ayrı denetlenir.
- Tahta uçları kayıtlı cihaz kimliğiyle imzalanır. İstemci `X-Board-Id`, `X-Timestamp`, `X-Nonce` ve `X-Signature` başlıklarını ortak protokol üzerinden üretir.
- Komut ve oturum yenileme istemcileri, aynı mantıksal işlemin yeniden denenmesinde aynı `X-Operation-Id` değerini kullanır. Yeni bir işlem için yeni kimlik üretilir.
- Hata yanıtı `error.code`, `error.message` ve varsa `error.requestId` alanlarını taşır. Sunucu isteğin takibi için `X-Request-Id` başlığını döndürür. Uygulama mantığında hata kodu, destek kaydında istek kimliği kullanılır.

| Örnek durum | Anlamı |
| --- | --- |
| `400 validation` | Gövde veya alanlardan biri beklenen biçime uymuyor. |
| `401 unauthorized` | Oturum veya cihaz doğrulaması geçersiz. |
| `403 password_change_required` | Kullanıcı önce parolasını değiştirmeli. |
| `409 board_offline` | İşlem için gereken güncel tahta bağlantısı yok. |
| `410 board_gone` | Sunucuda tahta kaydı bulunamadı. Tahta istemcisi bu kodu doğruladığında yeniden eşleşmeye döner. |
| `503 database_unavailable` | Hazır olma kontrolü veritabanına erişemedi. |

## Sağlık ve oturum

| Yöntem ve yol | Erişim | İşlev |
| --- | --- | --- |
| `GET /v1/health/live` | Açık | API işleminin yanıt verdiğini gösterir. |
| `GET /v1/health/ready` | Açık | `ok`, `storage`, `serverTime` ve `dbLatencyMs` döndürür. Depolama kontrolü başarısızsa 503 döner. |
| `GET /v1/health` | Açık | Hazır olma kontrolü için uyum yolu. |
| `GET /v1/admin/diagnostics` | Yönetici | Cihaz sürümü, derleme, ekran onayı, son bağlantı ve sunucu durumunu gösterir. |
| `POST /v1/auth/login` | Açık | `role`, `username` ve `password` ile oturum açar. Erişim ve yenileme anahtarları döner. |
| `POST /v1/auth/refresh` | Yenileme anahtarı | `refreshToken` ile oturumu yeniler ve yeni bir yenileme belirteci verir. |
| `POST /v1/auth/logout` | Yenileme anahtarı | Gönderilen `refreshToken` ile ilgili yenileme oturumunu kapatır. Daha önce verilen erişim belirteci kendi süresi boyunca geçerli olabilir. |
| `POST /v1/auth/change-password` | Kullanıcı | `currentPassword` ve `newPassword` ile parolayı değiştirir. |

Yerel API çalışırken hazır olma kontrolünü şu komutla görüntüleyebilirsiniz.

```bash
curl -i http://127.0.0.1:3000/v1/health/ready
```

## Eşleşme ve tahta uçları

| Yöntem ve yol | Erişim | İşlev |
| --- | --- | --- |
| `POST /v1/pairing/start` | Açık | `publicKey` ve isteğe bağlı `hostname` ile eşleşme başlatır. `pairingId`, `code`, `expiresAt` ve `serverTime` döner. |
| `GET /v1/pairing/:id/status` | Açık | `pending`, `approved` veya `expired` döner. Onayda tahta kimliği ve ayarları da gelir. Buradaki `:id`, `pairingId` değeridir. |
| `POST /v1/pairing/recover` | Cihaz anahtarının imzası | Daha önce eşleşmiş cihazın kaydını geri alır. |
| `POST /v1/board/poll` | Tahta imzası | Kilit durumu, sürüm ve ekran onayını bildirir. Ayarları, iptalleri ve bekleyen komutu alır. |
| `POST /v1/board/command-ack` | Tahta imzası | `commandId`, `ok` ve varsa `reason` ile gözlenen `state` değerini bildirir. |
| `POST /v1/board/events` | Tahta imzası | En fazla 100 olay alır ve işlenen sayı için `accepted` döndürür. |
| `POST /v1/board/code` | Tahta imzası | Dört haneli günlük `code` değerini doğrular ve uygunsa imzalı açma komutu verir. |
| `POST /v1/board/removal` | Tahta imzası | Sekiz haneli kaldırma `code` değerini doğrular, imzalı komutu sunar ve tahta onay verince kayıt kaldırılır. |

`poll` yanıtındaki `command` boş olabilir. Komut geldiğinde `id`, `type`, `token` ve varsa `meta` alanlarını içerir. `type` değeri `unlock`, `lock`, `update` veya `uninstall` olabilir. Tahta yeni sürümlerinde pencere sonucunu `window.screen` ve `window.applied` ile raporlar. `waitMs` en fazla 15.000 ms kabul edilir. `reportOnly: true` durum bildiriminde komut istenmediğini belirtir.

Yeni eşleşme kodu on dakika geçerlidir. Süresi dolan bir oturum `expired`, sunucuda bulunmayan kayıt `404 not_found` döndürür. `serverTime` ve `expiresAt` Unix zamanını milisaniye cinsinden, imzalı tahta isteklerindeki `X-Timestamp` ise saniye cinsinden taşır.

## Öğretmen uçları

| Yöntem ve yol | İşlev |
| --- | --- |
| `GET /v1/teacher/boards` | Öğretmenin görebildiği tahtaları ve sunucu saatini listeler. |
| `POST /v1/teacher/boards/:id/unlock` | Açma komutunu sıraya alır ve `commandId` döndürür. |
| `POST /v1/teacher/boards/:id/lock` | Kilitleme komutunu sıraya alır ve `commandId` döndürür. |
| `GET /v1/teacher/boards/:id/commands/:commandId` | Komut durumunu gösterir. |
| `GET /v1/teacher/daily-code` | Günlük şifreyi ve tarihini döndürür. |
| `POST /v1/teacher/usb-keys/issue` | Öğretmene bir anahtar verir. `prepare: true` ile anahtar, dosya kaydedildikten sonra etkinleştirilmek üzere hazırlanır. |
| `POST /v1/teacher/usb-keys/:jti/activate` | Kaydedilen anahtarı etkinleştirir ve önceki anahtar değişimini tamamlar. |

## Yönetici uçları

| Yöntem ve yol | İşlev |
| --- | --- |
| `GET /v1/admin/overview` | Okul özetini getirir. |
| `GET /v1/admin/boards` | Tahtaları listeler. |
| `POST /v1/admin/boards/pair` | Tahtanın `code` ve `className` bilgileriyle eşleşmeyi onaylar. |
| `PATCH /v1/admin/boards/:id` | `className` değerini değiştirir. |
| `DELETE /v1/admin/boards/:id` | Tahta kaydını sistemden çıkarır. Kayıtlı cihaz bu bilgiyi aldığında eşleşme ekranına döner. |
| `POST /v1/admin/boards/:id/unlock` | Açma komutu gönderir. |
| `POST /v1/admin/boards/:id/lock` | Kilitleme komutu gönderir. |
| `POST /v1/admin/boards/lock-all` | Çevrimiçi tahtalara kilitleme komutu gönderir. |
| `GET /v1/admin/boards/:id/commands/:commandId` | Komut durumunu ve varsa güncelleme aşamasını gösterir. |
| `POST /v1/admin/boards/:id/update` | Seçilen tahtaya güncelleme gönderir. |
| `POST /v1/admin/boards/update-all` | Güncellemeyi okul ayarına kaydeder ve çevrimiçi tahtalara gönderir. |
| `GET /v1/admin/removal-code` | Yöneticiye kaldırma şifresini gösterir. |
| `POST /v1/admin/boards/:id/uninstall` | Geçerli `code` ile uygulamayı kaldırma komutu gönderir. |
| `GET /v1/admin/teachers` | Öğretmen hesaplarını listeler. |
| `POST /v1/admin/teachers` | Öğretmen oluşturur ve başlangıç parolasını döndürür. |
| `PATCH /v1/admin/teachers/:id` | Öğretmen hesabını günceller. |
| `DELETE /v1/admin/teachers/:id` | Öğretmen hesabını siler. |
| `POST /v1/admin/teachers/:id/reset-password` | Yeni bir başlangıç parolası üretir. |
| `GET /v1/admin/usb-keys` | USB anahtarlarını listeler. |
| `POST /v1/admin/usb-keys/issue` | Etkin bir öğretmenin `teacherId` değeriyle anahtar üretir. `validDays` 1–365 aralığındadır ve varsayılanı 365 gündür. |
| `POST /v1/admin/usb-keys/:jti/revoke` | USB anahtarını iptal eder. |
| `GET /v1/admin/logs` | İşlem kayıtlarını en yeni kayıttan başlayarak listeler. `limit` belirtilmezse 100, en fazla 500 kayıt döner. |
| `GET /v1/admin/settings` | Okul ayarlarını getirir. |
| `PATCH /v1/admin/settings` | `schoolHours` ve `autoLockAt` alanlarını günceller. |

Okul ayarı kısmi olarak güncellenebilir. `schoolHours.start`, `schoolHours.end` ve `autoLockAt` için `HH:mm` biçiminde saat ve dakika gönderilir. `schoolHours.days` Pazar için 0, Cumartesi için 6 kullanan bir gün dizisidir. `autoLockAt: null` zamanlı kilitlemeyi kapatır.

## Komut sonucunu okuma

Gönderme isteğinin kabul edilmesi komutun sıraya alındığını gösterir. Komut sorgusunun `status` alanı sonucu izlemek için kullanılır. Sorguda `commandId`, `queuedAt`, `offeredAt` ve `ackedAt` alanları da döner. Son iki alan gerçekleşen aşamalarda dolar.

| Durum | Anlamı |
| --- | --- |
| `queued`, `offered` | Komut sırada veya tahtaya sunuldu. |
| `applied`, `rejected` | Tahta komutu uyguladı veya reddetti. Ayrıntı varsa `reason` alanındadır. |
| `superseded`, `expired` | Daha yeni bir komut devreye girdi veya komutun geçerlilik süresi doldu. |
| `scheduled`, `installed` | Güncelleme kabul edildi veya tahta hedef sürümü bildirdi. Varsa `stage` aşamayı gösterir. |

Güncellemede API, herkese açık GitHub Release kayıtlarından HTTPS paket adresini ve dosya özetini alabilir. Toplu güncelleme hedefi okul ayarına da kaydedilir. Daha eski sürümde çevrimiçi olan bir tahta daha sonra yeniden sorguladığında hedef için komut oluşturulabilir. Elle paket belirlenirse `version` için `X.Y.Z` biçimi, `windowsUrl` veya `linuxUrl` için HTTPS ve ilgili `sha256Windows` ya da `sha256Linux` değeri gerekir. Güncellemenin cihazda nasıl uygulandığı [mimari belgesinde](architecture.md#tahta-güncellemeleri) açıklanır.
