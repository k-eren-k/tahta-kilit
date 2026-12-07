# Web derleme çıktılarının hazırlanması

Vercel, yönetici ve öğretmen panellerini API projesinin içindeki statik dizinlerden sunar. Vite ise her paneli kendi uygulama dizininde derler. Buradaki yardımcı araç bu iki konumu birbirine bağlar.

`sync-web-public.js` derleme çıktılarını şu şekilde kopyalar.

| Kaynak | Vercel’de kullanılan çıktı |
| --- | --- |
| `apps/admin-panel/dist/` | `apps/api/public/idare/` |
| `apps/teacher-panel/dist/` | `apps/api/public/ogretmen/` |

Betik hedef dizinleri her çalıştırmada yeniden oluşturur. Arayüz değişikliğine [yönetici](../../apps/admin-panel/README.md) veya [öğretmen](../../apps/teacher-panel/README.md) kaynağından başlayın. Proje kökünden `npm run build:web` komutu panelleri derler ve kopyalama adımını çalıştırır. Sunucu paketinin üretimi [derleme belgesinde](../../docs/build.md) ayrı anlatılır.
