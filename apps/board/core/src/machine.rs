#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum State {
    Boot,
    Pairing,
    Locked,
    Unlocked,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Event {
    IdentityMissing,
    IdentityPresent,
    Paired,
    Unlock,
    Lock,
    Expired,
    IdentityRemoved,
}

impl State {
    pub fn as_str(self) -> &'static str {
        match self {
            State::Boot => "boot",
            State::Pairing => "pairing",
            State::Locked => "locked",
            State::Unlocked => "unlocked",
        }
    }
}

pub fn transition(state: State, event: Event) -> State {
    match (state, event) {
        (State::Boot, Event::IdentityMissing) => State::Pairing,
        (State::Boot, Event::IdentityPresent) => State::Locked,
        (State::Pairing, Event::Paired) => State::Locked,
        (State::Locked, Event::Unlock) => State::Unlocked,
        (State::Locked, Event::IdentityRemoved) => State::Pairing,
        (State::Unlocked, Event::Unlock) => State::Unlocked,
        (State::Unlocked, Event::Lock | Event::Expired) => State::Locked,
        (State::Unlocked, Event::IdentityRemoved) => State::Pairing,
        (current, _) => current,
    }
}
