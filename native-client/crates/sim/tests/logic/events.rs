use night_watch_sim::{
    events::{Director, EventKind, HOLD_SECONDS, Signal},
    math::Vec2,
};

const DT: f32 = 0.1;

#[test]
fn an_event_is_due_every_45_to_60_seconds_and_the_kinds_alternate() {
    let mut director = Director::default();
    let (mut starts, mut seconds) = (Vec::new(), 0.0);
    while seconds < 400.0 {
        seconds += DT;
        if let Signal::Due(kind) = director.step(DT, seconds, Vec2::ZERO, None) {
            starts.push((seconds, kind));
            director.begin(kind, Vec2::new(20.0, 0.0), 2.0);
        }
    }
    assert!((45.0..=60.0).contains(&starts[0].0));
    for pair in starts.windows(2) {
        let gap = pair[1].0 - pair[0].0;
        assert!((45.0..=60.0).contains(&gap), "{gap}");
        assert_ne!(pair[0].1, pair[1].1);
    }
    assert!(starts.len() >= 7);
}

fn holding(inside: impl Fn(usize) -> bool) -> (Signal, f32) {
    let mut director = Director::default();
    let zone = Vec2::new(5.0, 0.0);
    director.begin(EventKind::Hold, zone, 2.0);
    for step in 0..10_000 {
        let player = if inside(step) { zone } else { Vec2::ZERO };
        let signal = director.step(DT, 1.0, player, None);
        if signal != Signal::Quiet {
            assert!(director.active.is_none());
            return (signal, step as f32 * DT);
        }
    }
    panic!("the event never ended");
}

#[test]
fn standing_in_the_zone_wins_and_progress_is_kept_outside() {
    let (signal, straight) = holding(|_| true);
    assert_eq!(signal, Signal::Won(EventKind::Hold));
    assert!((straight - HOLD_SECONDS).abs() < 0.3);
    let (signal, broken) = holding(|step| step % 2 == 0);
    assert_eq!(signal, Signal::Won(EventKind::Hold));
    assert!((broken - HOLD_SECONDS * 2.0).abs() < 0.5);
}

#[test]
fn an_ignored_zone_is_lost() {
    assert_eq!(holding(|_| false).0, Signal::Lost(EventKind::Hold));
}

#[test]
fn a_hunt_follows_the_quarry_and_is_won_when_it_dies() {
    let mut director = Director::default();
    director.begin(EventKind::Hunt, Vec2::ZERO, 1.0);
    let seen = Vec2::new(3.0, 4.0);
    let signal = director.step(DT, 1.0, Vec2::ZERO, Some(seen));
    assert_eq!(signal, Signal::Quiet);
    assert_eq!(director.active.as_ref().unwrap().at, seen);
    let signal = director.step(DT, 1.0, Vec2::ZERO, None);
    assert_eq!(signal, Signal::Won(EventKind::Hunt));
}
