import { h } from '@tahta/web-kit/dom.js';
import { isNativeApp } from '@tahta/web-kit/server.js';
import { openSheet } from '@tahta/web-kit/sheet.js';
import { toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';

const SCAN_INTERVAL_MS = 300;
const CODE_PATTERN = /tahtakilit:(\d{6})/;
const MOBILE_AGENT = /android|iphone|ipad/i;

function nativeScanAvailable() {
  return isNativeApp() && MOBILE_AGENT.test(navigator.userAgent);
}

function browserScanAvailable() {
  return 'BarcodeDetector' in window && Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

export function scanSupported() {
  return nativeScanAvailable() || browserScanAvailable();
}

export function extractCode(text) {
  const match = CODE_PATTERN.exec(String(text || ''));
  return match ? match[1] : null;
}

async function scanNative() {
  let overlay;
  try {
    const plugin = await import('@tauri-apps/plugin-barcode-scanner');
    let permission = await plugin.checkPermissions();
    if (permission !== 'granted') permission = await plugin.requestPermissions();
    if (permission !== 'granted') {
      toast(A.cameraDenied, 'error');
      return null;
    }

    document.documentElement.classList.add('scanning');
    const cancel = h('button', {
      type: 'button',
      class: 'btn',
      onClick: async () => {
        try {
          await plugin.cancel();
        } catch {
          toast(A.cameraDenied, 'error');
        }
      },
    }, A.closeCamera);
    overlay = h('div', { class: 'scan-overlay' }, h('p', {}, A.scanning), h('div', { class: 'scan-frame' }), cancel);
    document.body.append(overlay);
    const result = await plugin.scan({ windowed: true, formats: [plugin.Format.QRCode] });
    return extractCode(result.content);
  } catch (error) {
    if (!String(error?.message || error).toLowerCase().includes('cancel')) toast(A.cameraDenied, 'error');
    return null;
  } finally {
    overlay?.remove();
    document.documentElement.classList.remove('scanning');
  }
}

async function scanBrowser() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch {
    toast(A.cameraDenied, 'error');
    return null;
  }
  return new Promise((resolve) => {
    const video = h('video', { class: 'video', autoplay: true, playsinline: true });
    video.muted = true;
    video.srcObject = stream;
    video.play().catch(() => null);
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    let active = true;
    const handle = openSheet({
      title: A.scanQr,
      body: h('div', { class: 'stack' }, video, h('p', { class: 'muted' }, A.scanning)),
      footer: [h('button', { type: 'button', class: 'btn', onClick: () => finish(null) }, T.cancel)],
      onClose: () => finish(null),
    });

    function finish(code) {
      if (!active) return;
      active = false;
      stream.getTracks().forEach((track) => track.stop());
      handle.close();
      resolve(code);
    }

    async function look() {
      if (!active) return;
      const found = await detector.detect(video).catch(() => []);
      const code = found.map((item) => extractCode(item.rawValue)).find(Boolean);
      if (code) return finish(code);
      setTimeout(look, SCAN_INTERVAL_MS);
    }

    look();
  });
}

export function scanPairingCode() {
  return nativeScanAvailable() ? scanNative() : scanBrowser();
}
