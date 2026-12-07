import { h } from './dom.js';

function legacyCopy(text) {
  const area = h('textarea', { readonly: true, style: 'position:fixed;top:0;left:0;opacity:0' });
  area.value = text;
  document.body.append(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  area.remove();
  return copied;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return legacyCopy(text);
  }
}
