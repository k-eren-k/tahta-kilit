import { T } from '@tahta/web-kit/tr.js';
import { dialog, h, toast } from '@tahta/web-kit/dom.js';
import { isNativeApp } from '@tahta/web-kit/server.js';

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
  const plugin = await import('@tauri-apps/plugin-barcode-scanner');
  let permission = await plugin.checkPermissions();
  if (permission !== 'granted') permission = await plugin.requestPermissions();
  if (permission !== 'granted') {
    toast(T.cameraDenied, 'error');
    return null;
  }
  document.documentElement.classList.add('scanning');
  const cancel = h('button', { class: 'button', onClick: () => plugin.cancel() }, T.closeCamera);
  const overlay = h('div', { class: 'scan-overlay' }, h('p', {}, T.scanning), cancel);
  document.body.append(overlay);
  try {
    const result = await plugin.scan({ windowed: true, formats: [plugin.Format.QRCode] });
    return extractCode(result.content);
  } catch {
    return null;
  } finally {
    overlay.remove();
    document.documentElement.classList.remove('scanning');
  }
}

async function scanBrowser() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch {
    toast(T.cameraDenied, 'error');
    return null;
  }
  return new Promise((resolve) => {
    const video = h('video', { class: 'video', autoplay: true, playsinline: true, muted: true });
    video.srcObject = stream;
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    let active = true;
    const close = h('button', { class: 'button', onClick: () => finish(null) }, T.closeCamera);
    const node = dialog(T.scanQr, h('div', { class: 'stack' }, video, h('p', { class: 'muted' }, T.scanning)), [close]);
    node.addEventListener('close', () => finish(null));

    function finish(code) {
      if (!active) return;
      active = false;
      stream.getTracks().forEach((track) => track.stop());
      if (node.open) node.close();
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
