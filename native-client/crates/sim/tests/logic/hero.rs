use night_watch_sim::hero::{
    Attack, EMBEDDED, Hero, PLAYABLE, RosterSource, WeaponLevel, load_roster, parse_roster,
};
use std::path::PathBuf;

#[test]
fn embedded_roster_holds_all_ten_heroes() {
    let roster = parse_roster(EMBEDDED).unwrap();
    let ids: Vec<&str> = roster.iter().map(|h| h.id.as_str()).collect();
    assert_eq!(
        ids,
        [
            "pella", "dorrum", "torven", "kestil", "sivra", "brontel", "ombru", "veskir",
            "nacreth", "tullo"
        ]
    );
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
    hero_with("pella", pointer, value)
}

fn hero_with(id: &str, pointer: &str, value: serde_json::Value) -> String {
    let mut roster: serde_json::Value = serde_json::from_str(EMBEDDED).unwrap();
    let hero = roster
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|h| h["id"] == id)
        .unwrap();
    let (parent, key) = pointer.rsplit_once('/').unwrap();
    match hero.pointer_mut(parent).unwrap() {
        serde_json::Value::Array(items) => items[key.parse::<usize>().unwrap()] = value,
        object => object[key] = value,
    }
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
        ("/stats/hitboxRadius", 1e20),
        ("/stats/hitboxRadius", 1e-20),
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
    assert_eq!(roster.len(), PLAYABLE.len());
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

fn repo_roster() -> Vec<Hero> {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../characters/heroes.json");
    parse_roster(&std::fs::read_to_string(path).unwrap()).unwrap()
}

fn arc(degrees: f32) -> Attack {
    Attack::Arc {
        half_angle: degrees.to_radians() / 2.0,
    }
}

fn attack_and_knockback(json: &str, id: &str) -> (Attack, f32) {
    let roster = parse_roster(json).unwrap();
    let hero = roster.iter().find(|h| h.id == id).unwrap();
    (hero.attack, hero.knockback)
}

#[test]
fn the_repo_roster_parses_to_the_expected_numbers() {
    let expected = [
        ("pella", [1000.0, 0.0, 4.55], 7.0, Attack::Burst, 0.25),
        ("dorrum", [1250.0, 15.0, 3.9], 3.0, arc(150.0), 0.75),
        ("torven", [1100.0, 10.0, 4.42], 7.8, Attack::Bolt, 0.25),
        ("kestil", [850.0, 0.0, 5.14], 1.9, arc(100.0), 0.25),
    ];
    let first_and_last_levels = [
        [(2.5, 3, 24.0, 0.95), (1.7, 7, 32.0, 1.15)],
        [(2.2, 1, 92.0, 2.1), (1.4, 1, 132.0, 3.0)],
        [(0.2, 1, 7.0, 0.16), (0.12, 1, 15.0, 0.16)],
        [(0.9, 1, 40.0, 1.3), (0.65, 2, 40.0, 1.9)],
    ];
    let roster = repo_roster();
    for ((hero, expected), levels) in roster.iter().zip(expected).zip(first_and_last_levels) {
        let (id, stats, weapon_range, attack, knockback) = expected;
        assert_eq!(hero.id, id);
        assert_eq!([hero.max_hp, hero.armor, hero.move_speed], stats, "{id}");
        assert_eq!((hero.pickup_radius, hero.hitbox), (1.0, 0.65), "{id}");
        assert_eq!((hero.crit_chance, hero.crit_multiplier), (0.05, 2.0));
        assert_eq!(hero.weapon_range, weapon_range, "{id}");
        assert_eq!(hero.attack, attack, "{id}");
        assert_eq!(hero.knockback, knockback, "{id}");
        assert_eq!(hero.levels.len(), 5, "{id}");
        let [first, last] = levels.map(|(cooldown, count, damage, area)| WeaponLevel {
            cooldown,
            count,
            damage,
            area,
        });
        assert_eq!((hero.levels[0], hero.levels[4]), (first, last), "{id}");
    }
}

#[test]
fn the_embedded_roster_has_not_drifted_from_the_repo_roster() {
    assert_eq!(
        parse_roster(EMBEDDED).unwrap(),
        repo_roster(),
        "copy the change in characters/heroes.json to heroes_fallback.json"
    );
}

#[test]
fn reworded_weapon_text_keeps_the_numbers_of_each_hero() {
    let expected = [
        ("pella", Attack::Burst, 0.25),
        ("dorrum", arc(150.0), 0.75),
        ("torven", Attack::Bolt, 0.25),
        ("kestil", arc(100.0), 0.25),
    ];
    for (id, attack, knockback) in expected {
        for text in ["A new line.", "A wide degree of enemies back away."] {
            let json = hero_with(id, "/weapon/behavior", text.into());
            assert_eq!(attack_and_knockback(&json, id), (attack, knockback), "{id}");
        }
    }
}

#[test]
fn explicit_weapon_fields_win_over_the_text() {
    for key in ["arc_degrees", "arcDegrees"] {
        let json = hero_with("dorrum", &format!("/weapon/{key}"), 90.into());
        assert_eq!(attack_and_knockback(&json, "dorrum"), (arc(90.0), 0.75));
    }
    for key in ["knockback", "knockback_units"] {
        let json = hero_with("dorrum", &format!("/weapon/{key}"), 40.into());
        assert_eq!(attack_and_knockback(&json, "dorrum"), (arc(150.0), 0.4));
    }
}

#[test]
fn unsafe_explicit_weapon_fields_are_rejected() {
    for (key, value) in [("arcDegrees", 0), ("arcDegrees", 9000), ("knockback", -1)] {
        let json = hero_with("dorrum", &format!("/weapon/{key}"), value.into());
        assert!(parse_roster(&json).is_err(), "{key} {value}");
    }
}

#[test]
fn the_six_new_heroes_keep_the_traits_of_their_weapon_text() {
    let roster = repo_roster();
    let hero = |id: &str| roster.iter().find(|h| h.id == id).unwrap();
    assert_eq!(hero("sivra").attack, Attack::Burst);
    assert_eq!(hero("nacreth").attack, Attack::Burst);
    assert_eq!(
        (hero("nacreth").slow, hero("nacreth").slow_seconds),
        (0.25, 1.5)
    );
    assert_eq!(hero("brontel").attack, arc(180.0));
    assert_eq!(hero("brontel").damage_per_armor, 0.6);
    assert_eq!(hero("ombru").attack, Attack::Pulse);
    assert_eq!(hero("ombru").damage_per_hp, 0.015);
    assert_eq!(
        (hero("veskir").attack, hero("veskir").pierce),
        (Attack::Bolt, 4)
    );
    assert_eq!(
        (hero("torven").attack, hero("torven").pierce),
        (Attack::Bolt, 1)
    );
    assert_eq!(hero("tullo").attack, Attack::Robots);
}
