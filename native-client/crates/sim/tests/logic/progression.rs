use night_watch_sim::{
    arsenal::SharedWeapon,
    crowd::{Enemy, EnemyKind},
    gpu::{GpuClass, quality},
    hero::{EMBEDDED, Hero, WeaponLevel, parse_roster},
    math::Vec2,
    progression::{Build, Upgrade, card, offer, xp_to_next},
    rng::Rng,
    run::{Input, Run},
};

fn hero(id: &str) -> Hero {
    parse_roster(EMBEDDED)
        .unwrap()
        .into_iter()
        .find(|h| h.id == id)
        .unwrap()
}

#[test]
fn each_level_costs_more_xp() {
    assert_eq!(xp_to_next(1), 5);
    assert!((1..40).all(|l| xp_to_next(l + 1) > xp_to_next(l)));
}

#[test]
fn a_new_build_matches_the_json_numbers() {
    let pella = hero("pella");
    let build = Build::default();
    assert_eq!(build.weapon(&pella), pella.levels[0]);
    assert_eq!(build.max_hp(&pella), 1000.0);
    assert_eq!(build.move_speed(&pella), 4.55);
}

#[test]
fn upgrades_scale_the_numbers() {
    let pella = hero("pella");
    let mut build = Build::default();
    build.apply(Upgrade::Power);
    assert!((build.weapon(&pella).damage - 24.0 * 1.15).abs() < 1e-4);
    build.apply(Upgrade::Haste);
    assert!((build.weapon(&pella).cooldown - 2.5 * 0.92).abs() < 1e-4);
    build.apply(Upgrade::Vigor);
    assert!((build.max_hp(&pella) - 1120.0).abs() < 1e-3);
    build.apply(Upgrade::Plating);
    assert_eq!(build.armor(&pella), 8.0);
    build.apply(Upgrade::Swift);
    assert!((build.move_speed(&pella) - 4.55 * 1.06).abs() < 1e-4);
    build.apply(Upgrade::Magnet);
    assert!((build.pickup_radius(&pella) - 1.3).abs() < 1e-4);
}

#[test]
fn weapon_levels_stop_at_the_last_json_level() {
    let pella = hero("pella");
    let mut build = Build::default();
    for _ in 0..10 {
        build.apply(Upgrade::Weapon);
    }
    assert_eq!(build.weapon(&pella), pella.levels[4]);
    let mut rng = Rng::new(7);
    assert!((0..200).all(|_| !offer(&pella, &build, &mut rng).contains(&Upgrade::Weapon)));
}

#[test]
fn an_offer_is_three_different_cards() {
    let pella = hero("pella");
    let mut rng = Rng::new(3);
    for _ in 0..200 {
        let [a, b, c] = offer(&pella, &Build::default(), &mut rng);
        assert!(a != b && b != c && a != c);
    }
}

#[test]
fn a_hero_with_tiny_stats_still_gets_three_different_cards() {
    let mut tiny = hero("pella");
    tiny.max_hp = 1e-3;
    tiny.move_speed = 1e-4;
    tiny.pickup_radius = 1e-3;
    tiny.levels = vec![WeaponLevel {
        cooldown: 0.05,
        count: 1,
        damage: 1e-3,
        area: 0.05,
    }];
    let mut rng = Rng::new(3);
    for _ in 0..200 {
        let offered = offer(&tiny, &Build::default(), &mut rng);
        let [a, b, c] = offered;
        assert!(a != b && b != c && a != c);
        assert!(!offered.contains(&Upgrade::Weapon));
    }
}

#[test]
fn cards_show_computed_now_and_next_numbers() {
    let pella = hero("pella");
    let power = card(&pella, &Build::default(), Upgrade::Power);
    assert_eq!(power.change, "Now: 24 damage -> Next: 27.6 damage");
    let weapon = card(&pella, &Build::default(), Upgrade::Weapon);
    assert_eq!(weapon.tag, "WEAPON");
    assert_eq!(
        weapon.change,
        "Now: 3 x 24 every 2.50s -> Next: 4 x 26 every 2.30s"
    );
}

#[test]
fn rng_is_repeatable_and_stays_in_range() {
    let (mut a, mut b) = (Rng::new(9), Rng::new(9));
    for _ in 0..1000 {
        let x = a.unit();
        assert_eq!(x, b.unit());
        assert!((0.0..1.0).contains(&x));
        assert!(a.below(5) < 5);
        b.below(5);
    }
}

const TICK: f32 = 0.001;
const ONE_DECIMAL: f32 = 0.051;
const TWO_DECIMALS: f32 = 0.0075;

fn trial(hero: &Hero, build: &Build) -> Run {
    let mut hero = hero.clone();
    hero.crit_chance = 0.0;
    let mut run = Run::new(hero, quality(GpuClass::Discrete, false).limits, 1);
    run.spawning = false;
    run.build = build.clone();
    run
}

fn fought_volley(hero: &Hero, build: &Build) -> (f32, f32, f32) {
    let mut run = trial(hero, build);
    run.hp = 1e6;
    for index in 0..10 {
        let at = Vec2::from_angle(index as f32 * std::f32::consts::TAU / 10.0) * 5.0;
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Brute, at, 10.0));
    }
    let health = |run: &Run| run.crowd.enemies.iter().map(|e| e.hp).sum::<f32>();
    let full = health(&run);
    run.step(TICK, &Input::default());
    let (count, fired) = (run.shots.len() as f32, run.seconds);
    while !run.shots.is_empty() {
        run.step(TICK, &Input::default());
    }
    let damage = (full - health(&run)) / count;
    while run.shots.is_empty() {
        run.step(TICK, &Input::default());
    }
    (count, damage, run.seconds - fired)
}

fn healed_to(hero: &Hero, build: &Build) -> f32 {
    let mut run = trial(hero, build);
    run.hp = 1e6;
    run.drop_orb(Vec2::ZERO, xp_to_next(1));
    run.step(TICK, &Input::default());
    assert!(run.offer.is_some());
    run.hp
}

fn armor_felt(hero: &Hero, build: &Build) -> f32 {
    let bitten = || {
        let mut run = trial(hero, build);
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Brute, Vec2::new(1.0, 0.0), 1000.0));
        run
    };
    let raw = bitten().crowd.bite(Vec2::ZERO, hero.hitbox).0;
    let mut run = bitten();
    let full = run.hp;
    run.step(TICK, &Input::default());
    raw * 100.0 / (full - run.hp) - 100.0
}

fn walked_speed(hero: &Hero, build: &Build) -> f32 {
    let mut run = trial(hero, build);
    let input = Input {
        movement: Vec2::X,
        ..Input::default()
    };
    for _ in 0..500 {
        run.step(TICK, &input);
    }
    run.player.x / run.seconds
}

fn pulled_from(hero: &Hero, build: &Build) -> f32 {
    let mut run = trial(hero, build);
    let places: Vec<Vec2> = (0..400).map(|i| Vec2::new(i as f32 * 0.01, 0.0)).collect();
    for &at in &places {
        run.drop_orb(at, 0);
    }
    run.step(TICK, &Input::default());
    places
        .into_iter()
        .filter(|&at| run.orbs.iter().all(|orb| orb.pos != at))
        .map(Vec2::length)
        .fold(0.0, f32::max)
}

fn shot_area(hero: &Hero, build: &Build) -> f32 {
    let mut run = trial(hero, build);
    run.crowd
        .enemies
        .push(Enemy::new(EnemyKind::Brute, Vec2::new(5.0, 0.0), 10.0));
    run.step(TICK, &Input::default());
    run.shots[0].area
}

fn crit_percent(hero: &Hero, build: &Build) -> f32 {
    let mut run = trial(hero, build);
    run.hero.crit_chance = hero.crit_chance;
    let rolls = 20_000;
    let crits = (0..rolls).filter(|_| run.roll_damage(1.0) > 1.0).count();
    crits as f32 * 100.0 / rolls as f32
}

fn fire_seconds(build: &Build) -> f32 {
    let mut armed = build.clone();
    armed.apply(Upgrade::Arm(SharedWeapon::FireArrows));
    let base = SharedWeapon::FireArrows.level(1).duration;
    armed.arm(SharedWeapon::FireArrows).unwrap().duration / base
}

fn healed_in_a_second(hero: &Hero, build: &Build) -> f32 {
    let mut run = trial(hero, build);
    run.hp = 100.0;
    for _ in 0..1000 {
        run.step(TICK, &Input::default());
    }
    run.hp - 100.0
}

fn measured(hero: &Hero, build: &Build, upgrade: Upgrade) -> Vec<(f32, f32)> {
    let (count, damage, cooldown) = fought_volley(hero, build);
    match upgrade {
        Upgrade::Weapon => vec![
            (count, 0.0),
            (damage, ONE_DECIMAL),
            (cooldown, TWO_DECIMALS),
        ],
        Upgrade::Power => vec![(damage, ONE_DECIMAL)],
        Upgrade::Haste => vec![(cooldown, TWO_DECIMALS)],
        Upgrade::Vigor => vec![(healed_to(hero, build), ONE_DECIMAL)],
        Upgrade::Plating => vec![(armor_felt(hero, build), ONE_DECIMAL)],
        Upgrade::Swift => vec![(walked_speed(hero, build), TWO_DECIMALS)],
        Upgrade::Magnet => vec![(pulled_from(hero, build), ONE_DECIMAL + 0.01)],
        Upgrade::Area => vec![(shot_area(hero, build), TWO_DECIMALS)],
        Upgrade::Crit => vec![(crit_percent(hero, build), 3.0)],
        Upgrade::Duration => vec![(fire_seconds(build), TWO_DECIMALS)],
        Upgrade::Regen => vec![(healed_in_a_second(hero, build), ONE_DECIMAL)],
        other => panic!("{other:?} is not a passive"),
    }
}

fn shown(text: &str) -> Vec<f32> {
    text.split_whitespace()
        .filter_map(|word| word.trim_end_matches(['s', '%', 'x']).parse().ok())
        .collect()
}

#[test]
fn card_numbers_match_what_the_simulation_does() {
    for hero in [hero("torven"), hero("pella")] {
        for upgrade in Upgrade::ALL {
            let mut build = Build::default();
            let text = card(&hero, &build, upgrade);
            assert!(!text.tag.is_empty() && !text.line.is_empty());
            let (now, next) = text.change.split_once(" -> ").unwrap();
            assert_ne!(shown(now), shown(next), "{upgrade:?}");
            for side in [now, next] {
                let real = measured(&hero, &build, upgrade);
                let printed = shown(side);
                assert_eq!(printed.len(), real.len(), "{side}");
                for (number, (value, tolerance)) in printed.into_iter().zip(real) {
                    assert!(
                        (number - value).abs() <= tolerance,
                        "{} {upgrade:?}: \"{side}\" but the fight gave {value}",
                        hero.id
                    );
                }
                build.apply(upgrade);
            }
        }
    }
}

#[test]
fn a_very_long_run_still_has_three_useful_cards() {
    let torven = hero("torven");
    let mut build = Build::default();
    let mut rng = Rng::new(5);
    for _ in 0..500 {
        let offered = offer(&torven, &build, &mut rng);
        for upgrade in offered {
            let text = card(&torven, &build, upgrade).change;
            let (now, next) = text.split_once(" -> ").unwrap();
            assert_ne!(now.replace("Now", "Next"), next, "{upgrade:?}");
        }
        build.apply(offered[0]);
    }
    assert!(build.weapon(&torven).cooldown >= 0.05);
    assert!(build.move_speed(&torven) <= 8.0);
}
