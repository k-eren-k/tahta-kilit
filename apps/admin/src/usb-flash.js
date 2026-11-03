import { invoke } from '@tauri-apps/api/core';

const ANDROID =
  typeof window !== 'undefined' &&
  (window.__TAURI_INTERNALS__?.os === 'android' || /android/i.test(navigator.userAgent));

export async function isUsbFlashSupported() {
  if (!ANDROID) return false;
  try {
    await invoke('plugin:usbflash|list_devices');
    return true;
  } catch {
    return false;
  }
}

export async function listUsbDrives() {
  if (!ANDROID) return { granted: {}, pending: {} };
  return invoke('plugin:usbflash|list_devices');
}

export async function requestDrivePermission(deviceName) {
  const result = await invoke('plugin:usbflash|request_permission', { deviceName });
  return String(result.serial || '').trim();
}

export async function pickFlashFolder() {
  const result = await invoke('plugin:usbflash|pick_folder');
  return result.uri;
}

export async function writeKeyToFlash(uri, content) {
  await invoke('plugin:usbflash|write_key', { uri, content });
}