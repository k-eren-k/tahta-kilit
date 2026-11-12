use std::ptr::null;
use windows_sys::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
use windows_sys::Win32::System::Threading::CreateMutexW;
use windows_sys::Win32::System::Registry::{RegDeleteKeyValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ};

const SYSTEM_POLICY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System";
const EXPLORER_POLICY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer";
const SYSTEM_VALUES: [&str; 4] = ["DisableTaskMgr", "DisableLockWorkstation", "DisableChangePassword", "DisableRegistryTools"];
const EXPLORER_VALUES: [&str; 4] = ["NoWinKeys", "NoLogoff", "NoTrayContextMenu", "NoViewContextMenu"];

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

fn delete_registry_value(key: &str, name: &str) {
    let key = wide(key);
    let name = wide(name);
    unsafe {
        RegDeleteKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr());
    }
}

pub fn release_policies() {
    for name in SYSTEM_VALUES {
        delete_registry_value(SYSTEM_POLICY, name);
    }
    for name in EXPLORER_VALUES {
        delete_registry_value(EXPLORER_POLICY, name);
    }
}

pub fn prepare_uninstall() {
    release_policies();
    delete_registry_value("Software\\Microsoft\\Windows\\CurrentVersion\\Run", "SmartboardLock");
}

pub fn apply_policies() {
    let one: [u8; 4] = 1u32.to_le_bytes();
    for name in SYSTEM_VALUES {
        let key = wide(SYSTEM_POLICY);
        let value = wide(name);
        unsafe {
            RegSetKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), value.as_ptr(), REG_SZ, one.as_ptr() as *const _, 4);
        }
    }
    for name in EXPLORER_VALUES {
        let key = wide(EXPLORER_POLICY);
        let value = wide(name);
        unsafe {
            RegSetKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), value.as_ptr(), REG_SZ, one.as_ptr() as *const _, 4);
        }
    }
}

pub fn single_instance() -> bool {
    let name = wide("Global\\SmartboardLockBoard");
    unsafe {
        let handle = CreateMutexW(null(), 0, name.as_ptr());
        !handle.is_null() && GetLastError() != ERROR_ALREADY_EXISTS
    }
}

pub fn remove_legacy_autostart() {
    delete_registry_value(
        "Software\\Microsoft\\Windows\\CurrentVersion\\Run",
        "SmartboardLock",
    );
}
