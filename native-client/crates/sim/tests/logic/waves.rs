use night_watch_sim::{
    crowd::EnemyKind,
    waves::{MAX_ALIVE, hp_scale, kind_for, spawns_per_second, target_alive},
};

#[test]
fn pressure_grows_smoothly_and_is_capped() {
    assert_eq!(target_alive(0.0), 15);
    for second in 0..1200 {
        let (now, next) = (second as f32, second as f32 + 1.0);
        assert!(target_alive(next) >= target_alive(now));
        assert!(target_alive(next) - target_alive(now) <= 3);
        assert!(spawns_per_second(next) >= spawns_per_second(now));
        assert!(hp_scale(next) >= hp_scale(now));
    }
    assert_eq!(target_alive(100_000.0), MAX_ALIVE);
    assert_eq!(hp_scale(0.0), 1.0);
}

#[test]
fn tougher_kinds_unlock_over_time() {
    assert_eq!(kind_for(0.0, 0.0), EnemyKind::Shambler);
    assert_eq!(kind_for(60.0, 0.0), EnemyKind::Runner);
    assert_eq!(kind_for(120.0, 0.0), EnemyKind::Brute);
    assert_eq!(kind_for(120.0, 0.99), EnemyKind::Shambler);
}
