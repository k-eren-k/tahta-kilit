# Ortak web arayüzü kiti

`@tahta/web-kit`, yönetici ve öğretmen panellerinin ortak arayüz kodunu içerir. Giriş formu, tahta kartı veya ağ hatası bildirimi gibi parçalar burada geliştirilir. Böylece iki panel aynı davranışı ve görünümü paylaşabilir.

## Klasör haritası

| Konum | Görevi |
| --- | --- |
| `api/` | API adresi, istek gönderme, oturum yenileme ve bağlantı durumu |
| `auth/` | Giriş, parola değiştirme ve hesap ekranlarının ortak parçaları |
| `boards/` | Tahta listesi, kartlar ve komut bekleme durumları |
| `components/` | Düğme grupları, form alanları, alt sayfalar, sekmeler ve bildirimler |
| `css/` ve `style.css` | Ortak tema ve bileşen stilleri |
| `i18n/` | Yönetici ve öğretmen arayüzlerinin Türkçe metinleri |

İki paneli de etkileyen bir kart veya bileşen değişikliğine buradan başlayın. Uygulamaya özel ekranlar [yönetici panelinde](../../../apps/admin-panel/README.md) ve [öğretmen panelinde](../../../apps/teacher-panel/README.md) yer alır. Yerleşim ve gezinme ayrıntıları [arayüz belgesinde](../../../docs/ui.md) anlatılır.
