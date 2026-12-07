# Arayüz ve kullanıcı akışları

Yönetici ve öğretmen panelleri HTML, CSS ve JavaScript ile yazılır ve Vite ile derlenir. Aynı ekranlar tarayıcıda ve Android Tauri uygulamalarında çalışır. Tahta ekranı kendi uygulamasındadır ve cihazın yerel kilit durumunu gösterir.

## Kullanıcı ne görür?

| Ekran | Kullanıcı akışı |
| --- | --- |
| Yönetici | **Özet** tahta sayılarını ve bağlantı teşhisini gösterir. **Tahtalar** eşleştirme, açma, kilitleme, ad değiştirme, güncelleme ve kayıt yönetimi içindir. **Öğretmenler** kullanıcıları ve flash anahtarlarını yönetir. |
| Öğretmen | Erişebildiği tahtaları listeler, açma ve kilitleme komutu gönderir ve yıldızlı tahtaları öne taşır. Günlük şifre ve USB anahtar işlemleri de panelde yer alır. |
| Tahta | Yeni cihaz eşleşme kodu veya QR gösterir. Eşleşmiş cihaz kilitliyken yerel tuş takımı ve USB anahtarıyla etkileşime izin verir. Açma ve kilitleme kararını tahta çekirdeği uygular. |

Tarayıcı panelleri API’ye aynı köken üzerinden bağlanır. Android paketi gömülü veya daha önce kaydedilmiş bir sunucu adresi kullanır. Adres eksikse girişten önce sunucu kurulum ekranı açılır ve `/v1/health/ready` yanıtı kontrol edilir. [Adres seçimi](deployment.md#sunucu-adresi)

## Veri ve hata gösterimi

- **İlk açılış ve yenileme** Uygulamalar varsa son veriyi gösterir, arkadan yeniler. İlk veri alınamıyorsa hata durumu ve tekrar deneme eylemi görünür. Aynı GET isteğinin birden çok çağrısı birleştirilebilir. Varsayılan istek zaman aşımı 12 saniyedir.
- **Açma ve kilitleme** Kartta önce bekleyen işlem görünür. İstemci, API’nin verdiği komut kimliğiyle sonucu sorgular. Bekleyen kart filtreye geçici olarak uymasa bile görünür kalır. İşlem süresi dolar veya tahta komutu reddederse geri bildirim gösterilir.
- **Bağlantı kaybı** Sayfa içi bağlantı uyarısı yeniden deneme sunar. Yönetici, **Özet → Bağlantı ve sürüm teşhisi** bölümünden API, tahta sürümü ve ekran uygulama durumuna bakabilir.
- **USB yazımı** Android izin ve dosya yazım sonucunu köprüden alır. Tarayıcı veya paylaşım akışında kaydın tamamlandığını kullanıcı onaylar. Anahtar etkinleştirme kayıttan sonra yapılır.

[Komut sonuçları](api.md#komut-sonucunu-okuma) · [Belirtiye göre teşhis](troubleshooting.md)

## Ortak bileşenler

| Kaynak | Görev |
| --- | --- |
| [`shared/js/web-kit/api/`](../shared/js/web-kit/api/) | Sunucu adresi, oturum yenileme, istekler ve hata kodları |
| [`shared/js/web-kit/auth/`](../shared/js/web-kit/auth/) | Giriş, parola değiştirme ve hesap bileşenleri |
| [`shared/js/web-kit/boards/`](../shared/js/web-kit/boards/) | Tahta listesi, kart, filtre, komut ve boş durum |
| [`shared/js/web-kit/components/`](../shared/js/web-kit/components/) | Sekmeler, açılır alt sayfalar, formlar, listeler ve bildirimler |
| [`shared/js/web-kit/css/`](../shared/js/web-kit/css/) ve [`i18n/`](../shared/js/web-kit/i18n/) | Görsel değişkenler, bileşen stilleri ve Türkçe metinler |
| [Yönetici](../apps/admin-panel/src/), [öğretmen](../apps/teacher-panel/src/) ve [tahta](../apps/board/ui/) | Uygulamaya özel ekranlar ve akışlar |

## Yeni ekran eklemek

1. Ekran bileşenini ilgili uygulamada oluşturun. İki panelin kullanacağı bir davranış varsa mevcut ortak bileşenleri inceleyin.
2. Sekme için `createShell` yapılandırmasına `{ id, label, icon, render }` ekleyin. `context.go(id, params)` sekmeye gider. `context.fab({ label, onClick })` sağ alt eylemi, `context.onLeave(fn)` sekmeden ayrılma işlemini tanımlar. `render` fonksiyon döndürürse sekme kapanırken çağrılır ve yoklamayı durdurmak için kullanılabilir.
3. Dar ekran, alt güvenli alan, dokunma hedefleri ve geri tuşuyla alt sayfa kapatma davranışını doğrulayın. Anahtarlı listeleri kullanarak periyodik veri yenilemesinde etkileşimdeki satırın yerinde kalmasını sağlayın.
4. Bekleme, boş liste, bağlantı kesilmesi, yetki hatası ve başarılı işlem durumlarını deneyin. Vercel çıktısı panel veya ortak kit değişikliğinden etkileniyorsa `npm run build:web` çalıştırın. [Yerel geliştirme](development.md) · [Tarayıcı testleri](testing.md#yerelde-çalıştırma)
