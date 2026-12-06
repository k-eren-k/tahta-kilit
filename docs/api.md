# API (`/v1`)

Uç noktalar [`apps/api/src/routes/`](../apps/api/src/routes/) altında tanımlanır. Erişim denetimi [`apps/api/src/auth/`](../apps/api/src/auth/), komut ve anahtar işlemleri [`apps/api/src/boards/`](../apps/api/src/boards/) içindedir.

Hata biçimi: `{"error":{"code":"...","message":"Türkçe mesaj"}}`

Tahta (imzalı: `X-Board-Id`, `X-Timestamp`, `X-Nonce`, `X-Signature`): `POST /board/poll`, `POST /board/command-ack`, `POST /board/events`
Herkese açık: `POST /pairing/start`, `GET /pairing/:id/status`
Kimlik: `POST /auth/login|refresh|logout|change-password`
Öğretmen: `GET /teacher/boards`, `POST /teacher/boards/:id/unlock|lock`
Yönetici: `GET /admin/overview` (özet sayılar), `/admin/teachers`, `/admin/boards` (`pair`, `lock-all`, `:id/unlock|lock`), `/admin/usb-keys` (`issue`, `:jti/revoke`), `/admin/logs`, `/admin/settings`

Tahta komutları: `poll` yanıtında `command` (`unlock`/`lock`, imzalı token) gelir; tahta `command-ack` ile bildirir. 410 dönerse tahta kimliğini silip eşleşmeye döner.
