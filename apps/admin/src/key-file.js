import { h } from '@tahta/web-kit/dom.js';

function asFile(issued) {
  return new File([issued.token], issued.fileName, { type: 'text/plain' });
}

export function canShareKeyFile(issued) {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [asFile(issued)] });
  } catch {
    return false;
  }
}

export async function shareKeyFile(issued) {
  try {
    await navigator.share({ files: [asFile(issued)], title: issued.fileName });
    return true;
  } catch (error) {
    return Boolean(error) && error.name === 'AbortError';
  }
}

export function downloadKeyFile(issued) {
  const url = URL.createObjectURL(new Blob([issued.token], { type: 'application/octet-stream' }));
  const link = h('a', { href: url, download: issued.fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
