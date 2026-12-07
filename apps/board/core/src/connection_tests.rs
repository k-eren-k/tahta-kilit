use crate::api::BoardApi;
use crate::clock::{wall_clock, Clock};
use crate::http::{Request, Response, Transport, TransportError, UreqTransport};
use crate::identity::IdentityStore;
use crate::{Daemon, DaemonOptions, State};
use std::collections::HashSet;
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{mpsc, Arc};
use std::thread::{self, JoinHandle};
use std::time::Duration;

struct Reply(u16, &'static str);

impl Transport for Reply {
    fn send(&self, _: &Request) -> Result<Response, TransportError> {
        Ok(Response { status: self.0, body: self.1.into(), request_id: None })
    }
}

fn serve_get(reply: impl FnOnce(TcpStream) + Send + 'static) -> (String, JoinHandle<()>) {
    let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    let server = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        stream.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
        for line in BufReader::new(&mut stream).lines() {
            if line.unwrap().is_empty() {
                break;
            }
        }
        reply(stream);
    });
    (url, server)
}

#[test]
fn html_200_keeps_unpaired_board_offline_and_without_a_code() {
    let directory = tempfile::tempdir().unwrap();
    let mut options = DaemonOptions::new("http://unused.invalid", directory.path().to_path_buf());
    options.transport = Arc::new(Reply(200, "<html>Filtre sayfası</html>"));
    let daemon = Daemon::new(options);

    daemon.boot_step();
    daemon.network_step();

    assert_eq!(daemon.state(), State::Pairing);
    assert!(!daemon.view().online);
    assert!(daemon.view().code.is_none());
    #[cfg(windows)]
    {
        daemon.network_step();
        let log = std::fs::read_to_string(directory.path().join("connection.log")).unwrap();
        assert_eq!(log.lines().filter(|line| line.contains("network_failure")).count(), 1);
        assert!(log.contains("/v1/pairing/start invalid_response HTTP 200"));
        assert!(!log.contains("Filtre sayfası"));
    }
}

#[test]
fn http_403_preserves_status_and_omits_response_body_and_pairing_id() {
    let html = "<html>Filtre sayfası</html>";
    let (url, server) = serve_get(move |mut stream| {
        write!(stream, "HTTP/1.1 403 Forbidden\r\nContent-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}", html.len()).unwrap();
    });
    let directory = tempfile::tempdir().unwrap();
    let api = BoardApi::new(&url, Arc::new(UreqTransport::new()), Clock::new(directory.path().join("clock.json"), wall_clock()), 0);

    let error = api.pairing_status("private-pairing-id").err().expect("403 must fail");

    assert_eq!(error.status, 403);
    assert_eq!(error.to_string(), "/v1/pairing/:id/status http_error HTTP 403");
    server.join().unwrap();
}

#[test]
fn stalled_http_request_reports_timeout() {
    let (request_done, wait) = mpsc::channel();
    let (url, server) = serve_get(move |_stream| {
        let _ = wait.recv_timeout(Duration::from_secs(5));
    });
    let directory = tempfile::tempdir().unwrap();
    let transport = UreqTransport::with_timeout(Duration::from_millis(500));
    let api = BoardApi::new(&url, Arc::new(transport), Clock::new(directory.path().join("clock.json"), wall_clock()), 0);

    let error = api.pairing_status("private-pairing-id").err().expect("request must time out");

    request_done.send(()).unwrap();
    assert_eq!(error.to_string(), "/v1/pairing/:id/status timeout");
    server.join().unwrap();
}

#[test]
fn invalid_poll_responses_preserve_identity_and_revocations() {
    let directory = tempfile::tempdir().unwrap();
    let store = IdentityStore::new(directory.path());
    let mut identity = store.create_keys().unwrap();
    identity.board_id = Some("test-board".into());
    store.save(&identity).unwrap();
    let revocations = HashSet::from(["revoked-key".into()]);
    store.save_revoked(&revocations).unwrap();

    for reply in [Reply(200, r#"{"serverTime": 1000}"#), Reply(410, "<html>Gone</html>")] {
        let mut options = DaemonOptions::new("http://unused.invalid", directory.path().to_path_buf());
        options.transport = Arc::new(reply);
        let daemon = Daemon::new(options);
        daemon.boot_step();
        daemon.network_step();

        assert_eq!(daemon.state(), State::Locked);
        assert!(!daemon.view().online);
        assert_eq!(store.load().unwrap().unwrap().board_id, identity.board_id);
        assert_eq!(store.load_revoked().unwrap(), revocations);
    }
}
