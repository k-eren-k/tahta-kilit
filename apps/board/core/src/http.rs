use std::error::Error;
use std::io;
use std::time::Duration;
use ureq::{ErrorKind, OrAnyStatus};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(6);
const TIMEOUT: Duration = Duration::from_secs(28);

pub struct Request {
    pub method: String,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub body: String,
}

pub struct Response {
    pub status: u16,
    pub body: String,
    pub request_id: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TransportError {
    Timeout,
    Dns,
    Connection,
    Tls,
    Proxy,
    InvalidUrl,
    Protocol,
    Io,
}

impl TransportError {
    fn from_ureq(error: ureq::Transport) -> Self {
        let source = error.source();
        if source.is_some_and(|cause| cause.is::<ureq::rustls::Error>()) {
            return Self::Tls;
        }
        let io_error = source.and_then(|cause| cause.downcast_ref::<io::Error>()).map(Self::from_io);
        match error.kind() {
            ErrorKind::Dns => Self::Dns,
            ErrorKind::ConnectionFailed => match io_error {
                Some(error @ (Self::Tls | Self::Timeout)) => error,
                _ => Self::Connection,
            },
            ErrorKind::Io => io_error.unwrap_or(Self::Io),
            ErrorKind::InvalidUrl | ErrorKind::UnknownScheme => Self::InvalidUrl,
            ErrorKind::InvalidProxyUrl | ErrorKind::ProxyConnect | ErrorKind::ProxyUnauthorized => Self::Proxy,
            _ => Self::Protocol,
        }
    }

    fn from_io(error: &io::Error) -> Self {
        if error.get_ref().is_some_and(|cause| cause.is::<ureq::rustls::Error>()) {
            return Self::Tls;
        }
        match error.kind() {
            io::ErrorKind::TimedOut | io::ErrorKind::WouldBlock => Self::Timeout,
            io::ErrorKind::ConnectionRefused | io::ErrorKind::ConnectionReset | io::ErrorKind::ConnectionAborted
            | io::ErrorKind::NotConnected | io::ErrorKind::NetworkUnreachable | io::ErrorKind::HostUnreachable => Self::Connection,
            _ => Self::Io,
        }
    }
}

pub trait Transport: Send + Sync {
    fn send(&self, request: &Request) -> Result<Response, TransportError>;
}

pub struct UreqTransport {
    agent: ureq::Agent,
}

impl UreqTransport {
    pub fn new() -> Self {
        Self::with_timeout(TIMEOUT)
    }

    pub(crate) fn with_timeout(timeout: Duration) -> Self {
        Self { agent: ureq::AgentBuilder::new().timeout_connect(CONNECT_TIMEOUT).timeout(timeout).build() }
    }
}

impl Default for UreqTransport {
    fn default() -> Self {
        Self::new()
    }
}

impl Transport for UreqTransport {
    fn send(&self, request: &Request) -> Result<Response, TransportError> {
        let mut call = self.agent.request(&request.method, &request.url);
        for (name, value) in &request.headers {
            call = call.set(name, value);
        }
        let outcome = if request.body.is_empty() { call.call() } else { call.send_string(&request.body) };
        let response = outcome.or_any_status().map_err(TransportError::from_ureq)?;
        let status = response.status();
        let request_id = response.header("x-request-id")
            .filter(|value| value.len() <= 64 && value.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-'))
            .map(str::to_string);
        let body = response.into_string().map_err(|error| TransportError::from_io(&error))?;
        Ok(Response { status, body, request_id })
    }
}
