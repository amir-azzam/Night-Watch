use night_watch_sim::math::Vec2;

#[test]
fn lengths_and_directions() {
    let v = Vec2::new(3.0, 4.0);
    assert_eq!((v.length(), v.length_squared()), (5.0, 25.0));
    assert_eq!(v.distance(Vec2::ZERO), 5.0);
    assert!((v.normalize_or_zero().length() - 1.0).abs() < 1e-6);
    assert_eq!(Vec2::ZERO.normalize_or_zero(), Vec2::ZERO);
    assert_eq!(v.dot(Vec2::X), 3.0);
}

#[test]
fn rotation_turns_x_to_y() {
    let quarter = std::f32::consts::FRAC_PI_2;
    assert!(Vec2::X.rotated(quarter).distance(Vec2::Y) < 1e-6);
    assert!(Vec2::from_angle(quarter).distance(Vec2::Y) < 1e-6);
}

#[test]
fn a_point_is_clamped_to_the_square_arena() {
    let far = Vec2::new(9.0, -9.0);
    assert!(!far.within(2.0));
    assert_eq!(far.clamped(2.0), Vec2::new(2.0, -2.0));
    assert!(far.clamped(2.0).within(2.0));
}
