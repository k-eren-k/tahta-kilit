use std::process::Command;

#[cfg(unix)]
const SCRIPT: &str = "sleep 2; pkg=$(dpkg -S /usr/lib/tahtakilit/tahtakilit-daemon | cut -d: -f1 | head -n1); systemctl disable --now tahtakilit-ui.service tahtakilit-daemon.service; [ -n \"$pkg\" ] && dpkg --purge \"$pkg\"; rm -rf /var/lib/tahtakilit";

#[cfg(unix)]
pub fn schedule() {
    let started = Command::new("systemd-run").args(["--no-block", "--unit=tahtakilit-remove", "sh", "-c", SCRIPT]).status();
    if started.map(|status| !status.success()).unwrap_or(true) {
        let _ = Command::new("setsid").args(["sh", "-c", SCRIPT]).spawn();
    }
}

#[cfg(windows)]
pub fn schedule() {
    let Ok(path) = std::env::current_exe() else {
        return;
    };
    let Some(directory) = path.parent() else {
        return;
    };
    let uninstaller = directory.join("uninstall.exe");
    let line = format!("ping -n 4 127.0.0.1 >nul & \"{}\" /S", uninstaller.display());
    let _ = Command::new("cmd").args(["/C", &line]).spawn();
    std::process::exit(0);
}
