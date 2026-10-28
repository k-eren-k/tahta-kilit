use std::path::PathBuf;

fn read_default() -> String {
    let from_env = std::env::var("TAHTA_API_URL").unwrap_or_default();
    if !from_env.trim().is_empty() {
        return from_env;
    }
    let manifest = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap_or_default());
    let file = manifest.join("../../../api-url.txt");
    println!("cargo:rerun-if-changed={}", file.display());
    std::fs::read_to_string(file)
        .map(|text| text.lines().next().unwrap_or("").to_string())
        .unwrap_or_default()
}

fn normalize(value: &str) -> String {
    let trimmed = value.trim().trim_end_matches('/');
    if trimmed.is_empty() || trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        return trimmed.to_string();
    }
    format!("https://{trimmed}")
}

fn main() {
    println!("cargo:rerun-if-env-changed=TAHTA_API_URL");
    println!("cargo:rustc-env=TAHTA_DEFAULT_API_URL={}", normalize(&read_default()));
}
