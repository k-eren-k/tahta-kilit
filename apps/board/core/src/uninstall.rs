use std::process::Command;

#[cfg(unix)]
const SCRIPT: &str = "set -eu; sleep 2; pkill -f tahta-kilit-board || true; systemctl disable --now tahtakilit-ui.service tahtakilit-daemon.service 2>/dev/null || true; pkg=$(dpkg-query -S /usr/lib/tahtakilit/tahtakilit-daemon 2>/dev/null | sed -n '1{s/: .*//;p;}'); if [ -z \"$pkg\" ]; then echo 'Smartboard Lock package not found; leaving installed files and data untouched.' >&2; exit 1; fi; dpkg --purge \"$pkg\"; rm -rf /var/lib/tahtakilit";

#[cfg(unix)]
pub fn schedule() {
    let started = Command::new("systemd-run").args(["--no-block", "--unit=tahtakilit-remove", "/bin/sh", "-c", SCRIPT]).status();
    if !matches!(started, Ok(status) if status.success()) {
        eprintln!("systemd-run could not schedule Smartboard Lock removal; trying a detached process");
        if let Err(error) = Command::new("setsid").args(["/bin/sh", "-c", SCRIPT]).spawn() {
            eprintln!("could not start Smartboard Lock removal process: {error}");
        }
    }
}

#[cfg(windows)]
pub fn schedule() {
    use std::os::windows::process::CommandExt;

    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let Ok(path) = std::env::current_exe() else {
        return;
    };
    let Some(directory) = path.parent() else {
        return;
    };
    let uninstaller = directory.join("uninstall.exe");
    if !uninstaller.is_file() {
        eprintln!("Smartboard Lock uninstaller not found: {}", uninstaller.display());
        return;
    }
    let line = format!("ping -n 4 127.0.0.1 >nul & \"{}\" /S", uninstaller.display());
    match Command::new("cmd").args(["/C", &line]).creation_flags(CREATE_NO_WINDOW).spawn() {
        Ok(_) => std::process::exit(0),
        Err(error) => eprintln!("could not start Smartboard Lock uninstaller: {error}"),
    }
}
