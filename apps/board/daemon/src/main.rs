#[cfg(unix)]
mod service;

#[cfg(unix)]
fn main() {
    service::run();
}

#[cfg(not(unix))]
fn main() {
    eprintln!("Bu servis yalnızca Linux içindir; Windows sürümünde servis arayüzün içinde çalışır.");
    std::process::exit(1);
}
