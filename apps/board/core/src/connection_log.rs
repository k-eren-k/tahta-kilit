use crate::api::ApiError;
use std::path::Path;
use std::time::{Duration, Instant};

const REPEAT_INTERVAL: Duration = Duration::from_secs(60);

pub(crate) struct ConnectionLog {
    last_failure: Option<(String, Instant)>,
    #[cfg(windows)]
    file: std::path::PathBuf,
}

impl ConnectionLog {
    pub(crate) fn new(_data_dir: &Path) -> Self {
        Self {
            last_failure: None,
            #[cfg(windows)]
            file: _data_dir.join("connection.log"),
        }
    }

    pub(crate) fn failed(&mut self, error: &ApiError) {
        let error = error.to_string();
        let now = Instant::now();
        if self.last_failure.as_ref().is_some_and(|(last, time)| last == &error && now.duration_since(*time) < REPEAT_INTERVAL) {
            return;
        }
        self.write(&format!("Tahta API bağlantı hatası: {error}"));
        self.last_failure = Some((error, now));
    }

    pub(crate) fn recovered(&mut self) {
        if self.last_failure.take().is_some() {
            self.write("Tahta API bağlantısı yeniden kuruldu");
        }
    }

    #[cfg(not(windows))]
    fn write(&self, message: &str) {
        eprintln!("{message}");
    }

    #[cfg(windows)]
    fn write(&self, message: &str) {
        use std::fs::OpenOptions;
        use std::io::{Seek, SeekFrom, Write};

        const MAX_LOG_BYTES: u64 = 128 * 1024;

        let result = (|| -> std::io::Result<()> {
            let mut file = OpenOptions::new().create(true).write(true).truncate(false).open(&self.file)?;
            if file.seek(SeekFrom::End(0))? >= MAX_LOG_BYTES {
                file.set_len(0)?;
                file.rewind()?;
            }
            writeln!(file, "{} {message}", chrono::Utc::now().to_rfc3339())
        })();
        if result.is_err() {
            eprintln!("{message}");
        }
    }
}
