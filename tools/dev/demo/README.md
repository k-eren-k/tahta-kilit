# Yerel geliştirme demosu

Demo, TahtaKilit’in yönetici ve öğretmen panellerini hazır sınıflar, öğretmenler ve simüle edilmiş tahtalarla açar. Arayüz üzerinde çalışırken eşleşme, kilit komutu ve USB senaryolarını örnek verilerle görebilirsiniz. Vite, kaynak değişikliklerini geliştirme sırasında tarayıcıya yansıtır.

| Dosya | Görevi |
| --- | --- |
| `index.js` | Yerel API’yi ve iki paneli başlatma, örnek senaryoları hazırlama |
| `fixtures.js` | Demo hesapları, sınıflar ve yerel portlar |
| `boards.js` | [Tahta simülatörleri](../board-simulator/README.md) ve örnek USB davranışı |
| `client.js` ve `servers.js` | Demo API istemcisi ve HTTP yardımcıları |

Proje kökünden `npm run demo` çalıştırın. Yönetici paneli `http://localhost:5001`, öğretmen paneli `http://localhost:5002` adresinde açılır. Yerel API `3000` portunu kullanır. Demo giriş bilgileri terminalde gösterilir ve [`fixtures.js`](fixtures.js) dosyasında tanımlıdır.
