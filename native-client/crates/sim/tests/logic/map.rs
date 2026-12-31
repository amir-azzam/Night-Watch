use night_watch_sim::{
    map::{EMBEDDED_MAPS, GameMap, MAP_IDS, MapSource, Rect, WALL_BODY, load_maps, parse_maps},
    math::Vec2,
    rng::Rng,
};
use std::path::PathBuf;

fn city() -> GameMap {
    parse_maps(EMBEDDED_MAPS).unwrap().remove(0)
}

fn wall(height: f32) -> GameMap {
    GameMap::with_solids(20.0, &[(rect(2.0, -4.0, 3.0, 4.0), height)])
}

fn rect(x0: f32, y0: f32, x1: f32, y1: f32) -> Rect {
    Rect {
        min: Vec2::new(x0, y0),
        max: Vec2::new(x1, y1),
    }
}

fn repo_maps() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../game/shared/data/maps.json")
}

#[test]
fn the_embedded_maps_are_the_real_ones_in_metres() {
    let maps = parse_maps(EMBEDDED_MAPS).unwrap();
    let ids: Vec<&str> = maps.iter().map(|map| map.id.as_str()).collect();
    assert_eq!(ids, MAP_IDS);
    let solids: Vec<usize> = maps.iter().map(|map| map.solids().count()).collect();
    assert_eq!(solids, [128, 94, 90]);
    let city = &maps[0];
    assert_eq!(
        (city.name.as_str(), city.half),
        ("Overrun city streets", 24.0)
    );
    let flats = &city.props[0];
    assert_eq!(flats.kind, "rooftop_apt");
    let solid = flats.solid.unwrap();
    assert!(solid.min.distance(Vec2::new(8.03 - 24.0, 7.23 - 24.0)) < 1e-4);
    assert!((solid.max - solid.min).distance(Vec2::new(4.42, 3.49)) < 1e-4);
}

#[test]
fn the_embedded_maps_have_not_drifted_from_the_repo_maps() {
    let read = |text: &str| serde_json::from_str::<serde_json::Value>(text).unwrap();
    let repo = std::fs::read_to_string(repo_maps()).unwrap();
    assert!(
        read(EMBEDDED_MAPS) == read(&repo),
        "copy the change in game/shared/data/maps.json to maps_fallback.json"
    );
}

#[test]
fn a_readable_map_file_wins_and_a_broken_one_falls_back() {
    let (maps, source) = load_maps(&[repo_maps()]);
    assert_eq!((maps.len(), source), (3, MapSource::File(repo_maps())));
    let broken = std::env::temp_dir().join("night_watch_broken_maps.json");
    std::fs::write(&broken, "{").unwrap();
    let (maps, source) = load_maps(&[PathBuf::from("no/such/maps.json"), broken]);
    assert_eq!((maps.len(), source), (3, MapSource::Embedded));
}

#[test]
fn maps_with_bad_geometry_are_rejected() {
    let with = |collide: serde_json::Value| {
        let mut maps: serde_json::Value = serde_json::from_str(EMBEDDED_MAPS).unwrap();
        maps["city"]["props"][0]["collide"] = collide;
        parse_maps(&maps.to_string())
    };
    assert!(with(serde_json::json!([803, 723, 442, 349])).is_ok());
    for bad in [
        serde_json::json!([803, 723, -442, 349]),
        serde_json::json!([803, 723, 0, 349]),
        serde_json::json!([1e30, 723, 442, 349]),
        serde_json::json!([2300, 2400, 200, 200]),
    ] {
        assert!(with(bad.clone()).is_err(), "{bad}");
    }
    assert!(parse_maps("{}").is_err());
}

#[test]
fn a_wall_stops_a_walker_but_lets_it_slide_along() {
    let map = wall(3.0);
    let mut at = Vec2::ZERO;
    let step = Vec2::new(1.0, 1.0).normalize_or_zero() * 0.07;
    for _ in 0..40 {
        at = map.slide(at, step, WALL_BODY);
    }
    assert!((at.x - (2.0 - WALL_BODY)).abs() < 1e-3, "{at:?}");
    assert!((at.y - 40.0 * step.y).abs() < 1e-3, "{at:?}");
}

#[test]
fn a_walker_rounds_a_corner_without_sticking() {
    let map = wall(3.0);
    let mut at = Vec2::new(1.0, 4.1);
    for _ in 0..60 {
        at = map.slide(at, Vec2::X * 0.07, WALL_BODY);
    }
    assert!(at.x > 3.5, "{at:?}");
}

#[test]
fn a_fast_mover_never_tunnels_through_a_thin_wall() {
    let map = GameMap::with_solids(20.0, &[(rect(1.0, -4.0, 1.1, 4.0), 3.0)]);
    let at = map.slide(Vec2::ZERO, Vec2::X * 5.0, WALL_BODY);
    assert!(at.x < 1.0, "{at:?}");
}

#[test]
fn no_random_walk_ends_inside_a_building_or_outside_the_map() {
    let mut rng = Rng::new(11);
    for map in parse_maps(EMBEDDED_MAPS).unwrap() {
        let mut at = map.spawn;
        for step in 0..20_000 {
            let stride = if step % 9 == 0 { 0.8 } else { 0.1 };
            let heading = Vec2::from_angle((step / 40) as f32 + rng.unit());
            at = map.slide(at, heading * stride, WALL_BODY);
            assert!(!map.blocked(at, WALL_BODY * 0.9), "{} {at:?}", map.id);
            assert!(at.within(map.half));
        }
    }
}

#[test]
fn spawns_and_event_zones_are_on_open_ground() {
    for map in parse_maps(EMBEDDED_MAPS).unwrap() {
        assert!(!map.blocked(map.spawn, WALL_BODY), "{}", map.id);
        assert!(map.zones.len() >= 3, "{}", map.id);
        for zone in &map.zones {
            assert!(zone.at.within(map.half) && zone.radius >= 0.9);
        }
    }
}

#[test]
fn a_building_stops_a_shot_and_a_low_barrier_does_not() {
    let (from, to) = (Vec2::ZERO, Vec2::new(8.0, 0.0));
    assert!((wall(3.0).shot_stop(from, to).unwrap() - 0.25).abs() < 1e-4);
    assert_eq!(wall(0.7).shot_stop(from, to), None);
    assert_eq!(wall(3.0).shot_stop(from, Vec2::new(1.9, 0.0)), None);
    assert_eq!(wall(3.0).shot_stop(from, Vec2::new(0.0, 8.0)), None);
}

#[test]
fn the_city_flats_block_shots_and_its_sandbags_do_not() {
    let city = city();
    let blocks = |kind: &str| {
        let prop = city.props.iter().find(|prop| prop.kind == kind).unwrap();
        prop.blocks_shots()
    };
    assert!(blocks("rooftop_apt") && blocks("bus_wreck_h") && blocks("shipping_container"));
    assert!(!blocks("sandbag_wall") && !blocks("lamp_post") && !blocks("street_tree"));
}

#[test]
fn only_a_tall_building_on_the_camera_side_hides_the_hero() {
    let tall = [(rect(-2.0, 1.0, 2.0, 3.0), 2.6)];
    let map = GameMap::with_solids(20.0, &tall);
    assert!(map.hides(Vec2::ZERO, 55.0));
    assert!(!map.hides(Vec2::new(0.0, 4.0), 55.0));
    assert!(!map.hides(Vec2::new(4.0, 0.0), 55.0));
    assert!(!map.hides(Vec2::new(0.0, -3.0), 55.0));
    let low = GameMap::with_solids(20.0, &[(tall[0].0, 0.6)]);
    assert!(!low.hides(Vec2::ZERO, 55.0));
}

#[test]
fn maps_with_unsafe_zones_decals_or_props_are_rejected() {
    for (pointer, bad) in [
        ("/city/zones/0/r", 1e9),
        ("/city/zones/0/r", 0.0),
        ("/city/zones/0/x", 1e9),
        ("/city/decals/0/scale", 1e9),
        ("/city/decals/0/scale", -1.0),
        ("/city/decals/0/rot", 1e30),
        ("/city/decals/0/y", 1e39),
        ("/city/props/0/scale", 0.0),
        ("/city/props/0/x", -1e9),
        ("/city/spawn/x", 1e30),
    ] {
        let mut maps: serde_json::Value = serde_json::from_str(EMBEDDED_MAPS).unwrap();
        *maps.pointer_mut(pointer).unwrap() = bad.into();
        assert!(parse_maps(&maps.to_string()).is_err(), "{pointer} {bad}");
    }
}
