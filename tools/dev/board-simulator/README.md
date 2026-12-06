# Tahta simülatörü

JavaScript ile yazılmış simülatör, bir tahtanın yerel sunucuyla eşleşmesini, komut sorgulamasını ve kilit durumunu değiştirmesini denemeye yarar. Kilit ekranını tarayıcıda sunar. Demo, API testleri ve tarayıcı testleri bu parçaları kullanarak gerçek tahta gerektirmeyen senaryolar kurar.

- `main.js` simülatörü başlatır, `daemon.js` tahta durumunu ve arka plan döngülerini yürütür.
- `pairing-flow.js`, `poll-flow.js` ve `command-flow.js` eşleşme, komut sorgulama ve komut uygulama akışlarını içerir.
- `ui-server.js` ekranı, ekranın okuduğu `/state` yanıtını ve tuş takımının kullandığı `/code` yolunu sunar.
- `usb-flow.js` simülatörün USB anahtarı değerlendirmesini yürütür.

Yerel API açıkken proje kökünden `node tools/dev/board-simulator/main.js` komutunu çalıştırabilirsiniz. Varsayılan API adresi `http://localhost:3000`, ekran adresi `http://127.0.0.1:8787` ve yerel veri dizini `data-board/` olur. Gerekirse bu değerleri `API_URL`, `UI_PORT` ve `DATA_DIR` ortam değişkenleriyle değiştirebilirsiniz. Gerçek tahta istemcisi için [uygulama belgesine](../../../apps/board/README.md) bakın.
