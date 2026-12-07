# Tarayıcı testleri

Playwright testleri, kullanıcının TahtaKilit ekranlarında karşılaştığı akışları Chromium üzerinde doğrular. Testler yerel bir API ve kontrollü tahta durumları kullanır. Böylece eşleşme ve bağlantı kesintisi gibi durumlar tekrar edilebilir.

## Senaryolar

| Dosya | Kapsam |
| --- | --- |
| `board-screen.spec.js` | Tahta ekranında QR ve eşleşme kodu, tuş takımı, çevrimdışı görünüm, bağlantının dönmesi ve yeniden kilitlenme |
| `reliability.spec.js` | Öğretmen komutunun tahta onayı, HTML geçit yanıtı, Android USB izin hatasının web arayüzünde gösterilmesi, yönetici teşhisi ve tahta ekleme ile kaldırma |

Proje kökünden çalıştırın.

```bash
npm ci
npm run build:web
npx playwright install chromium
npx playwright test tests/browser --workers=1
```

Kurulmuş EXE ve DEB paketlerinin gerçek pencere davranışı [CI betikleriyle](../../scripts/ci/) ayrıca doğrulanır. Diğer test türleri için [test dizinini](../README.md) inceleyin.
