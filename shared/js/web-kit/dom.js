const PROPERTY_NAMES = new Set(['value', 'checked', 'disabled', 'selected']);

export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props || {})) {
    if (name === 'class') node.className = value;
    else if (name.startsWith('on')) {
      if (typeof value === 'function') node.addEventListener(name.slice(2).toLowerCase(), value);
    }
    else if (PROPERTY_NAMES.has(name)) node[name] = value;
    else if (value !== false && value !== null && value !== undefined) node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function mount(root, ...nodes) {
  root.replaceChildren(...nodes);
}

export function vibrate(milliseconds = 12) {
  try {
    if (navigator.vibrate) navigator.vibrate(milliseconds);
  } catch {
    return;
  }
}

export function setBusy(button, busy) {
  button.disabled = busy;
  button.classList.toggle('is-busy', busy);
  const spinner = button.querySelector(':scope > .spinner');
  if (busy && !spinner) button.prepend(h('span', { class: 'spinner', 'aria-hidden': 'true' }));
  if (!busy && spinner) spinner.remove();
}

export async function guarded(button, task) {
  if (button.classList.contains('is-busy')) return undefined;
  setBusy(button, true);
  try {
    return await task();
  } finally {
    setBusy(button, false);
  }
}

export function formatTime(milliseconds) {
  return milliseconds ? new Date(milliseconds).toLocaleString('tr-TR') : '-';
}
