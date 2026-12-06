# Yerel geliştirme araçları

Bu dizin, TahtaKilit’i geliştirirken gerçek sınıf tahtasına veya üretim sunucusuna ihtiyaç duymadan uygulama akışlarını denemeye yarar.

| Araç | Ne zaman kullanılır? |
| --- | --- |
| [Geliştirme demosu](demo/README.md) | Hazır sınıflar, öğretmenler ve eşleşmiş tahtalarla yönetici ve öğretmen panellerini birlikte görmek için |
| [Tahta simülatörü](board-simulator/README.md) | Bir tahtanın eşleşmesini, komut almasını veya kilit ekranını yerel API’ye karşı denemek için |

İki paneli birlikte incelemek için proje kökünden `npm run demo` çalıştırın. Tahta simülatörü demo tarafından kullanılır ve [tarayıcı testlerine](../../tests/browser/README.md) da yerel bir ekran sunar. Windows ve Pardus’a kurulan istemcinin kaynakları [tahta uygulaması](../../apps/board/README.md) dizinindedir.
