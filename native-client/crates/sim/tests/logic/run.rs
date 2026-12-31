use night_watch_sim::math::Vec2;
use night_watch_sim::{
    combat::AimMode,
    crowd::{Enemy, EnemyKind},
    gpu::{GpuClass, Limits, quality},
    hero::{EMBEDDED, parse_roster},
    run::{ARENA_HALF, Input, Run},
    waves::target_alive,
};

const DT: f32 = 1.0 / 60.0;

fn limits() -> Limits {
    quality(GpuClass::Integrated, false).limits
}

fn run(id: &str) -> Run {
    let hero = parse_roster(EMBEDDED)
        .unwrap()
        .into_iter()
        .find(|h| h.id == id)
        .unwrap();
    let mut run = Run::new(hero, limits(), 1);
    run.spawning = false;
    run
}

fn advance(run: &mut Run, seconds: f32, input: Input) {
    for _ in 0..(seconds / DT) as usize {
        run.step(DT, &input);
    }
}

#[test]
fn movement_is_immediate_normalised_and_stays_in_the_arena() {
    let mut run = run("pella");
    let input = Input {
        movement: Vec2::new(1.0, 1.0),
        ..Input::default()
    };
    run.step(DT, &input);
    assert!((run.player.length() - 4.55 * DT).abs() < 1e-5);
    advance(&mut run, 30.0, input);
    assert!(run.player.within(ARENA_HALF));
}

#[test]
fn every_attack_style_kills_and_the_kill_drops_xp() {
    for id in ["pella", "torven", "dorrum", "kestil"] {
        let mut run = run(id);
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Shambler, Vec2::new(1.6, 0.0), 1.0));
        advance(&mut run, 6.0, Input::default());
        assert_eq!(run.kills, 1, "{id}");
        assert!(run.gold > 0);
        assert!(run.xp > 0 || !run.orbs.is_empty(), "{id}");
    }
}

#[test]
fn cursor_aim_faces_the_cursor() {
    let mut run = run("torven");
    run.aim_mode = AimMode::Cursor;
    let input = Input {
        aim_offset: Some(Vec2::new(0.0, -9.0)),
        ..Input::default()
    };
    advance(&mut run, 0.5, input);
    assert!(run.facing.y < -0.99);
    assert!(run.shots.iter().all(|s| s.velocity.y < 0.0));
    assert!(!run.shots.is_empty());
}

#[test]
fn cursor_aim_is_measured_from_where_the_hero_stands_after_moving() {
    for dash in [false, true] {
        let mut run = run("torven");
        run.aim_mode = AimMode::Cursor;
        let input = Input {
            movement: Vec2::X,
            dash,
            aim_offset: Some(Vec2::new(0.0, -2.0)),
        };
        for _ in 0..5 {
            run.step(0.05, &input);
            assert!(run.facing.distance(-Vec2::Y) < 1e-5, "{:?}", run.facing);
        }
        assert!(run.player.x > 1.0);
    }
}

#[test]
fn a_tiny_burst_range_does_not_stop_the_game() {
    let mut run = run("pella");
    run.aim_mode = AimMode::Cursor;
    run.hero.weapon_range = 0.1;
    let input = Input {
        aim_offset: Some(Vec2::new(5.0, 0.0)),
        ..Input::default()
    };
    run.step(DT, &input);
    assert!(run.effects.len() + run.shots.len() >= 3);
}

#[test]
fn a_distant_runner_never_stops_a_melee_hit_on_a_close_enemy() {
    let mut run = run("kestil");
    for (kind, at) in [
        (EnemyKind::Shambler, Vec2::new(-1.5, 0.0)),
        (EnemyKind::Runner, Vec2::new(0.0, 2.0)),
    ] {
        run.crowd.enemies.push(Enemy::new(kind, at, 100.0));
    }
    let full: Vec<f32> = run.crowd.enemies.iter().map(|e| e.hp).collect();
    run.step(DT, &Input::default());
    assert!(run.crowd.enemies[0].hp < full[0]);
    assert_eq!(run.crowd.enemies[1].hp, full[1]);
    assert!(run.facing.x < -0.99);
}

#[test]
fn auto_aim_faces_a_seen_enemy_before_it_is_in_reach() {
    let mut run = run("kestil");
    run.crowd
        .enemies
        .push(Enemy::new(EnemyKind::Runner, Vec2::new(0.0, 3.5), 100.0));
    let full = run.crowd.enemies[0].hp;
    run.step(DT, &Input::default());
    assert!(run.facing.y > 0.99);
    assert!(run.effects.is_empty());
    assert_eq!(run.crowd.enemies[0].hp, full);
}

#[test]
fn nearby_orbs_magnetise_and_a_level_up_freezes_combat() {
    let mut run = run("pella");
    for _ in 0..6 {
        run.drop_orb(Vec2::new(0.8, 0.0), 1);
    }
    advance(&mut run, 1.0, Input::default());
    assert_eq!(run.level, 2);
    assert!(run.offer.is_some());
    let frozen = run.seconds;
    advance(&mut run, 1.0, Input::default());
    assert_eq!(run.seconds, frozen);
    assert!(!run.choose(3));
    assert!(run.choose(0));
    assert!(run.offer.is_none());
    advance(&mut run, 0.1, Input::default());
    assert!(run.seconds > frozen);
}

#[test]
fn contact_damage_ends_the_run_but_a_dash_is_safe() {
    let mut run = run("kestil");
    let full = run.hp;
    for _ in 0..6 {
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Brute, Vec2::new(0.9, 0.0), 1000.0));
    }
    let dash = Input {
        dash: true,
        ..Input::default()
    };
    run.step(DT, &dash);
    assert_eq!(run.hp, full);
    advance(&mut run, 60.0, Input::default());
    assert!(run.is_over());
    assert_eq!(run.hp, 0.0);
}

#[test]
fn normal_play_fills_the_wave_target_and_never_passes_it_or_the_budget() {
    for budget in [limits().enemies, 12] {
        let mut hero = run("pella").hero;
        hero.weapon_range = 0.0;
        let cap = Limits {
            enemies: budget,
            ..limits()
        };
        let mut run = Run::new(hero, cap, 1);
        let regulars = |run: &Run| {
            let regular = |e: &&Enemy| e.kind != EnemyKind::Elite;
            run.crowd.enemies.iter().filter(regular).count()
        };
        let ceiling = |run: &Run| target_alive(run.seconds).min(budget);
        while run.seconds < 60.0 {
            run.step(DT, &Input::default());
            run.hp = run.max_hp();
            assert!(regulars(&run) <= ceiling(&run), "{}", run.seconds);
        }
        assert_eq!(run.kills, 0);
        assert_eq!(regulars(&run), ceiling(&run));
    }
}

#[test]
fn stress_mode_holds_the_count_and_never_touches_records() {
    let mut run = run("pella");
    assert!(run.counts_for_records());
    run.set_stress(Some(400));
    advance(&mut run, 5.0, Input::default());
    assert_eq!(run.crowd.enemies.len(), 400);
    assert_eq!(run.hp, run.max_hp());
    assert!(run.offer.is_none());
    assert_eq!((run.kills, run.gold), (0, 0));
    run.set_stress(Some(10));
    advance(&mut run, 0.1, Input::default());
    assert_eq!(run.crowd.enemies.len(), 10);
    run.set_stress(None);
    assert_eq!(run.stress(), None);
    assert!(run.crowd.enemies.is_empty());
    assert!(!run.counts_for_records());
}

#[test]
fn every_bench_stage_starts_fresh_with_the_first_stage_enemy_mix() {
    const SEED: u64 = 7;
    const COUNT: usize = 400;
    let kinds =
        |run: &Run| -> Vec<EnemyKind> { run.crowd.enemies.iter().map(|e| e.kind).collect() };

    let mut run = run("pella");
    run.aim_mode = AimMode::Cursor;
    run.start_stage(COUNT, SEED);
    let first_mix = kinds(&run);
    assert_eq!(first_mix, [EnemyKind::Shambler; COUNT]);

    advance(&mut run, 95.0, Input::default());
    assert!(run.seconds > 90.0);
    run.set_stress(Some(COUNT));
    assert_ne!(kinds(&run), first_mix);

    run.start_stage(COUNT, SEED);
    assert_eq!(run.seconds, 0.0);
    assert_eq!(kinds(&run), first_mix);
    assert_eq!(run.stress(), Some(COUNT));
    assert_eq!(run.aim_mode, AimMode::Cursor);
    assert_eq!(run.hero.id, "pella");
    assert!(run.shots.is_empty() && run.effects.is_empty());
}

#[test]
fn a_dash_covers_more_ground_than_walking() {
    let walk = Input {
        movement: Vec2::X,
        ..Input::default()
    };
    let dash = Input { dash: true, ..walk };
    let (mut slow, mut fast) = (run("pella"), run("pella"));
    advance(&mut slow, 0.2, walk);
    advance(&mut fast, 0.2, dash);
    assert!(fast.player.x > slow.player.x * 2.0);
    assert!(fast.dash_ready() < 1.0);
}

#[test]
fn auto_aim_marks_its_target_and_faces_it() {
    let mut run = run("torven");
    run.crowd
        .enemies
        .push(Enemy::new(EnemyKind::Brute, Vec2::new(0.0, 6.0), 100.0));
    run.step(DT, &Input::default());
    assert!(run.target.unwrap().y > 5.0);
    assert!(run.facing.y > 0.99);
}

#[test]
fn auto_aim_holds_fire_with_no_enemy_in_range() {
    let mut run = run("torven");
    advance(&mut run, 1.0, Input::default());
    assert!(run.shots.is_empty());
    assert_eq!(run.target, None);
}

#[test]
fn a_bolt_stops_at_the_first_enemy_in_its_path() {
    let mut run = run("torven");
    for x in [3.0, 5.0] {
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Brute, Vec2::new(x, 0.0), 100.0));
    }
    let far = run.crowd.enemies[1].hp;
    advance(&mut run, 1.0, Input::default());
    assert!(run.crowd.enemies[0].hp < far);
    assert_eq!(run.crowd.enemies[1].hp, far);
}

#[test]
fn pools_stay_inside_their_budget_and_no_xp_is_lost() {
    let mut run = run("pella");
    let cap = limits();
    for i in 0..cap.orbs * 3 {
        run.drop_orb(Vec2::new(20.0, i as f32 * 0.01), 2);
    }
    assert_eq!(run.orbs.len(), cap.orbs);
    let total: u32 = run.orbs.iter().map(|o| o.value).sum();
    assert_eq!(total as usize, cap.orbs * 6);
}

#[test]
fn a_ten_minute_run_never_leaks_or_breaks_and_keeps_levelling() {
    let mut run = run("torven");
    run.spawning = true;
    let cap = limits();
    let mut frame = 0;
    while run.seconds < 600.0 {
        frame += 1;
        let nearest = run
            .orbs
            .iter()
            .map(|orb| orb.pos - run.player)
            .min_by(|a, b| a.length().total_cmp(&b.length()));
        let input = Input {
            movement: nearest.unwrap_or(-run.player),
            dash: frame % 90 == 0,
            aim_offset: None,
        };
        run.step(0.05, &input);
        run.hp = run.max_hp();
        if run.offer.is_some() {
            run.choose(frame % 3);
        }
        assert!(run.crowd.enemies.len() <= cap.enemies);
        assert!(run.shots.len() <= cap.shots);
        assert!(run.orbs.len() <= cap.orbs);
        assert!(run.effects.len() <= cap.effects);
        assert!(run.player.within(ARENA_HALF) && run.player.length().is_finite());
    }
    assert!(run.kills > 500, "{}", run.kills);
    assert!(run.level > 10, "{}", run.level);
}

#[test]
fn a_level_up_heals_a_tenth_of_max_hp_but_never_above_it() {
    for (hp, healed) in [(200.0, 300.0), (980.0, 1000.0)] {
        let mut run = run("pella");
        run.hp = hp;
        run.drop_orb(Vec2::new(0.1, 0.0), 5);
        run.step(DT, &Input::default());
        assert!(run.offer.is_some());
        assert_eq!(run.hp, healed);
    }
}

#[test]
fn a_long_frame_or_a_bad_frame_time_is_clamped() {
    let mut run = run("pella");
    run.step(30.0, &Input::default());
    assert!(run.seconds <= 0.1);
    run.step(f32::NAN, &Input::default());
    run.step(-1.0, &Input::default());
    assert!(run.seconds.is_finite() && run.seconds <= 0.1);
}

#[test]
fn enemies_spawn_away_from_the_player_even_in_a_corner() {
    let mut run = run("pella");
    run.spawning = true;
    run.player = Vec2::new(ARENA_HALF, ARENA_HALF);
    for _ in 0..120 {
        let known = run.crowd.enemies.len();
        run.step(DT, &Input::default());
        for enemy in run.crowd.enemies.iter().skip(known) {
            assert!(enemy.pos.distance(run.player) > 8.0);
        }
    }
    assert!(!run.crowd.enemies.is_empty());
}
