use night_watch_sim::{
    arsenal::{SharedWeapon, Slot},
    combat::AimMode,
    crowd::{Enemy, EnemyKind},
    events::EventKind,
    gpu::{GpuClass, quality},
    hero::{EMBEDDED, PLAYABLE, parse_roster},
    map::{EMBEDDED_MAPS, GameMap, Rect, WALL_BODY, parse_maps},
    math::Vec2,
    progression::{Upgrade, xp_to_next},
    run::{Input, OfferSource, Run},
    waves::elite_time,
};
use std::sync::Arc;

const DT: f32 = 1.0 / 60.0;

fn run_on(id: &str, map: GameMap) -> Run {
    let mut roster = parse_roster(EMBEDDED).unwrap().into_iter();
    let hero = roster.find(|h| h.id == id).unwrap();
    let limits = quality(GpuClass::Discrete, false).limits;
    let mut run = Run::on_map(hero, limits, 1, Arc::new(map));
    run.spawning = false;
    run
}

fn walled(height: f32) -> GameMap {
    let (min, max) = (Vec2::new(1.5, -6.0), Vec2::new(2.5, 6.0));
    GameMap::with_solids(20.0, &[(Rect { min, max }, height)])
}

fn city() -> GameMap {
    parse_maps(EMBEDDED_MAPS).unwrap().remove(0)
}

fn advance(run: &mut Run, seconds: f32, input: Input) {
    for _ in 0..(seconds / DT) as usize {
        run.step(DT, &input);
    }
}

#[test]
fn the_hero_starts_at_the_map_spawn_and_cannot_walk_or_dash_through_a_wall() {
    assert_eq!(run_on("pella", city()).player, city().spawn);
    let mut run = run_on("pella", walled(3.0));
    let input = Input {
        movement: Vec2::X,
        dash: true,
        ..Input::default()
    };
    advance(&mut run, 3.0, input);
    assert!(
        (run.player.x - (1.5 - WALL_BODY)).abs() < 1e-3,
        "{:?}",
        run.player
    );
}

#[test]
fn no_hero_attack_goes_through_a_building() {
    for id in PLAYABLE {
        for (height, blocked) in [(3.0, true), (0.6, false)] {
            let mut run = run_on(id, walled(height));
            run.aim_mode = AimMode::Cursor;
            run.player = Vec2::new(1.1, 0.0);
            let target = Vec2::new(2.85, 0.0);
            let input = Input {
                aim_offset: Some(target - run.player),
                ..Input::default()
            };
            run.hero.hitbox = 0.1;
            run.crowd
                .enemies
                .push(Enemy::new(EnemyKind::Brute, target, 1000.0));
            run.crowd.enemies[0].slow(1.0, 100.0);
            let full = run.crowd.enemies[0].hp;
            advance(&mut run, 3.0, input);
            let hurt = run.crowd.enemies[0].hp < full;
            if blocked {
                assert!(!hurt, "{id} hit through a building");
            } else if run.build.weapon(&run.hero).area > 1.2 || run.hero.weapon_range > 3.0 {
                assert!(hurt, "{id} could not hit over a low barrier");
            }
        }
    }
}

#[test]
fn auto_aim_ignores_an_enemy_behind_a_building() {
    for (height, seen) in [(3.0, false), (0.6, true)] {
        let mut run = run_on("torven", walled(height));
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Brute, Vec2::new(5.0, 0.0), 10.0));
        run.step(DT, &Input::default());
        assert_eq!(run.target.is_some(), seen);
    }
}

#[test]
fn every_new_hero_kills_in_the_open() {
    for id in ["sivra", "brontel", "ombru", "veskir", "nacreth", "tullo"] {
        let mut run = run_on(id, GameMap::open(20.0));
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Shambler, Vec2::new(1.4, 0.0), 1.0));
        advance(&mut run, 6.0, Input::default());
        assert_eq!(run.kills, 1, "{id}");
    }
}

#[test]
fn a_veskir_arrow_hits_four_in_a_line_and_not_the_fifth() {
    let mut run = run_on("veskir", GameMap::open(20.0));
    for i in 0..5 {
        let at = Vec2::new(3.0 + i as f32 * 1.3, 0.0);
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Shambler, at, 100.0));
        run.crowd.enemies[i].slow(1.0, 100.0);
    }
    let full = run.crowd.enemies[0].hp;
    advance(&mut run, 1.0, Input::default());
    let struck: Vec<bool> = run.crowd.enemies.iter().map(|e| e.hp < full).collect();
    assert_eq!(struck, [true, true, true, true, false]);
    let first = full - run.crowd.enemies[0].hp;
    assert!(first <= 150.0, "one arrow hit twice: {first}");
}

#[test]
fn a_nacreth_canister_slows_the_crowd() {
    let mut run = run_on("nacreth", GameMap::open(20.0));
    run.crowd
        .enemies
        .push(Enemy::new(EnemyKind::Brute, Vec2::new(4.0, 0.0), 100.0));
    advance(&mut run, 0.6, Input::default());
    assert!(run.crowd.enemies[0].slowed());
}

#[test]
fn enemies_spawn_on_open_reachable_ground_of_the_real_maps() {
    for map in parse_maps(EMBEDDED_MAPS).unwrap() {
        let mut run = run_on("pella", map);
        run.hero.weapon_range = 0.0;
        run.spawning = true;
        while run.seconds < 30.0 {
            let known = run.crowd.enemies.len();
            run.step(0.05, &Input::default());
            run.hp = run.max_hp();
            for enemy in run.crowd.enemies.iter().skip(known) {
                assert!(!run.ground.map.blocked(enemy.pos, WALL_BODY * 0.9));
                assert!(run.ground.reaches(enemy.pos));
                assert!(enemy.pos.distance(run.player) > 8.0);
            }
        }
        assert!(run.crowd.enemies.len() > 15);
    }
}

#[test]
fn the_stress_crowd_of_4000_fits_between_the_buildings() {
    let mut run = run_on("pella", city());
    run.set_stress(Some(4000));
    assert_eq!(run.crowd.enemies.len(), 4000);
    let inside = |run: &Run| {
        let map = &run.ground.map;
        let blocked = |e: &&Enemy| map.blocked(e.pos, WALL_BODY * 0.9);
        run.crowd.enemies.iter().filter(blocked).count()
    };
    assert_eq!(inside(&run), 0);
    let walk = Input {
        movement: Vec2::X,
        ..Input::default()
    };
    advance(&mut run, 1.0, walk);
    assert_eq!(inside(&run), 0);
    assert_eq!(run.crowd.enemies.len(), 4000);
    assert!(run.ground.builds() > 5);
}

#[test]
fn a_timed_elite_arrives_and_its_access_card_opens_a_pick() {
    assert_eq!(
        [0, 1, 4, 5, 6].map(elite_time),
        [60.0, 120.0, 300.0, 340.0, 380.0]
    );
    let mut run = run_on("pella", GameMap::open(20.0));
    run.hero.weapon_range = 0.0;
    run.spawning = true;
    let elites = |run: &Run| {
        let elite = |e: &&Enemy| e.kind == EnemyKind::Elite;
        run.crowd.enemies.iter().filter(elite).count()
    };
    run.seconds = 59.8;
    assert_eq!(elites(&run), 0);
    while run.seconds < 60.2 {
        run.step(DT, &Input::default());
    }
    assert_eq!(elites(&run), 1);
    run.spawning = false;
    run.crowd.enemies.retain(|e| e.kind == EnemyKind::Elite);
    run.crowd.enemies[0].pos = run.player + Vec2::new(3.0, 0.0);
    run.crowd.enemies[0].hp = 0.0;
    run.step(DT, &Input::default());
    assert_eq!(run.access_cards.len(), 1);
    advance(
        &mut run,
        1.0,
        Input {
            movement: Vec2::X,
            ..Input::default()
        },
    );
    assert!(run.access_cards.is_empty());
    assert_eq!(run.offer_source, OfferSource::Access);
    assert!(run.offer.is_some());
}

#[test]
fn an_access_card_evolves_a_ready_weapon() {
    let mut run = run_on("pella", GameMap::open(20.0));
    (0..4).for_each(|_| run.build.apply(Upgrade::Weapon));
    run.build.apply(Upgrade::Area);
    let before = run.build.weapon(&run.hero);
    run.access_cards.push(run.player);
    run.step(DT, &Input::default());
    assert_eq!(run.offer.unwrap()[0], Upgrade::Evolve(Slot::Signature));
    run.choose(0);
    assert!(run.build.weapon(&run.hero).damage > before.damage);
}

#[test]
fn a_level_up_and_an_access_card_open_one_after_the_other() {
    let mut run = run_on("pella", GameMap::open(20.0));
    run.access_cards.push(run.player);
    run.drop_orb(run.player, xp_to_next(1));
    run.step(DT, &Input::default());
    assert_eq!(run.offer_source, OfferSource::Level);
    run.choose(0);
    assert_eq!(run.offer_source, OfferSource::Access);
    run.choose(0);
    assert!(run.offer.is_none());
}

#[test]
fn an_elite_slam_warns_first_and_a_step_away_is_safe() {
    let hit = |movement: Vec2| {
        let mut run = run_on("pella", GameMap::open(20.0));
        run.hero.weapon_range = 0.0;
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Elite, Vec2::new(1.7, 0.0), 100.0));
        run.step(DT, &Input::default());
        assert_eq!(run.slams.len(), 1);
        assert_eq!(run.hp, run.max_hp());
        let input = Input {
            movement,
            ..Input::default()
        };
        advance(&mut run, 1.2, input);
        run.hp < run.max_hp()
    };
    assert!(hit(Vec2::ZERO));
    assert!(!hit(-Vec2::X));
}

fn until_event(run: &mut Run, kind: EventKind) {
    run.spawning = true;
    run.hero.weapon_range = 0.0;
    while run.event().is_none_or(|event| event.kind != kind) {
        run.step(0.05, &Input::default());
        run.hp = run.max_hp();
        run.offer = None;
        assert!(run.seconds < 130.0, "no {kind:?}");
    }
}

#[test]
fn holding_the_zone_on_the_real_city_pays_at_once() {
    let mut run = run_on("pella", city());
    until_event(&mut run, EventKind::Hold);
    let zone = run.event().unwrap().at;
    assert!(run.ground.reaches(zone));
    run.spawning = false;
    run.crowd.enemies.clear();
    run.access_cards.clear();
    run.drop_orb(run.player + Vec2::new(9.0, 0.0), 1);
    run.player = zone;
    while run.event().is_some() {
        run.step(DT, &Input::default());
    }
    assert_eq!(run.offer_source, OfferSource::Access);
    assert!(run.offer.is_some());
    run.choose(0);
    advance(&mut run, 4.0, Input::default());
    assert!(run.orbs.is_empty(), "the reward did not pull the XP");
}

#[test]
fn killing_the_hunted_elite_pays_at_once() {
    let mut run = run_on("pella", city());
    until_event(&mut run, EventKind::Hunt);
    run.spawning = false;
    run.access_cards.clear();
    let hunted = run.crowd.enemies.iter().position(|e| e.hunted).unwrap();
    assert_eq!(run.crowd.enemies[hunted].kind, EnemyKind::Elite);
    run.crowd.enemies[hunted].hp = 0.0;
    run.step(DT, &Input::default());
    run.step(DT, &Input::default());
    assert!(run.event().is_none());
    assert_eq!(run.offer_source, OfferSource::Access);
    assert!(run.offer.is_some() && run.access_cards.is_empty());
}

fn five_city_minutes(id: &str, seed: usize) {
    let mut run = run_on(id, city());
    run.spawning = true;
    let mut frame = seed;
    while run.seconds < 300.0 {
        frame += 1;
        let input = Input {
            movement: Vec2::from_angle(run.seconds * 0.35 + seed as f32),
            dash: frame.is_multiple_of(90),
            aim_offset: None,
        };
        run.step(0.05, &input);
        run.hp = run.max_hp();
        if run.offer.is_some() {
            run.choose(frame % 3);
        }
        assert!(!run.ground.map.blocked(run.player, WALL_BODY * 0.9), "{id}");
    }
    assert!(run.kills > 100, "{id} {}", run.kills);
    assert!(run.level > 5, "{id} {}", run.level);
}

#[test]
fn a_five_minute_city_run_never_breaks_for_any_hero() {
    std::thread::scope(|threads| {
        for (seed, id) in PLAYABLE.into_iter().enumerate() {
            threads.spawn(move || five_city_minutes(id, seed));
        }
    });
}

#[test]
fn stress_mode_ends_when_the_hero_is_walled_in() {
    let wall = |x0: f32, y0: f32, x1: f32, y1: f32| {
        let (min, max) = (Vec2::new(x0, y0), Vec2::new(x1, y1));
        (Rect { min, max }, 3.0)
    };
    let box_around_the_spawn = [
        wall(-2.0, -2.0, 2.0, -1.0),
        wall(-2.0, 1.0, 2.0, 2.0),
        wall(-2.0, -2.0, -1.0, 2.0),
        wall(1.0, -2.0, 2.0, 2.0),
    ];
    let mut run = run_on("pella", GameMap::with_solids(20.0, &box_around_the_spawn));
    run.set_stress(Some(400));
    assert_eq!(run.crowd.enemies.len(), 400);
    advance(&mut run, 0.2, Input::default());
}

#[test]
fn a_returning_hook_does_not_fly_through_a_building() {
    let hurt = |height: f32| {
        let mut run = run_on("pella", walled(height));
        run.hero.weapon_range = 0.0;
        run.build.apply(Upgrade::Arm(SharedWeapon::HookBlade));
        run.player = Vec2::new(0.0, 0.0);
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Brute, Vec2::new(-2.0, 0.0), 1000.0));
        run.step(DT, &Input::default());
        assert_eq!(run.shots.len(), 1);
        run.crowd.enemies[0].pos = Vec2::new(3.4, 0.0);
        let full = run.crowd.enemies[0].hp;
        for _ in 0..90 {
            run.player = Vec2::new(8.0, 0.0);
            run.crowd.enemies[0].pos = Vec2::new(3.4, 0.0);
            run.step(DT, &Input::default());
            run.shots.truncate(1);
        }
        full - run.crowd.enemies[0].hp
    };
    let (open, closed) = (hurt(0.6), hurt(3.0));
    assert_eq!(closed, 0.0);
    assert!(open > 0.0);
}

#[test]
fn old_access_cards_come_to_the_hero_when_too_many_lie_around() {
    let mut run = run_on("pella", GameMap::open(20.0));
    run.hero.weapon_range = 0.0;
    for index in 0..9 {
        let mut elite = Enemy::new(EnemyKind::Elite, Vec2::new(15.0, index as f32), 1.0);
        elite.hp = 0.0;
        run.crowd.enemies.push(elite);
    }
    run.step(DT, &Input::default());
    assert_eq!(run.access_cards.len(), 8);
    assert_eq!(run.offer_source, OfferSource::Access);
    assert!(run.offer.is_some());
}
