use crate::math::Vec2;

pub const HOLD_SECONDS: f32 = 6.0;

const FIRST_EVENT: f32 = 45.0;
const EVENT_GAP: f32 = 52.0;
const HOLD_LIMIT: f32 = 35.0;
pub const HUNT_LIMIT: f32 = 45.0;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum EventKind {
    Hold,
    Hunt,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ActiveEvent {
    pub kind: EventKind,
    pub at: Vec2,
    pub radius: f32,
    pub held: f32,
    pub left: f32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Signal {
    Quiet,
    Due(EventKind),
    Won(EventKind),
    Lost(EventKind),
}

pub struct Director {
    pub active: Option<ActiveEvent>,
    next: f32,
    started: u32,
}

impl Default for Director {
    fn default() -> Self {
        Self {
            active: None,
            next: FIRST_EVENT,
            started: 0,
        }
    }
}

impl Director {
    pub fn begin(&mut self, kind: EventKind, at: Vec2, radius: f32) {
        self.active = Some(ActiveEvent {
            kind,
            at,
            radius,
            held: 0.0,
            left: match kind {
                EventKind::Hold => HOLD_LIMIT,
                EventKind::Hunt => HUNT_LIMIT,
            },
        });
    }

    pub fn step(&mut self, dt: f32, seconds: f32, player: Vec2, quarry: Option<Vec2>) -> Signal {
        let Some(event) = &mut self.active else {
            if seconds < self.next {
                return Signal::Quiet;
            }
            self.next = seconds + EVENT_GAP;
            self.started += 1;
            return Signal::Due(if self.started % 2 == 1 {
                EventKind::Hold
            } else {
                EventKind::Hunt
            });
        };
        let kind = event.kind;
        event.left -= dt;
        let won = match kind {
            EventKind::Hold => {
                if player.distance(event.at) <= event.radius {
                    event.held += dt;
                }
                event.held >= HOLD_SECONDS
            }
            EventKind::Hunt => {
                event.at = quarry.unwrap_or(event.at);
                quarry.is_none()
            }
        };
        if won {
            self.active = None;
            Signal::Won(kind)
        } else if event.left <= 0.0 {
            self.active = None;
            Signal::Lost(kind)
        } else {
            Signal::Quiet
        }
    }
}
