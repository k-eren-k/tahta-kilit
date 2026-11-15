use std::ptr::null;
use std::sync::atomic::{AtomicBool, Ordering};
use windows_sys::Win32::Foundation::{GetLastError, LocalFree, ERROR_ALREADY_EXISTS, HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::Security::Authorization::{
    ConvertStringSecurityDescriptorToSecurityDescriptorW, SetSecurityInfo, SDDL_REVISION_1, SE_KERNEL_OBJECT,
};
use windows_sys::Win32::Security::{GetSecurityDescriptorDacl, ACL, DACL_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR};
use windows_sys::Win32::System::Registry::{RegDeleteKeyValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_DWORD};
use windows_sys::Win32::System::Threading::{CreateMutexW, GetCurrentProcess};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, VK_APPS, VK_CONTROL, VK_ESCAPE, VK_F4, VK_LWIN, VK_MENU, VK_RWIN, VK_SLEEP, VK_SNAPSHOT,
    VK_SPACE, VK_TAB,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetMessageW, SetPropW, SetWindowsHookExW, TranslateMessage, KBDLLHOOKSTRUCT,
    LLKHF_ALTDOWN, MSG, WH_KEYBOARD_LL, WM_KEYDOWN, WM_SYSKEYDOWN,
};

const SYSTEM_POLICY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System";
const EXPLORER_POLICY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer";
const EDGE_POLICY: &str = "Software\\Policies\\Microsoft\\Windows\\EdgeUI";
const SYSTEM_VALUES: [&str; 4] = ["DisableTaskMgr", "DisableLockWorkstation", "DisableChangePassword", "DisableRegistryTools"];
const EXPLORER_VALUES: [&str; 5] = ["NoWinKeys", "NoLogoff", "NoTrayContextMenu", "NoViewContextMenu", "NoClose"];

static HOOK_ACTIVE: AtomicBool = AtomicBool::new(false);
static HOOK_STARTED: AtomicBool = AtomicBool::new(false);

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

fn set_registry_dword(key: &str, name: &str, value: u32) {
    let key = wide(key);
    let name = wide(name);
    unsafe {
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            key.as_ptr(),
            name.as_ptr(),
            REG_DWORD,
            &value as *const u32 as *const _,
            std::mem::size_of::<u32>() as u32,
        );
    }
}

fn delete_registry_value(key: &str, name: &str) {
    let key = wide(key);
    let name = wide(name);
    unsafe {
        RegDeleteKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr());
    }
}

unsafe extern "system" fn keyboard_hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && HOOK_ACTIVE.load(Ordering::SeqCst) {
        let msg = wparam as u32;
        if msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN {
            let kb = &*(lparam as *const KBDLLHOOKSTRUCT);
            let vk = kb.vkCode as u16;
            let alt = (kb.flags & LLKHF_ALTDOWN) != 0 || (GetAsyncKeyState(VK_MENU as i32) as u16 & 0x8000) != 0;
            let ctrl = (GetAsyncKeyState(VK_CONTROL as i32) as u16 & 0x8000) != 0;
            let block = matches!(vk, VK_LWIN | VK_RWIN | VK_APPS | VK_SLEEP | VK_SNAPSHOT)
                || (vk == VK_TAB && (alt || ctrl))
                || (vk == VK_ESCAPE && (alt || ctrl))
                || (vk == VK_F4 && alt)
                || (vk == VK_SPACE && alt);
            if block {
                return 1;
            }
        }
    }
    CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
}

pub fn ensure_keyboard_hook() {
    HOOK_ACTIVE.store(true, Ordering::SeqCst);
    if HOOK_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    std::thread::spawn(|| unsafe {
        let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_hook), std::ptr::null_mut(), 0);
        if hook.is_null() {
            return;
        }
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
}

pub fn disable_edge_gesture(hwnd: HWND) {
    if hwnd.is_null() {
        return;
    }
    let prop = wide("Microsoft.Windows.EdgeGesture.DisableTouchWhenFullscreen");
    unsafe {
        SetPropW(hwnd, prop.as_ptr(), 1usize as _);
    }
}

pub fn enforce_policies(hwnd: HWND) {
    ensure_keyboard_hook();
    disable_edge_gesture(hwnd);
    for name in SYSTEM_VALUES {
        set_registry_dword(SYSTEM_POLICY, name, 1);
    }
    for name in EXPLORER_VALUES {
        set_registry_dword(EXPLORER_POLICY, name, 1);
    }
    set_registry_dword(EDGE_POLICY, "AllowEdgeSwipe", 0);
}

pub fn release_policies() {
    HOOK_ACTIVE.store(false, Ordering::SeqCst);
    for name in SYSTEM_VALUES {
        delete_registry_value(SYSTEM_POLICY, name);
    }
    for name in EXPLORER_VALUES {
        delete_registry_value(EXPLORER_POLICY, name);
    }
    delete_registry_value(EDGE_POLICY, "AllowEdgeSwipe");
}

pub fn protect_process() {
    let sddl = wide("D:(D;;0x0801;;;WD)(A;;GA;;;SY)(A;;0x00101400;;;WD)");
    let mut sd: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
    unsafe {
        if ConvertStringSecurityDescriptorToSecurityDescriptorW(
            sddl.as_ptr(),
            SDDL_REVISION_1,
            &mut sd,
            std::ptr::null_mut(),
        ) == 0
        {
            return;
        }
        let mut present = 0;
        let mut defaulted = 0;
        let mut dacl: *mut ACL = std::ptr::null_mut();
        if GetSecurityDescriptorDacl(sd, &mut present, &mut dacl, &mut defaulted) != 0 && !dacl.is_null() {
            SetSecurityInfo(
                GetCurrentProcess(),
                SE_KERNEL_OBJECT,
                DACL_SECURITY_INFORMATION,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                dacl,
                std::ptr::null_mut(),
            );
        }
        LocalFree(sd as _);
    }
}

pub fn prepare_uninstall() {
    release_policies();
    delete_registry_value("Software\\Microsoft\\Windows\\CurrentVersion\\Run", "SmartboardLock");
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
