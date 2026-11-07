let counter = 0;
const waiting = new Map();

window.__tahtaKeyFile = (id, body) => {
  const resolve = waiting.get(id);
  if (!resolve) return;
  waiting.delete(id);
  resolve(body);
};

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

function saveWithAndroid(issued) {
  const id = `f${++counter}`;
  return new Promise((resolve, reject) => {
    waiting.set(id, (body) => {
      if (body.ok) resolve(true);
      else if (body.cancelled) resolve(false);
      else reject(new Error(body.error || 'File save failed'));
    });
    try {
      window.TahtaKeyFile.save(id, issued.fileName, issued.token);
    } catch (error) {
      waiting.delete(id);
      reject(error);
    }
  });
}

export function downloadKeyFile(issued) {
  if (typeof window.TahtaKeyFile === 'object' && window.TahtaKeyFile !== null) return saveWithAndroid(issued);
  const url = URL.createObjectURL(new Blob([issued.token], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = issued.fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return Promise.resolve(true);
}
