use night_watch_sim::crowd::{Crowd, Enemy, EnemyKind, SpatialHash, spawn_position};
use night_watch_sim::{math::Vec2, nav::Ground};

#[test]
fn hash_query_matches_brute_force_without_duplicates() {
    let points: Vec<Vec2> = (0..500)
        .map(|i| spawn_position(i) - Vec2::new(7.0, 7.0))
        .collect();
    let mut hash = SpatialHash::new(1.0);
    hash.rebuild(&points);
    for &at in points.iter().step_by(37) {
        let expected: Vec<usize> = (0..points.len())
            .filter(|&i| points[i].distance(at) <= 1.0)
            .collect();
        let mut found = Vec::new();
        hash.for_each_near(at, 1.0, |i, _| found.push(i));
        found.sort_unstable();
        assert_eq!(found, expected);
    }
}

fn lone(at: Vec2) -> Crowd {
    let mut crowd = Crowd::default();
    crowd.enemies.push(Enemy::new(EnemyKind::Shambler, at, 1.0));
    crowd
}

#[test]
fn an_enemy_chases_the_player_wherever_the_player_is() {
    let mut crowd = lone(Vec2::new(10.0, 0.0));
    let player = Vec2::new(10.0, 8.0);
    crowd.step(0.05, player, 0.65, &Ground::open(30.0));
    assert!(crowd.enemies[0].pos.y > 0.0);
}

#[test]
fn enemies_never_overlap_the_player_or_leave_the_arena() {
    let mut crowd = Crowd::default();
    for i in 0..300 {
        crowd
            .enemies
            .push(Enemy::new(EnemyKind::Runner, spawn_position(i), 1.0));
    }
    let ground = Ground::open(12.0);
    for _ in 0..300 {
        crowd.step(1.0 / 60.0, Vec2::ZERO, 0.65, &ground);
    }
    let reach = 0.65 + EnemyKind::Runner.radius();
    assert!(crowd.enemies.iter().all(|e| e.pos.length() >= reach - 1e-4));
    assert!(crowd.enemies.iter().all(|e| e.pos.within(12.0)));
}

#[test]
fn a_hit_flashes_knocks_back_and_the_dead_are_collected() {
    let mut crowd = lone(Vec2::new(5.0, 0.0));
    let hp = crowd.enemies[0].hp;
    crowd.hit(0, 1.0, Vec2::X, 0.75);
    assert_eq!(crowd.enemies[0].hp, hp - 1.0);
    assert!(crowd.enemies[0].flash > 0.0);
    crowd.step(0.05, Vec2::ZERO, 0.65, &Ground::open(30.0));
    assert!(crowd.enemies[0].pos.x > 5.0);
    crowd.hit(0, hp, Vec2::X, 0.75);
    let dead = crowd.remove_dead();
    assert_eq!((dead.len(), crowd.enemies.len()), (1, 0));
    assert_eq!(dead[0].kind, EnemyKind::Shambler);
}

#[test]
fn hit_points_scale_with_the_wave_multiplier() {
    let base = Enemy::new(EnemyKind::Brute, Vec2::ZERO, 1.0).hp;
    assert_eq!(Enemy::new(EnemyKind::Brute, Vec2::ZERO, 2.5).hp, base * 2.5);
}

#[test]
fn a_knockback_travels_about_the_asked_distance() {
    let mut crowd = lone(Vec2::new(5.0, 0.0));
    crowd.enemies[0].hp = 1e6;
    crowd.hit(0, 1.0, Vec2::X, 2.0);
    let mut furthest = 0.0_f32;
    let ground = Ground::open(30.0);
    for _ in 0..60 {
        crowd.step(1.0 / 60.0, Vec2::ZERO, 0.65, &ground);
        furthest = furthest.max(crowd.enemies[0].pos.x);
    }
    assert!((5.8..=7.0).contains(&furthest), "{furthest}");
}

#[test]
fn crowded_enemies_push_each_other_apart() {
    let mut crowd = Crowd::default();
    for i in 0..40 {
        let at = Vec2::new(10.0 + i as f32 * 0.001, 0.0);
        crowd.enemies.push(Enemy::new(EnemyKind::Shambler, at, 1.0));
    }
    let ground = Ground::open(30.0);
    for _ in 0..60 {
        crowd.step(1.0 / 60.0, Vec2::ZERO, 0.65, &ground);
    }
    let spread = crowd
        .enemies
        .iter()
        .map(|e| e.pos.distance(crowd.enemies[0].pos))
        .fold(0.0, f32::max);
    assert!(spread > 1.0, "{spread}");
}

#[test]
fn an_enemy_bites_only_in_contact_and_then_waits() {
    let mut crowd = lone(Vec2::new(0.9, 0.0));
    assert!(crowd.bite(Vec2::ZERO, 0.65).0 > 0.0);
    assert_eq!(crowd.bite(Vec2::ZERO, 0.65).0, 0.0);
    assert_eq!(lone(Vec2::new(5.0, 0.0)).bite(Vec2::ZERO, 0.65).0, 0.0);
}

#[test]
fn two_enemies_on_the_same_point_stay_finite() {
    let mut crowd = lone(Vec2::ZERO);
    crowd
        .enemies
        .push(Enemy::new(EnemyKind::Brute, Vec2::ZERO, 1.0));
    crowd.step(0.05, Vec2::ZERO, 0.65, &Ground::open(30.0));
    assert!(crowd.enemies.iter().all(|e| e.pos.length().is_finite()));
}
