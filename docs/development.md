# Yerel geliştirme

Proje kökü, `package.json` ve `Cargo.toml` dosyalarının bulunduğu dizindir. Node.js 22 veya daha yeni bir sürümle npm bağımlılıklarını kurun. Tahta çekirdeği için kararlı Rust araç zinciri, yerel Tauri derlemesi için hedef işletim sisteminin ek paketleri gerekir. [Tauri önkoşulları](https://v2.tauri.app/start/prerequisites/)

```bash
npm ci
```

## Panel ve API geliştirme

Ekran çalışmaları için örnek sınıfları ve hesapları içeren demoyu başlatın.

```bash
npm run demo
```

Yönetici paneli `http://localhost:5001`, öğretmen paneli `http://localhost:5002` adresinde açılır. Demo API’si `3000` portundadır. Giriş bilgileri terminalde görünür. Paneller Vite ile çalıştığı için kaynak değişiklikleri yeniden yayın yapmadan tarayıcıda denenebilir. [Demo kaynakları](../tools/dev/demo/README.md)

Sadece API geliştirmek için `npm start` çalıştırın. Varsayılan adres `http://127.0.0.1:3000` olur. `MONGODB_URI` verilmezse API geliştirme deposunu kullanır. `DATA_FILE` tanımlanırsa yerel veriler belirtilen dosyaya yazılabilir. `ADMIN_PASS` boş bırakıldığında ilk kurulumda üretilen geçici parola konsola yazılır. [API uygulaması](../apps/api/README.md)

`.env.example` örnek değişkenleri gösterir. `npm start` kabuğun ortam değişkenlerini kullanır. Dosyadaki değerleri kullanmak için kabuğa aktarın. Başka bir port veya yerel parola kullanacaksanız değerleri çalıştırdığınız kabuğa aktarın. Örneğin Bash veya Zsh altında şu komutla ayrı bir port kullanabilirsiniz.

```bash
PORT=3001 npm start
```

## Tahta ekranını geliştirme

Ekran, tuş takımı ve eşleşme görünümü için tarayıcıdaki [tahta simülatörü](../tools/dev/board-simulator/README.md) hızlı bir başlangıç sağlar. Önce yerel API’yi başlatın, sonra simülatörü ayrı bir terminalde açın.

```bash
node tools/dev/board-simulator/main.js
```

Varsayılan ekran adresi `http://127.0.0.1:8787` olur. Eşleşme için yönetici panelinden ekrandaki kodu girin. Gerçek Rust servisinin ve pencere davranışının doğrulanacağı değişikliklerde [kurulu paket testlerini](testing.md#kurulu-paket-ve-kesinti-testleri) de kullanın.

### Linux üzerinde Rust servisi ve ekran

Yerel API çalışırken proje kökünde aşağıdaki komutları çalıştırın. Geliştirme veri dizini ve soket kullanıcınız tarafından yazılabilir. Ayrı bir terminalde, aynı proje kökünden aynı soket yoluyla ekranı başlatın.

```bash
mkdir -p ./data-board
API_URL=http://127.0.0.1:3000 DATA_DIR="$PWD/data-board" SOCKET_PATH="$PWD/data-board/ui.sock" cargo run --locked -p tahta-kilit-daemon
```

```bash
export SOCKET_PATH="$PWD/data-board/ui.sock"
cd apps/board/ui
npx tauri dev
```

Windows’ta yerel ekranı denemek için ayrı servis yerine `apps/board/ui` dizininde `npx tauri dev --features embedded` kullanılır. Yerel API’ye bağlanmak için çalıştırmadan önce PowerShell’de `$env:API_URL = 'http://127.0.0.1:3000'` tanımlayın. İki platformda da Tauri’nin yerel derleme önkoşulları gerekir.

## Bir değişikliği nereye yapmalı?

| Değişiklik | Başlangıç noktası |
| --- | --- |
| Yönetici veya öğretmen ekranı | [Yönetici](../apps/admin-panel/README.md) veya [öğretmen](../apps/teacher-panel/README.md) uygulamasının `src/` dizini |
| İki paneli de etkileyen kart, form, hata bildirimi veya oturum davranışı | [Ortak web kiti](../shared/js/web-kit/README.md) |
| API isteği, iş kuralı veya veri depolama davranışı | [API kaynak haritası](README.md#kaynak-haritası) |
| Kilit, USB veya tahta güncellemesi | [Tahta çekirdeği ve ekranı](../apps/board/README.md) |
| İmzalı veri veya ortak protokol | [JavaScript protokolü](../shared/js/protocol/README.md) ve [Rust protokolü](../shared/rust/common/README.md) |
| Vercel dağıtımı, APK veya GitHub iş akışı | [Dağıtım araçları](../tools/deploy/README.md) ve [derleme belgesi](build.md) |

## Üretilen dosyalar

| Kaynak değişikliği | Çalıştırılacak komut | Çıktı |
| --- | --- | --- |
| Sunucu kodu | `npm run bundle -w @tahta/api` | `apps/api/api/index.js` |
| Yönetici, öğretmen veya ortak web kodu | `npm run build:web` | Panel derlemeleri ve Vercel’in `apps/api/public/idare/` ile `ogretmen/` dizinleri |
| Tahta ekranı | `npm run build -w @tahta/board-ui` | `apps/board/ui/dist/` |

Depoda tutulan Vercel çıktıları kaynak değişikliğiyle aynı commit’te güncellenir. Tahta için kurulum paketi gerekiyorsa [Pardus ve Windows derleme adımlarına](build.md#yerel-derleme) bakın.

## Teslim öncesi

1. Değişiklikten önce bileşenin README’sini ve ilgili rehberleri okuyun. [Depo çalışma kuralları](../AGENTS.md)
2. Kaynak değişikliğine uygun [testleri](testing.md#yerelde-çalıştırma) çalıştırın ve etkilenen çıktıları üretin.
3. Dosya yollarını, komutları ve davranış açıklamalarını ilgili README’lere ve `docs/` belgelerine işleyin.
