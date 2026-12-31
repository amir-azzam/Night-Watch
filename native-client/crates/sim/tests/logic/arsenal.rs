use night_watch_sim::{
    arsenal::{SharedWeapon, Slot, signature_evolution},
    crowd::{Enemy, EnemyKind},
    gpu::{GpuClass, quality},
    hero::{EMBEDDED, Hero, PLAYABLE, parse_roster},
    math::Vec2,
    progression::{Build, Upgrade, access_offer, card, offer},
    rng::Rng,
    run::{Input, Run},
};

const DT: f32 = 1.0 / 60.0;

fn hero(id: &str) -> Hero {
    let mut roster = parse_roster(EMBEDDED).unwrap().into_iter();
    roster.find(|h| h.id == id).unwrap()
}

fn built(upgrades: &[(Upgrade, usize)]) -> Build {
    let mut build = Build::default();
    for &(upgrade, times) in upgrades {
        (0..times).for_each(|_| build.apply(upgrade));
    }
    build
}

#[test]
fn a_weapon_evolves_only_when_maxed_with_its_paired_passive() {
    let pella = hero("pella");
    let paired = signature_evolution("pella").unwrap().paired;
    let ready = |build: &Build| build.ready_evolutions(&pella);
    assert!(ready(&built(&[(Upgrade::Weapon, 4)])).is_empty());
    assert!(ready(&built(&[(Upgrade::Weapon, 3), (paired, 1)])).is_empty());
    let mut build = built(&[(Upgrade::Weapon, 4), (paired, 1)]);
    assert_eq!(ready(&build), [Slot::Signature]);
    let before = build.weapon(&pella);
    build.apply(Upgrade::Evolve(Slot::Signature));
    let after = build.weapon(&pella);
    assert!(after.damage > before.damage && after.cooldown < before.cooldown);
    assert_eq!(after.count, before.count + 1);
    assert!(ready(&build).is_empty());
}

#[test]
fn every_shared_weapon_grows_to_rank_five_and_then_evolves() {
    let pella = hero("pella");
    for weapon in SharedWeapon::ALL {
        let mut build = Build::default();
        assert_eq!(build.arm(weapon), None);
        for rank in 1..=5 {
            build.apply(Upgrade::Arm(weapon));
            assert_eq!(build.arm(weapon), Some(weapon.level(rank)));
        }
        assert!(build.ready_evolutions(&pella).is_empty());
        build.apply(weapon.paired());
        assert_eq!(build.ready_evolutions(&pella), [Slot::Shared(weapon)]);
        let before = build.arm(weapon).unwrap();
        build.apply(Upgrade::Evolve(Slot::Shared(weapon)));
        let after = build.arm(weapon).unwrap();
        assert!(after.damage > before.damage, "{weapon:?}");
        assert_ne!(weapon.name(), weapon.evolved_name());
    }
}

#[test]
fn every_hero_has_an_evolution_that_makes_the_weapon_stronger() {
    for id in PLAYABLE {
        let hero = hero(id);
        let paired = signature_evolution(id).unwrap().paired;
        let mut build = built(&[(Upgrade::Weapon, 4), (paired, 1)]);
        let rate = |build: &Build| {
            let weapon = build.weapon(&hero);
            weapon.damage * weapon.count as f32 / weapon.cooldown
        };
        let before = rate(&build);
        build.apply(Upgrade::Evolve(Slot::Signature));
        assert!(rate(&build) > before * 1.2, "{id}");
    }
}

#[test]
fn an_access_card_always_offers_a_ready_evolution_and_a_level_up_never_does() {
    let pella = hero("pella");
    let weapon = SharedWeapon::Mines;
    let build = built(&[(Upgrade::Arm(weapon), 5), (weapon.paired(), 1)]);
    let evolve = Upgrade::Evolve(Slot::Shared(weapon));
    let mut rng = Rng::new(4);
    for _ in 0..200 {
        let [a, b, c] = access_offer(&pella, &build, &mut rng);
        assert_eq!(a, evolve);
        assert!(a != b && b != c && a != c);
        assert!(!offer(&pella, &build, &mut rng).contains(&evolve));
    }
}

#[test]
fn an_access_card_without_an_evolution_offers_gear() {
    let mut rng = Rng::new(4);
    for _ in 0..50 {
        let cards = access_offer(&hero("pella"), &Build::default(), &mut rng);
        assert!(matches!(cards[0], Upgrade::Gear(_)), "{cards:?}");
    }
}

#[test]
fn only_three_shared_weapons_fit_in_a_build() {
    let pella = hero("pella");
    let build = built(&[
        (Upgrade::Arm(SharedWeapon::Mines), 1),
        (Upgrade::Arm(SharedWeapon::HookBlade), 1),
        (Upgrade::Arm(SharedWeapon::DamageAura), 5),
    ]);
    let mut rng = Rng::new(8);
    let mut seen = Vec::new();
    for _ in 0..400 {
        seen.extend(offer(&pella, &build, &mut rng));
    }
    let grows = |weapon| seen.contains(&Upgrade::Arm(weapon));
    assert!(grows(SharedWeapon::Mines) && grows(SharedWeapon::HookBlade));
    assert!(!grows(SharedWeapon::DamageAura) && !grows(SharedWeapon::OrbitBlades));
}

#[test]
fn weapon_and_passive_cards_show_the_paired_evolution() {
    let pella = hero("pella");
    let weapon = SharedWeapon::ChainLightning;
    let badge = |build: &Build, upgrade| card(&pella, build, upgrade).badge;
    let fresh = badge(&Build::default(), Upgrade::Arm(weapon)).unwrap();
    assert!(fresh.text.contains("Storm cage") && fresh.text.contains("Critical chance"));
    assert!(!fresh.owned && !fresh.icon.is_empty());
    assert!(
        badge(&built(&[(Upgrade::Crit, 1)]), Upgrade::Arm(weapon))
            .unwrap()
            .owned
    );
    assert_eq!(badge(&Build::default(), Upgrade::Crit), None);
    let armed = built(&[(Upgrade::Arm(weapon), 1)]);
    let passive = badge(&armed, Upgrade::Crit).unwrap();
    assert!(passive.text.contains("Chain lightning") && passive.text.contains("Storm cage"));
    assert!(
        badge(&Build::default(), Upgrade::Weapon)
            .unwrap()
            .text
            .contains("Magnesium rain")
    );
}

#[test]
fn an_evolution_card_shows_live_numbers() {
    let pella = hero("pella");
    let build = built(&[(Upgrade::Weapon, 4), (Upgrade::Area, 1)]);
    let shown = card(&pella, &build, Upgrade::Evolve(Slot::Signature));
    assert_eq!(shown.tag, "EVOLUTION");
    assert!(shown.line.contains("Magnesium rain"));
    assert!(
        shown
            .change
            .starts_with("Now: 7 x 32 every 1.70s, 1.28 m -> Next: 8 x 38 every 1.50s, 1.50 m")
    );
}

fn armed_run(weapon: SharedWeapon, evolved: bool) -> Run {
    let mut quiet = hero("pella");
    quiet.weapon_range = 0.0;
    let limits = quality(GpuClass::Discrete, false).limits;
    let mut run = Run::new(quiet, limits, 3);
    run.spawning = false;
    run.build = built(&[(Upgrade::Arm(weapon), 5), (weapon.paired(), 1)]);
    if evolved {
        run.build.apply(Upgrade::Evolve(Slot::Shared(weapon)));
    }
    for i in 0..12 {
        let at = Vec2::from_angle(i as f32 * 0.52) * (1.2 + (i % 3) as f32 * 0.6);
        run.crowd
            .enemies
            .push(Enemy::new(EnemyKind::Brute, at, 1000.0));
    }
    run
}

fn dealt(mut run: Run, seconds: f32) -> f32 {
    let health = |run: &Run| run.crowd.enemies.iter().map(|e| e.hp).sum::<f32>();
    let full = health(&run);
    for _ in 0..(seconds / DT) as usize {
        run.step(DT, &Input::default());
        run.hp = run.max_hp();
    }
    full - health(&run)
}

#[test]
fn every_shared_weapon_hurts_the_crowd_and_its_evolution_hurts_more() {
    for weapon in SharedWeapon::ALL {
        let base = dealt(armed_run(weapon, false), 12.0);
        let evolved = dealt(armed_run(weapon, true), 12.0);
        assert!(base > 100.0, "{weapon:?} dealt {base}");
        assert!(evolved > base * 1.3, "{weapon:?} {base} then {evolved}");
    }
}

#[test]
fn only_the_evolved_aura_makes_its_kills_explode() {
    let hurt = |evolved: bool| {
        let mut run = armed_run(SharedWeapon::DamageAura, evolved);
        let edge = run.build.arm(SharedWeapon::DamageAura).unwrap().area;
        run.crowd.enemies.clear();
        for (distance, scale) in [(edge - 0.1, 0.01), (edge + 0.8, 1000.0)] {
            let at = Vec2::new(distance, 0.0);
            run.crowd
                .enemies
                .push(Enemy::new(EnemyKind::Shambler, at, scale));
        }
        let full = run.crowd.enemies[1].hp;
        run.step(0.001, &Input::default());
        assert_eq!(run.crowd.enemies.len(), 1);
        full - run.crowd.enemies[0].hp
    };
    assert_eq!(hurt(false), 0.0);
    assert!(hurt(true) >= 60.0);
}

#[test]
fn blade_and_fire_cards_say_how_long_the_weapon_works() {
    let pella = hero("pella");
    let text = |weapon| card(&pella, &Build::default(), Upgrade::Arm(weapon)).change;
    let blades = text(SharedWeapon::OrbitBlades);
    assert!(
        blades.contains("2 x 22 for 3.0s, then 5.0s rest"),
        "{blades}"
    );
    let fires = text(SharedWeapon::FireArrows);
    assert!(
        fires.contains("1 x 20 a second for 2.5s, every 3.50s"),
        "{fires}"
    );
}
