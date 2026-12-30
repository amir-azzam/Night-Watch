use night_watch_sim::hero::{Attack, EMBEDDED, PLAYABLE, RosterSource, load_roster, parse_roster};
use std::path::PathBuf;

#[test]
fn embedded_roster_holds_the_four_starter_heroes() {
    let roster = parse_roster(EMBEDDED).unwrap();
    let ids: Vec<&str> = roster.iter().map(|h| h.id.as_str()).collect();
    assert_eq!(ids, ["pella", "dorrum", "torven", "kestil"]);
    assert_eq!(ids, PLAYABLE);
}

#[test]
fn stats_and_distances_come_from_the_json_in_world_units() {
    let roster = parse_roster(EMBEDDED).unwrap();
    let pella = roster.iter().find(|h| h.id == "pella").unwrap();
    assert_eq!((pella.max_hp, pella.armor), (1000.0, 0.0));
    assert_eq!(pella.move_speed, 4.55);
    assert_eq!(pella.hitbox, 0.65);
    assert_eq!(pella.weapon_name, "Flare volley");
    assert_eq!((pella.weapon_range, pella.pickup_radius), (7.0, 1.0));
    assert_eq!(pella.levels.len(), 5);
    assert_eq!(pella.levels[0].count, 3);
    assert_eq!(pella.levels[0].area, 0.95);
}

#[test]
fn bad_rosters_are_rejected() {
    assert!(parse_roster("[]").is_err());
    assert!(parse_roster("not json").is_err());
    let no_levels = EMBEDDED.replace("\"cooldown\": 2.5", "\"cooldown\": 0");
    assert!(parse_roster(&no_levels).is_err());
    let one_missing = EMBEDDED.replace("\"id\": \"torven\"", "\"id\": \"other\"");
    assert!(parse_roster(&one_missing).is_err());
}

fn pella_with(pointer: &str, value: serde_json::Value) -> String {
    let mut roster: serde_json::Value = serde_json::from_str(EMBEDDED).unwrap();
    let pella = roster
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|h| h["id"] == "pella")
        .unwrap();
    *pella.pointer_mut(pointer).unwrap() = value;
    roster.to_string()
}

#[test]
fn weapon_numbers_outside_the_safe_range_are_rejected() {
    for (pointer, value) in [
        ("/weapon/range", 1e-44),
        ("/weapon/range", 40.0),
        ("/weapon/range", 1e30),
        ("/weapon/levels/0/area", 1e-44),
        ("/weapon/levels/0/area", 1e30),
        ("/weapon/levels/0/cooldown", 1e-30),
        ("/weapon/levels/0/cooldown", 1e30),
        ("/weapon/levels/0/damage", 1e39),
        ("/stats/moveSpeed", 1e-44),
        ("/stats/critMultiplier", 1e39),
    ] {
        let json = pella_with(pointer, value.into());
        assert!(parse_roster(&json).is_err(), "{pointer} {value}");
    }
    for count in [0_u32, 1000, u32::MAX] {
        let json = pella_with("/weapon/levels/4/count", count.into());
        assert!(parse_roster(&json).is_err(), "count {count}");
    }
}

#[test]
fn bad_numbers_in_the_weapon_text_are_rejected() {
    for text in ["enemies back inf units", "enemies back 1e30 units"] {
        let json = pella_with("/weapon/behavior", text.into());
        assert!(parse_roster(&json).is_err(), "{text}");
    }
    for angle in ["NaN", "0", "-90", "9000"] {
        let json = EMBEDDED.replace("a 150 degree", &format!("a {angle} degree"));
        assert_ne!(json, EMBEDDED);
        assert!(parse_roster(&json).is_err(), "{angle}");
    }
}

#[test]
fn a_file_with_unsafe_weapon_numbers_falls_back_to_the_embedded_roster() {
    let path = std::env::temp_dir().join("night_watch_unsafe_heroes.json");
    std::fs::write(&path, pella_with("/weapon/range", 10.0.into())).unwrap();
    let (roster, source) = load_roster(&[path]);
    assert_eq!(source, RosterSource::Embedded);
    assert_eq!(roster, parse_roster(EMBEDDED).unwrap());
}

#[test]
fn missing_or_broken_files_fall_back_to_the_embedded_roster() {
    let broken = std::env::temp_dir().join("night_watch_broken_heroes.json");
    std::fs::write(&broken, "{").unwrap();
    let (roster, source) = load_roster(&[PathBuf::from("no/such/heroes.json"), broken]);
    assert_eq!(source, RosterSource::Embedded);
    assert_eq!(roster.len(), 4);
}

#[test]
fn a_readable_file_wins_over_the_embedded_roster() {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../characters/heroes.json");
    let (roster, source) = load_roster(std::slice::from_ref(&path));
    assert_eq!(source, RosterSource::File(path));
    assert_eq!(roster, parse_roster(EMBEDDED).unwrap());
}

#[test]
fn weapon_text_and_shape_pick_the_attack_style() {
    let roster = parse_roster(EMBEDDED).unwrap();
    let hero = |id: &str| roster.iter().find(|h| h.id == id).unwrap();
    let half = |degrees: f32| Attack::Arc {
        half_angle: degrees.to_radians() / 2.0,
    };
    assert_eq!(hero("pella").attack, Attack::Burst);
    assert_eq!(hero("torven").attack, Attack::Bolt);
    assert_eq!(hero("dorrum").attack, half(150.0));
    assert_eq!(hero("kestil").attack, half(100.0));
    assert_eq!(hero("dorrum").knockback, 0.75);
    assert_eq!(hero("kestil").name, "Zesty");
}
