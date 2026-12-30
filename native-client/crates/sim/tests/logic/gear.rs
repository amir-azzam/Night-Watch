use night_watch_sim::{
    crowd::{Enemy, EnemyKind},
    gear::{Item, ItemSet, SET_NEED},
    gpu::{GpuClass, quality},
    hero::{EMBEDDED, Hero, parse_roster},
    math::Vec2,
    progression::{Build, Upgrade, card, offer},
    rng::Rng,
    run::{Input, Run},
};

const DT: f32 = 1.0 / 60.0;

fn hero(id: &str) -> Hero {
    let mut roster = parse_roster(EMBEDDED).unwrap().into_iter();
    roster.find(|h| h.id == id).unwrap()
}

fn wearing(items: &[Item]) -> Build {
    let mut build = Build::default();
    items
        .iter()
        .for_each(|&item| build.apply(Upgrade::Gear(item)));
    build
}

#[test]
fn a_set_bonus_starts_at_exactly_three_pieces() {
    for set in ItemSet::ALL {
        let pieces = set.items();
        assert_eq!(pieces.len(), 4);
        for worn in 0..=4 {
            let build = wearing(&pieces[..worn]);
            assert_eq!(build.set_progress(set), worn.min(SET_NEED), "{set:?}");
            assert_eq!(build.has_set(set), worn >= SET_NEED, "{set:?}");
        }
    }
}

#[test]
fn the_same_piece_never_counts_twice() {
    let build = wearing(&[Item::FuelCan; 3]);
    assert_eq!(build.set_progress(ItemSet::Firestorm), 1);
}

#[test]
fn pieces_change_the_numbers_of_the_build() {
    let pella = hero("pella");
    let plain = Build::default();
    let has = |item| wearing(&[item]);
    let weapon = plain.weapon(&pella);
    assert!((has(Item::HollowPoints).weapon(&pella).damage - weapon.damage * 1.12).abs() < 1e-3);
    assert!((has(Item::WideNozzle).weapon(&pella).area - weapon.area * 1.14).abs() < 1e-4);
    assert_eq!(
        has(Item::ExtraBarrel).weapon(&pella).count,
        weapon.count + 1
    );
    assert!(has(Item::BatteryPack).weapon(&pella).cooldown < weapon.cooldown);
    assert_eq!(has(Item::PlateCarrier).armor(&pella), 14.0);
    assert_eq!(has(Item::TraumaKit).regen(), 3.0);
    assert!((has(Item::SteelCore).crit_chance(&pella) - 0.15).abs() < 1e-5);
    assert!((has(Item::WeightedGrip).crit_multiplier(&pella) - 2.3).abs() < 1e-5);
}

#[test]
fn distance_and_speed_bonuses_have_breakpoints() {
    let pella = hero("pella");
    let near = wearing(&[Item::Whetstone]);
    assert!((near.damage_share(&pella, 1.9) - 1.2).abs() < 1e-5);
    assert_eq!(near.damage_share(&pella, 2.1), 1.0);
    let far = wearing(&[Item::Scope]);
    assert_eq!(far.damage_share(&pella, 4.4), 1.0);
    assert!((far.damage_share(&pella, 4.6) - 1.2).abs() < 1e-5);
    let sight = wearing(&ItemSet::LongSight.items()[1..]);
    assert!((sight.damage_share(&pella, 5.0) - 1.2).abs() < 1e-5);
    assert!((sight.damage_share(&pella, 20.0) - 1.3).abs() < 1e-5);
    let fast = wearing(&[Item::RunningShoes, Item::BatteryPack, Item::SalvageMagnet]);
    let bonus = (fast.move_speed(&pella) - 4.5) * 0.1;
    assert!((fast.damage_share(&pella, 1.0) - 1.0 - bonus).abs() < 1e-4);
}

#[test]
fn a_gear_card_shows_live_numbers_and_set_progress() {
    let pella = hero("pella");
    let build = wearing(&[Item::FuelCan, Item::WideNozzle]);
    let shown = card(&pella, &build, Upgrade::Gear(Item::HollowPoints));
    assert_eq!(shown.change, "Now: 24 damage -> Next: 26.9 damage");
    let sets = shown.sets.join("\n");
    assert!(sets.contains("Firestorm 2/3 -> 3/3"), "{sets}");
    assert!(sets.contains("Hit and run 0/3 -> 1/3"), "{sets}");
}

#[test]
fn a_worn_piece_is_never_offered_again_and_six_slots_are_the_limit() {
    let pella = hero("pella");
    let mut rng = Rng::new(2);
    let gear = |build: &Build, rng: &mut Rng| -> Vec<Upgrade> {
        (0..300)
            .flat_map(|_| offer(&pella, build, rng))
            .filter(|upgrade| matches!(upgrade, Upgrade::Gear(_)))
            .collect()
    };
    let one = wearing(&[Item::Scope]);
    let offered = gear(&one, &mut rng);
    assert!(!offered.is_empty() && !offered.contains(&Upgrade::Gear(Item::Scope)));
    assert!(gear(&wearing(&Item::ALL[..6]), &mut rng).is_empty());
}

fn fight(items: &[Item], enemies: &[(EnemyKind, Vec2, f32)]) -> Run {
    let limits = quality(GpuClass::Discrete, false).limits;
    let mut run = Run::new(hero("dorrum"), limits, 1);
    run.spawning = false;
    run.build = wearing(items);
    for &(kind, at, scale) in enemies {
        run.crowd.enemies.push(Enemy::new(kind, at, scale));
    }
    run
}

#[test]
fn a_fuel_can_burns_after_the_hit() {
    let target = [(EnemyKind::Brute, Vec2::new(1.5, 0.0), 100.0)];
    let after_a_second = |items: &[Item]| {
        let mut run = fight(items, &target);
        (0..60).for_each(|_| run.step(DT, &Input::default()));
        run.crowd.enemies[0].hp
    };
    let burnt = after_a_second(&[]) - after_a_second(&[Item::FuelCan]);
    assert!((13.0..17.0).contains(&burnt), "{burnt}");
}

#[test]
fn a_brawler_heals_when_one_swing_hits_four() {
    let ring = |count: usize| -> Vec<(EnemyKind, Vec2, f32)> {
        (0..count)
            .map(|i| {
                (
                    EnemyKind::Shambler,
                    Vec2::new(1.6, i as f32 * 0.3 - 0.4),
                    1000.0,
                )
            })
            .collect()
    };
    let healed = |count| {
        let mut run = fight(&ItemSet::Brawler.items()[..3], &ring(count));
        run.hp = 500.0;
        run.step(0.001, &Input::default());
        run.hp - 500.0
    };
    assert!(healed(4) > 15.0);
    assert!(healed(3) < 1.0);
}

#[test]
fn a_firestorm_explodes_on_every_third_kill() {
    let mut enemies = vec![(EnemyKind::Shambler, Vec2::new(1.4, 0.0), 0.1); 3];
    enemies.push((EnemyKind::Brute, Vec2::new(2.6, 0.0), 1000.0));
    let hurt = |items: &[Item]| {
        let mut run = fight(items, &enemies);
        run.hero.weapon_range = 1.6;
        run.hero.levels[0].area = 1.6;
        let full = run.crowd.enemies[3].hp;
        (0..6).for_each(|_| run.step(DT, &Input::default()));
        assert_eq!(run.kills, 3);
        full - run.crowd.enemies[0].hp
    };
    assert_eq!(hurt(&[]), 0.0);
    assert!(hurt(&ItemSet::Firestorm.items()[1..]) > 80.0);
}
