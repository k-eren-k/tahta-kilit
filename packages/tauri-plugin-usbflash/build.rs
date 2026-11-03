const COMMANDS: &[&str] = &["list_devices", "request_permission", "pick_folder", "write_key"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
