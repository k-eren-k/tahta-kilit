# Çalıştırma betikleri

Bu dizin Windows kullanıcısının başlattığı kurulum ve derleme işlemleriyle GitHub Actions’ın çalıştırdığı paketleme betiklerini bir arada tutar. Windows başlatıcıları çalışma dizini olarak proje kökünü kullanır. Aşağıdaki işlemlerden hangisini çalıştıracağınız kurulum veya derleme amacınıza bağlıdır.

| Betik | Ne zaman kullanılır? |
| --- | --- |
| `kur.bat` | İlk kurulumda Vercel sunucusunu hazırlamak, API adresini kaydetmek ve GitHub derlemesini başlatmak için |
| `guncelle.bat` | Daha önce kurulmuş Vercel projesini ve paketleri yeni kaynaklarla güncellemek için |
| `derle.bat` | Windows tahta EXE’sini yerelde derleyip `cikti-pc/` klasörüne koymak için |
| `yayinla.bat` | Kaynakları commit edip GitHub’daki `main` dalına göndermek, derlemeyi beklemek ve Actions dosyalarını `cikti/` klasörüne indirmek için |

- Android köprülerinin hazırlanması ve APK imzalama. [Android betikleri](android/README.md)
- Kurulu Windows ve Pardus paketlerinin ve MongoDB toparlanmasının doğrulanması. [CI betikleri](ci/README.md)

`kur.bat` ve `guncelle.bat` sunucu dağıtımının ardından `yayinla.bat` çağırır. Sadece yerelde Windows EXE üretmek için `derle.bat` kullanılır. İlk kurulum için [Windows kurulum rehberini](../docs/kurulum.md), GitHub Releases bölümüne paket yükleme için [yayın adımlarını](../docs/deployment.md#github-release) izleyin.
