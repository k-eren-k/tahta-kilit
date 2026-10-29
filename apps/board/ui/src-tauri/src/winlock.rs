use std::ptr::{null, null_mut};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Once;
use windows_sys::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::Threading::CreateMutexW;
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::System::Registry::{RegDeleteKeyValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_DWORD, REG_SZ};
use windows_sys::Win32::UI::WindowsAndMessaging::{CallNextHookEx, GetMessageW, SetWindowsHookExW, MSG, WH_KEYBOARD_LL};

static KEYS_BLOCKED: AtomicBool = AtomicBool::new(true);
static HOOK_STARTED: Once = Once::new();

const SYSTEM_POLICY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System";
const EXPLORER_POLICY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer";
const SYSTEM_VALUES: [&str; 4] = ["DisableTaskMgr", "DisableLockWorkstation", "DisableChangePassword", "DisableRegistryTools"];
const EXPLORER_VALUES: [&str; 4] = ["NoWinKeys", "NoLogoff", "NoTrayContextMenu", "NoViewContextMenu"];

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

unsafe extern "system" fn keyboard_hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && KEYS_BLOCKED.load(Ordering::SeqCst) {
        return 1;
    }
    CallNextHookEx(null_mut(), code, wparam, lparam)
}

fn run_hook_thread() {
    std::thread::spawn(|| unsafe {
        let module = GetModuleHandleW(null());
        let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_hook), module, 0);
        if hook.is_null() {
            return;
        }
        let mut message: MSG = std::mem::zeroed();
        while GetMessageW(&mut message, null_mut(), 0, 0) > 0 {}
    });
}

fn write_policy(key: &str, name: &str, enabled: bool) {
    let key = wide(key);
    let name = wide(name);
    unsafe {
        if enabled {
            let value: u32 = 1;
            RegSetKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr(), REG_DWORD, &value as *const u32 as *const _, 4);
        } else {
            RegDeleteKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr());
        }
    }
}

fn apply_policies(enabled: bool) {
    for name in SYSTEM_VALUES {
        write_policy(SYSTEM_POLICY, name, enabled);
    }
    for name in EXPLORER_VALUES {
        write_policy(EXPLORER_POLICY, name, enabled);
    }
}

pub fn single_instance() -> bool {
    let name = wide("Global\\TahtaKilitBoard");
    unsafe {
        let handle = CreateMutexW(null(), 0, name.as_ptr());
        !handle.is_null() && GetLastError() != ERROR_ALREADY_EXISTS
    }
}

pub fn register_autostart() {
    let Ok(path) = std::env::current_exe() else {
        return;
    };
    let value = wide(&format!("\"{}\"", path.display()));
    let key = wide("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    let name = wide("TahtaKilit");
    unsafe {
        RegSetKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr(), REG_SZ, value.as_ptr() as *const _, (value.len() * 2) as u32);
    }
}

pub fn engage() {
    HOOK_STARTED.call_once(run_hook_thread);
    KEYS_BLOCKED.store(true, Ordering::SeqCst);
    apply_policies(true);
}

pub fn keys_free() {
    KEYS_BLOCKED.store(false, Ordering::SeqCst);
}

pub fn release_all() {
    KEYS_BLOCKED.store(false, Ordering::SeqCst);
    apply_policies(false);
}
