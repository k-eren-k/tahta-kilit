use serde::Serialize;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::Runtime;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UsbDeviceInfo {
    pub name: String,
    pub serial: String,
    pub manufacturer: String,
    pub product: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderPicked {
    pub uri: String,
}

#[tauri::command]
fn list_devices() -> Result<Vec<UsbDeviceInfo>, String> {
    Ok(Vec::new())
}

#[tauri::command]
fn request_permission(_device_name: String) -> Result<bool, String> {
    Ok(false)
}

#[tauri::command]
fn pick_folder() -> Result<FolderPicked, String> {
    Err("android disinda desteklenmiyor".into())
}

#[tauri::command]
fn write_key(_uri: String, _content: String) -> Result<bool, String> {
    Ok(false)
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("usbflash")
        .invoke_handler(tauri::generate_handler![list_devices, request_permission, pick_folder, write_key])
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            tauri::plugin::register_android_plugin!(app, api, "com.tahtakilit.usbflash", "UsbFlashPlugin")?;
            Ok(())
        })
        .build()
}