use night_watch_sim::{
    crowd::{Crowd, Enemy, EnemyKind},
    map::{EMBEDDED_MAPS, GameMap, Rect, WALL_BODY, parse_maps},
    math::Vec2,
    nav::Ground,
    rng::Rng,
};
use std::sync::Arc;

fn cup() -> Ground {
    let block = |x0, y0, x1, y1| {
        let (min, max) = (Vec2::new(x0, y0), Vec2::new(x1, y1));
        (Rect { min, max }, 3.0)
    };
    let solids = [
        block(2.0, -5.0, 3.0, 5.0),
        block(-4.0, 4.0, 3.0, 5.0),
        block(-4.0, -5.0, 3.0, -4.0),
    ];
    Ground::new(Arc::new(GameMap::with_solids(20.0, &solids)))
}

#[test]
fn open_ground_leads_straight_to_the_goal() {
    let mut ground = Ground::open(20.0);
    let goal = Vec2::new(3.3, -7.1);
    ground.update(goal);
    for i in 0..50 {
        let from = Vec2::from_angle(i as f32) * 12.0;
        let straight = (goal - from).normalize_or_zero();
        assert!(ground.heading(from, goal).distance(straight) < 1e-4);
    }
}

#[test]
fn the_field_is_rebuilt_only_when_the_goal_changes_cell() {
    let mut ground = cup();
    assert!(ground.update(Vec2::new(8.1, 0.1)));
    assert!(!ground.update(Vec2::new(8.15, 0.15)));
    assert!(ground.update(Vec2::new(9.1, 0.1)));
    assert_eq!(ground.builds(), 2);
}

#[test]
fn a_walker_leaves_a_dead_end_and_goes_around() {
    let mut ground = cup();
    let goal = Vec2::new(8.0, 0.0);
    ground.update(goal);
    let mut at = Vec2::new(1.0, 0.0);
    assert!(ground.heading(at, goal).x < 0.0);
    let mut walked = 0.0;
    while at.distance(goal) > 0.5 {
        let next = ground
            .map
            .slide(at, ground.heading(at, goal) * 0.05, WALL_BODY);
        assert!(!ground.map.blocked(next, WALL_BODY * 0.9));
        at = next;
        walked += 0.05;
        assert!(walked < 30.0, "stuck at {at:?}");
    }
}

#[test]
fn a_walled_in_place_is_not_reachable() {
    let block = |x0, y0, x1, y1| {
        let (min, max) = (Vec2::new(x0, y0), Vec2::new(x1, y1));
        (Rect { min, max }, 3.0)
    };
    let box_walls = [
        block(4.0, -3.0, 5.0, 3.0),
        block(9.0, -3.0, 10.0, 3.0),
        block(4.0, 2.0, 10.0, 3.0),
        block(4.0, -3.0, 10.0, -2.0),
    ];
    let mut ground = Ground::new(Arc::new(GameMap::with_solids(20.0, &box_walls)));
    ground.update(Vec2::ZERO);
    assert!(!ground.reaches(Vec2::new(7.0, 0.0)));
    assert!(!ground.reaches(Vec2::new(4.5, 0.0)));
    assert!(ground.reaches(Vec2::new(12.0, 0.0)));
}

#[test]
fn a_crowd_reaches_the_hero_around_every_building_of_every_map() {
    for map in parse_maps(EMBEDDED_MAPS).unwrap() {
        let map = Arc::new(map);
        let mut ground = Ground::new(map.clone());
        ground.update(map.spawn);
        let mut rng = Rng::new(5);
        let mut crowd = Crowd::default();
        while crowd.enemies.len() < 200 {
            let at = Vec2::new(rng.unit() - 0.5, rng.unit() - 0.5) * (map.half * 2.0);
            if ground.reaches(at) && !map.blocked(at, WALL_BODY) {
                crowd.enemies.push(Enemy::new(EnemyKind::Runner, at, 1.0));
            }
        }
        for _ in 0..60 * 25 {
            crowd.step(1.0 / 60.0, map.spawn, 0.65, &ground);
        }
        for enemy in &crowd.enemies {
            assert!(!map.blocked(enemy.pos, WALL_BODY * 0.9), "{}", map.id);
            let left = enemy.pos.distance(map.spawn);
            assert!(
                left < 9.0,
                "{}: stuck {left} m away at {:?}",
                map.id,
                enemy.pos
            );
        }
    }
}
