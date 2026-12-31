use night_watch_sim::combat::{
    AimMode, Dash, Target, Threat, ground_point, in_arc, mitigate, pick_target, segment_hits_circle,
};
use night_watch_sim::math::Vec2;

#[test]
fn armor_reduces_damage_and_zero_armor_does_not() {
    assert_eq!(mitigate(50.0, 0.0), 50.0);
    assert_eq!(mitigate(50.0, 25.0), 40.0);
}

#[test]
fn a_fast_projectile_cannot_tunnel_through_a_target() {
    let target = Vec2::new(5.0, 0.2);
    assert!(segment_hits_circle(
        Vec2::ZERO,
        Vec2::new(10.0, 0.0),
        target,
        0.3
    ));
    assert!(!segment_hits_circle(
        Vec2::ZERO,
        Vec2::new(10.0, 0.0),
        target,
        0.1
    ));
    assert!(!segment_hits_circle(
        Vec2::ZERO,
        Vec2::new(4.0, 0.0),
        target,
        0.3
    ));
    assert!(segment_hits_circle(target, target, target, 0.3));
}

#[test]
fn an_arc_hits_in_front_only_and_within_reach() {
    let hit = |at: Vec2| in_arc(Vec2::ZERO, Vec2::X, 2.0, 1.0, at, 0.3);
    assert!(hit(Vec2::new(1.5, 0.5)));
    assert!(hit(Vec2::new(2.2, 0.0)));
    assert!(!hit(Vec2::new(-1.0, 0.0)));
    assert!(!hit(Vec2::new(3.0, 0.0)));
}

#[test]
fn auto_aim_takes_the_nearest_threat_weighted_by_danger() {
    let (near, dangerous, far) = ((3.0, 1.0), (4.0, 2.0), (30.0, 9.0));
    assert_eq!(pick(10.0, &[near, far]), Some((0, true)));
    assert_eq!(pick(10.0, &[near, dangerous]), Some((1, true)));
    assert_eq!(pick(10.0, &[far]), None);
}

#[test]
fn auto_aim_takes_a_threat_in_reach_before_a_more_dangerous_one_out_of_reach() {
    let (near, dangerous) = ((3.0, 1.0), (4.0, 9.0));
    assert_eq!(pick(3.5, &[dangerous, near]), Some((1, true)));
    assert_eq!(pick(3.5, &[dangerous]), Some((0, false)));
}

fn pick(reach: f32, threats: &[(f32, f32)]) -> Option<(usize, bool)> {
    let threats = threats.iter().map(|&(x, danger)| Threat {
        at: Vec2::new(x, 0.0),
        danger,
        reach,
    });
    pick_target(Vec2::ZERO, 10.0, threats).map(|Target { index, in_reach }| (index, in_reach))
}

#[test]
fn aim_mode_toggles_between_auto_and_cursor() {
    assert_eq!(AimMode::Auto.toggled(), AimMode::Cursor);
    assert_eq!(AimMode::Cursor.toggled(), AimMode::Auto);
    assert_eq!(
        (AimMode::Auto.label(), AimMode::Cursor.label()),
        ("AUTO", "CURSOR")
    );
}

#[test]
fn dash_moves_fast_then_waits_for_its_cooldown() {
    let mut dash = Dash::default();
    assert!(dash.start(Vec2::X));
    assert!(dash.active());
    assert!(!dash.start(Vec2::X));
    assert!(dash.velocity().unwrap().x > 10.0);
    dash.tick(0.2);
    assert!(!dash.active());
    assert!(dash.ready_fraction() < 1.0);
    dash.tick(5.0);
    assert_eq!(dash.ready_fraction(), 1.0);
    assert!(dash.start(Vec2::Y));
}

#[test]
fn a_cursor_ray_lands_on_the_ground_plane() {
    let hit = ground_point([1.0, 10.0, 2.0], [0.0, -1.0, -0.5]);
    assert_eq!(hit, Some(Vec2::new(1.0, -3.0)));
    assert_eq!(ground_point([0.0, 1.0, 0.0], [0.0, 1.0, 0.0]), None);
    assert_eq!(ground_point([0.0, 1.0, 0.0], [1.0, 0.0, 0.0]), None);
}
