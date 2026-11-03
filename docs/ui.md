# Mobil arayüz

Yönetici ve öğretmen uygulamaları `packages/web-kit` içindeki ortak kiti kullanır. Çerçeve yok: düz HTML, CSS ve JS; Vite ile paketlenir. Ekran başlığı yoktur, gezinme alttaki sekme çubuğundadır. Tema aydınlıktır.

## İlkeler
- Dokunma hedefleri en az 44 px, kenar boşluğu 16 px, `viewport-fit=cover` ile alt güvenli alan hesaba katılır.
- Listeler anahtarlı güncellenir (`list.js`): yenilemede düğüm yerinde kalır, dokunuşlar kaybolmaz.
- Açma ve kilitleme iyimserdir: dokununca hemen "Açılıyor" / "Kilitleniyor" görünür, sunucu doğrulayınca kesinleşir. 10 saniye içinde tahta yanıt vermezse uyarı çıkar. İşlem gören kart, süzgeç dışında kalsa bile kaybolmaz.
- Geri tuşu önce açık alt sayfayı kapatır (`history-stack.js`, `sheet.js`).
- Bağlantı kopunca toast yağdırılmaz; ekranın üstünde tek uyarı ve "Tekrar dene" gösterilir.
- Veri çekme: 15 sn zaman aşımı, aynı anda aynı GET tek istek, son yanıt önbellekte tutulur (ilk çizim anında).
- Sunucu adresi uygulamaya `api-url.txt` ile gömülüdür; kullanıcıdan istenmez.

## Dosyalar
| Dosya | Görev |
|-------|-------|
| `css/*.css` | Tasarım değişkenleri, bileşen stilleri (`style.css` hepsini içe alır) |
| `dom.js`, `icons.js`, `toast.js`, `storage.js` | Küçük yardımcılar |
| `shell.js` | Alt sekme çubuğu, sekme geçişi, kaydırma konumu, FAB |
| `sheet.js`, `sheets.js` | Alt sayfa; onay, işlem listesi, form ve bilgi sayfaları |
| `board-screen.js` | Tahta listesi denetleyicisi (yenileme, iyimser durum, süzgeç, favori) |
| `board-card.js`, `board-view.js`, `board-empty.js` | Kart çizimi, saf durum mantığı, boş durum |
| `duration-sheet.js`, `choices.js`, `forms.js`, `widgets.js`, `rows.js` | Süre seçimi, adım düğmesi, bölümlü seçici, form alanları, kutucuk, satır |
| `auth-views.js`, `account-panel.js` | Giriş, zorunlu parola değiştirme, hesap satırları |
| `api.js`, `poller.js`, `ticker.js`, `format.js` | İstemci, yoklama, saniyelik sayaç, biçimlendirme |
| `tr.js`, `tr-admin.js` | Türkçe metinler |

Yönetici ekranları `apps/admin/src`, öğretmen ekranları `apps/teacher/src` altındadır. Saf mantık `apps/api/tests/web-kit.test.js` ile test edilir; ekranlar için mobil Chromium ile elle akış denemesi yapılmıştır.

## Yeni ekran eklemek
`createShell` içine `{ id, label, icon, render(screen, context) }` verin. `context.go(id, params)` başka sekmeye geçer, `context.fab({ label, onClick })` sağ alttaki eylem düğmesini ayarlar, `context.onLeave(fn)` sekmeden çıkarken çalışır. `render` bir fonksiyon döndürürse sekmeden çıkarken çağrılır (yoklamayı durdurmak için).
