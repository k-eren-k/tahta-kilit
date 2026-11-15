import { h, vibrate } from '@tahta/web-kit/dom.js';
import { interceptBack, popEntry, pushEntry } from '@tahta/web-kit/history-stack.js';
import { isNativeApp } from '@tahta/web-kit/server.js';
import { openSheet } from '@tahta/web-kit/sheet.js';
import { toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { decodeQrImage } from './qr-decode.js';

const SCAN_INTERVAL_MS = 180;
const MAX_FRAME_DIM = 360;
const PHOTO_DIMS = [360, 640];
const CODE_PATTERN = /tahtakilit:\s*(\d{6})/i;
const DIGITS_PATTERN = /^\s*(\d{6})\s*$/;
const MOBILE_AGENT = /android|iphone|ipad/i;

function nativeScanAvailable() {
  return isNativeApp() && MOBILE_AGENT.test(navigator.userAgent);
}

function browserScanAvailable() {
  return typeof window !== 'undefined' && Boolean((navigator.mediaDevices && navigator.mediaDevices.getUserMedia) || typeof document !== 'undefined');
}

export function scanSupported() {
  return nativeScanAvailable() || browserScanAvailable();
}

export function extractCode(text) {
  const source = String(text || '');
  const prefixed = CODE_PATTERN.exec(source);
  if (prefixed) return prefixed[1];
  const digits = DIGITS_PATTERN.exec(source);
  return digits ? digits[1] : null;
}

function createDetector() {
  try {
    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      return new window.BarcodeDetector({ formats: ['qr_code'] });
    }
  } catch {
    return null;
  }
  return null;
}

export function decodeCanvas(canvas, ctx, source, sourceWidth, sourceHeight, maxDim = MAX_FRAME_DIM) {
  if (!ctx || !sourceWidth || !sourceHeight) return null;
  const scale = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  ctx.drawImage(source, 0, 0, width, height);
  return decodeQrImage(ctx.getImageData(0, 0, width, height));
}

function loadBitmapFallback(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => {} });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image_load_failed'));
    };
    image.src = url;
  });
}

async function openImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      return loadBitmapFallback(file);
    }
  }
  return loadBitmapFallback(file);
}

export async function scanFromPhotoFile(file) {
  if (!file) return null;
  let loaded;
  try {
    loaded = await openImageSource(file);
    const detector = createDetector();
    if (detector) {
      try {
        const found = await detector.detect(loaded.source);
        const code = found.map((item) => extractCode(item.rawValue)).find(Boolean);
        if (code) return code;
      } catch {}
    }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    for (const maxDim of PHOTO_DIMS) {
      const decoded = decodeCanvas(canvas, ctx, loaded.source, loaded.width, loaded.height, maxDim);
      const code = extractCode(decoded);
      if (code) return code;
    }
    return null;
  } catch {
    return null;
  } finally {
    loaded?.close();
  }
}

function pickPhotoCode() {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
    let settled = false;
    function finish(result) {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', onFocus);
      input.remove();
      resolve(result);
    }
    function onFocus() {
      setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) finish(undefined);
      }, 350);
    }
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return finish(undefined);
      const code = await scanFromPhotoFile(file);
      finish(code);
    });
    input.addEventListener('cancel', () => finish(undefined));
    window.addEventListener('focus', onFocus);
    document.body.append(input);
    input.click();
  });
}

async function openCameraStream() {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') return null;
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } } });
  } catch {
    try {
      return await navigator.mediaDevices.getUserMedia({ video: true });
    } catch {
      return null;
    }
  }
}

async function scanNative() {
  let overlay;
  let plugin;
  let cancelled = false;
  let cancelledByBack = false;
  let fallbackToBrowser = false;
  let scanned = null;
  pushEntry();
  const unhookBack = interceptBack(() => {
    cancelled = true;
    cancelledByBack = true;
    plugin?.cancel().catch(() => {});
  });
  try {
    plugin = await import('@tauri-apps/plugin-barcode-scanner');
    let permission = await plugin.checkPermissions();
    if (permission !== 'granted') permission = await plugin.requestPermissions();
    if (permission !== 'granted') {
      toast(A.cameraDenied, 'error');
    } else {
      document.documentElement.classList.add('scanning');
      const cancel = h('button', {
        type: 'button',
        class: 'btn',
        onClick: async () => {
          cancelled = true;
          try {
            await plugin.cancel();
          } catch {}
        },
      }, A.closeCamera);
      overlay = h('div', { class: 'scan-overlay' }, h('p', {}, A.scanning), h('div', { class: 'scan-frame' }), cancel);
      document.body.append(overlay);
      const result = await plugin.scan({ windowed: true, formats: [plugin.Format?.QRCode || 'QR_CODE'] });
      if (!cancelled) {
        const code = extractCode(result && result.content);
        if (!code) {
          toast(A.qrInvalid, 'error');
        } else {
          vibrate(20);
          scanned = code;
        }
      }
    }
  } catch (error) {
    const message = String(error?.message || error).toLowerCase();
    if (!cancelled && !message.includes('cancel')) {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) fallbackToBrowser = true;
      else toast(A.cameraDenied, 'error');
    }
  } finally {
    unhookBack();
    if (!cancelledByBack) popEntry();
    overlay?.remove();
    document.documentElement.classList.remove('scanning');
  }
  if (fallbackToBrowser) return scanBrowser();
  return scanned;
}

async function scanBrowser() {
  const stream = await openCameraStream();
  return new Promise((resolve) => {
    let active = true;
    let timer = null;
    let picking = false;

    async function handlePickPhoto() {
      if (!active || picking) return;
      picking = true;
      const code = await pickPhotoCode();
      picking = false;
      if (!active) return;
      if (code) {
        vibrate(20);
        finish(code);
      } else if (code === null) {
        toast(A.qrInvalid, 'error');
      }
    }

    const photoButton = h('button', { type: 'button', class: stream ? 'btn' : 'btn btn-primary btn-block', onClick: handlePickPhoto }, A.scanPhoto);
    const body = stream
      ? (() => {
          const video = h('video', { class: 'video', autoplay: true, playsinline: true });
          video.muted = true;
          video.srcObject = stream;
          video.play().catch(() => null);
          const preview = h('div', { class: 'video-wrap' }, video, h('div', { class: 'video-guide' }));
          return h('div', { class: 'stack' }, preview, h('p', { class: 'muted' }, A.scanning));
        })()
      : h('div', { class: 'stack' }, h('p', { class: 'muted' }, A.cameraDenied), photoButton);

    const footer = stream
      ? [h('button', { type: 'button', class: 'btn', onClick: () => finish(null) }, T.cancel), photoButton]
      : [h('button', { type: 'button', class: 'btn', onClick: () => finish(null) }, T.cancel)];

    const handle = openSheet({
      title: A.scanQr,
      body,
      footer,
      onClose: () => finish(null),
    });

    function finish(code) {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach((track) => track.stop());
      handle.close();
      resolve(code);
    }

    if (stream) {
      const video = body.querySelector('video');
      const detector = createDetector();
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      async function look() {
        if (!active) return;
        if (video && video.readyState >= 2 && video.videoWidth > 0) {
          try {
            let code = null;
            if (detector) {
              const found = await detector.detect(video).catch(() => []);
              code = found.map((item) => extractCode(item.rawValue)).find(Boolean) || null;
            }
            if (!code) {
              code = extractCode(decodeCanvas(canvas, ctx, video, video.videoWidth, video.videoHeight));
            }
            if (code) {
              vibrate(20);
              return finish(code);
            }
          } catch {}
        }
        if (active) timer = setTimeout(look, SCAN_INTERVAL_MS);
      }

      look();
    }
  });
}

export function scanPairingCode() {
  return nativeScanAvailable() ? scanNative() : scanBrowser();
}
