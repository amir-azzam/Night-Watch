use crate::crowd::EnemyKind;

pub const MAX_ALIVE: usize = 600;

pub fn target_alive(seconds: f32) -> usize {
    let wanted = 15.0 + 0.4 * seconds + seconds * seconds / 1200.0;
    (wanted as usize).min(MAX_ALIVE)
}

pub fn spawns_per_second(seconds: f32) -> f32 {
    (3.0 + seconds / 20.0).min(40.0)
}

pub fn hp_scale(seconds: f32) -> f32 {
    1.0 + seconds / 240.0
}

pub fn kind_for(seconds: f32, roll: f32) -> EnemyKind {
    if seconds >= 90.0 && roll < 0.1 {
        EnemyKind::Brute
    } else if seconds >= 30.0 && roll < 0.35 {
        EnemyKind::Runner
    } else {
        EnemyKind::Shambler
    }
}

pub fn elite_time(index: usize) -> f32 {
    if index < 5 {
        60.0 * (index as f32 + 1.0)
    } else {
        300.0 + 40.0 * (index as f32 - 4.0)
    }
}
