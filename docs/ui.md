# Mobil arayüz

Yönetici ve öğretmen uygulamaları `shared/js/web-kit` içindeki ortak kiti kullanır. Çerçeve yok: düz HTML, CSS ve JS; Vite ile paketlenir. Ekran başlığı yoktur, gezinme alttaki sekme çubuğundadır. Tema aydınlıktır.

## İlkeler
- Dokunma hedefleri en az 44 px, kenar boşluğu 16 px, `viewport-fit=cover` ile alt güvenli alan hesaba katılır.
- Listeler anahtarlı güncellenir (`components/list.js`): yenilemede düğüm yerinde kalır, dokunuşlar kaybolmaz.
- Açma ve kilitleme sırasında "Açılıyor" veya "Kilitleniyor" görünür. Tahtanın komut onayı sorgulanır ve komut süresi dolduğunda uyarı çıkar. İşlem gören kart, süzgeç dışında kalsa bile kaybolmaz.
- Geri tuşu önce açık alt sayfayı kapatır (`history-stack.js`, `components/sheet.js`).
- Bağlantı kopunca toast yağdırılmaz; ekranın üstünde tek uyarı ve "Tekrar dene" gösterilir.
- Veri çekme: 12 saniye zaman aşımı, aynı anda aynı GET tek istek, son yanıt önbellekte tutulur (ilk çizim anında).
- Sunucu adresi uygulamaya `api-url.txt` ile gömülüdür; kullanıcıdan istenmez.

## Dosyalar
| Dizin | Görev |
| --- | --- |
| `api/` | API istemcisi, sunucu adresi ve erişim kontrolü |
| `auth/` | Giriş, parola değiştirme ve hesap bileşenleri |
| `boards/` | Tahta listesi, kartlar, komut durumları ve boş ekran |
| `components/` | Sekme çubuğu, alt sayfa, formlar, listeler ve bildirimler |
| `i18n/` | Yönetici ve öğretmen uygulamalarının Türkçe metinleri |
| `css/` | Tasarım değişkenleri ve bileşen stilleri. `style.css` bunları içe alır. |

Yönetici ekranları `apps/admin-panel/src`, öğretmen ekranları `apps/teacher-panel/src` altındadır. Ortak arayüz mantığı `apps/api/tests/web-kit.test.js`, tarayıcı akışları `tests/browser/` altında test edilir.

## Yeni ekran eklemek
`createShell` içine `{ id, label, icon, render(screen, context) }` verin. `context.go(id, params)` başka sekmeye geçer, `context.fab({ label, onClick })` sağ alttaki eylem düğmesini ayarlar, `context.onLeave(fn)` sekmeden çıkarken çalışır. `render` bir fonksiyon döndürürse sekmeden çıkarken çağrılır (yoklamayı durdurmak için).
