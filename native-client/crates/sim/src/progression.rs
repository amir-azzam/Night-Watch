use crate::{
    arsenal::{
        ArmLevel, Evolution, FIRE_TICK, Form, MAX_SHARED, SharedWeapon, Slot, TOP_RANK,
        signature_evolution,
    },
    gear::{Item, ItemSet, MAX_ITEMS, SET_NEED},
    hero::{Attack, Hero, WeaponLevel},
    rng::Rng,
};

const MIN_COOLDOWN: f32 = 0.05;
const MAX_MOVE_SPEED: f32 = 8.0;
const MAX_AREA_SHARE: f32 = 3.0;
const GEAR_CHANCE: f32 = 0.35;
const CLOSE_METRES: f32 = 2.0;
const FAR_METRES: f32 = 4.5;
const HIT_AND_RUN_SPEED: f32 = 4.5;
const BURN_PER_SECOND: f32 = 15.0;
const THORNS: f32 = 60.0;

pub fn xp_to_next(level: u32) -> u32 {
    let done = level.saturating_sub(1);
    5 + done * 4 + done * done / 5
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Upgrade {
    Weapon,
    Power,
    Haste,
    Vigor,
    Plating,
    Swift,
    Magnet,
    Area,
    Crit,
    Duration,
    Regen,
    Arm(SharedWeapon),
    Evolve(Slot),
    Gear(Item),
}

impl Upgrade {
    pub const ALL: [Self; 11] = [
        Self::Weapon,
        Self::Power,
        Self::Haste,
        Self::Vigor,
        Self::Plating,
        Self::Swift,
        Self::Magnet,
        Self::Area,
        Self::Crit,
        Self::Duration,
        Self::Regen,
    ];

    fn stack(self) -> Option<usize> {
        Self::ALL.iter().position(|&known| known == self)
    }

    fn passive(self) -> (&'static str, &'static str, &'static str, &'static str) {
        match self {
            Self::Power => ("DAMAGE", "More damage", "DMG", "Every hit is harder"),
            Self::Haste => (
                "ATTACK SPEED",
                "Attack speed",
                "SPD",
                "All weapons attack more often",
            ),
            Self::Vigor => ("HEALTH", "Max health", "HP", "More HP, and heal that much"),
            Self::Plating => ("ARMOR", "Armor", "ARM", "Take less damage"),
            Self::Swift => ("SPEED", "Move speed", "RUN", "Move faster"),
            Self::Magnet => ("PICKUP", "Pickup range", "MAG", "Pull XP from farther away"),
            Self::Area => ("AREA", "Attack area", "AOE", "Larger attacks"),
            Self::Crit => ("CRITICAL", "Critical chance", "CRT", "More critical hits"),
            Self::Duration => (
                "DURATION",
                "Effect duration",
                "DUR",
                "Fires, mines, blades and slows last longer",
            ),
            Self::Regen => ("RECOVERY", "Recovery", "REG", "Recover HP every second"),
            Self::Weapon | Self::Arm(_) => ("WEAPON", "Weapon", "WPN", ""),
            Self::Evolve(_) => ("EVOLUTION", "Evolution", "EVO", ""),
            Self::Gear(_) => ("GEAR", "Gear", "SET", ""),
        }
    }
}

#[derive(Default, Clone)]
pub struct Build {
    taken: [u16; Upgrade::ALL.len()],
    ranks: [u8; SharedWeapon::ALL.len()],
    evolved: [bool; SharedWeapon::ALL.len()],
    signature_evolved: bool,
    items: Vec<Item>,
}

impl Build {
    fn count(&self, upgrade: Upgrade) -> f32 {
        upgrade
            .stack()
            .map_or(0.0, |index| f32::from(self.taken[index]))
    }

    pub fn apply(&mut self, upgrade: Upgrade) {
        match upgrade {
            Upgrade::Arm(weapon) => {
                let rank = &mut self.ranks[weapon as usize];
                *rank = (*rank + 1).min(TOP_RANK);
            }
            Upgrade::Evolve(Slot::Signature) => self.signature_evolved = true,
            Upgrade::Evolve(Slot::Shared(weapon)) => self.evolved[weapon as usize] = true,
            Upgrade::Gear(item) => {
                if !self.wears(item) {
                    self.items.push(item);
                }
            }
            passive => {
                if let Some(index) = passive.stack() {
                    self.taken[index] = self.taken[index].saturating_add(1);
                }
            }
        }
    }

    pub fn wears(&self, item: Item) -> bool {
        self.items.contains(&item)
    }

    pub fn items(&self) -> &[Item] {
        &self.items
    }

    pub fn set_progress(&self, set: ItemSet) -> usize {
        let worn = set.items().into_iter().filter(|&item| self.wears(item));
        worn.count().min(SET_NEED)
    }

    pub fn has_set(&self, set: ItemSet) -> bool {
        self.set_progress(set) >= SET_NEED
    }

    fn share(&self, item: Item, with: f32) -> f32 {
        if self.wears(item) { with } else { 1.0 }
    }

    fn bonus(&self, item: Item, with: f32) -> f32 {
        if self.wears(item) { with } else { 0.0 }
    }

    fn weapon_index(&self, hero: &Hero) -> usize {
        usize::from(self.taken[0]).min(hero.levels.len() - 1)
    }

    pub fn evolution(&self, hero: &Hero) -> Option<Evolution> {
        signature_evolution(&hero.id).filter(|_| self.signature_evolved)
    }

    fn cooldown(&self, base: f32) -> f32 {
        let haste = 0.92_f32.powf(self.count(Upgrade::Haste));
        (base * haste * self.share(Item::BatteryPack, 0.88)).max(MIN_COOLDOWN)
    }

    fn power(&self) -> f32 {
        (1.0 + 0.15 * self.count(Upgrade::Power)) * self.share(Item::HollowPoints, 1.12)
    }

    fn area(&self) -> f32 {
        let passive = 1.0 + 0.11 * self.count(Upgrade::Area);
        (passive * self.share(Item::WideNozzle, 1.14)).min(MAX_AREA_SHARE)
    }

    fn extra_shots(&self) -> u32 {
        u32::from(self.wears(Item::ExtraBarrel))
    }

    pub fn duration(&self) -> f32 {
        (1.0 + 0.12 * self.count(Upgrade::Duration)) * self.share(Item::LongFuse, 1.18)
    }

    pub fn weapon(&self, hero: &Hero) -> WeaponLevel {
        let mut base = hero.levels[self.weapon_index(hero)];
        if let Some(evolution) = self.evolution(hero) {
            base.cooldown *= evolution.cooldown;
            base.damage *= evolution.damage;
            base.area *= evolution.area;
            base.count += evolution.extra;
        }
        let flat =
            hero.damage_per_armor * self.armor(hero) + hero.damage_per_hp * self.max_hp(hero);
        WeaponLevel {
            cooldown: self.cooldown(base.cooldown),
            damage: (base.damage + flat) * self.power(),
            area: base.area * self.area(),
            count: base.count + self.extra_shots(),
        }
    }

    pub fn pierce(&self, hero: &Hero) -> u32 {
        match self.evolution(hero).map(|evolution| evolution.form) {
            Some(Form::Pierce(count)) => count,
            _ => hero.pierce,
        }
    }

    pub fn arm(&self, weapon: SharedWeapon) -> Option<ArmLevel> {
        let rank = self.ranks[weapon as usize];
        if rank == 0 {
            return None;
        }
        let base = if self.evolved[weapon as usize] {
            weapon.evolved()
        } else {
            weapon.level(rank)
        };
        Some(ArmLevel {
            cooldown: self.cooldown(base.cooldown),
            damage: base.damage * self.power(),
            area: base.area * self.area(),
            count: if weapon == SharedWeapon::DamageAura {
                base.count
            } else {
                base.count + self.extra_shots()
            },
            duration: base.duration * self.duration(),
        })
    }

    pub fn is_evolved(&self, weapon: SharedWeapon) -> bool {
        self.evolved[weapon as usize]
    }

    pub fn loadout(&self, hero: &Hero) -> Vec<String> {
        let signature = match self.evolution(hero) {
            Some(evolution) => format!("{} EVO", evolution.name),
            None => format!("{} {}", hero.weapon_name, self.weapon_index(hero) + 1),
        };
        let shared = SharedWeapon::ALL
            .into_iter()
            .filter(|&weapon| self.ranks[weapon as usize] > 0)
            .map(|weapon| {
                if self.is_evolved(weapon) {
                    format!("{} EVO", weapon.evolved_name())
                } else {
                    format!("{} {}", weapon.name(), self.ranks[weapon as usize])
                }
            });
        std::iter::once(signature).chain(shared).collect()
    }

    pub fn ready_evolutions(&self, hero: &Hero) -> Vec<Slot> {
        let paired = |upgrade| self.count(upgrade) > 0.0;
        let signature = signature_evolution(&hero.id).is_some_and(|evolution| {
            !self.signature_evolved
                && self.weapon_index(hero) + 1 == hero.levels.len()
                && paired(evolution.paired)
        });
        let shared = SharedWeapon::ALL.into_iter().filter(|&weapon| {
            !self.is_evolved(weapon)
                && self.ranks[weapon as usize] == TOP_RANK
                && paired(weapon.paired())
        });
        signature
            .then_some(Slot::Signature)
            .into_iter()
            .chain(shared.map(Slot::Shared))
            .collect()
    }

    pub fn crit_chance(&self, hero: &Hero) -> f32 {
        let passive = 0.08 * self.count(Upgrade::Crit);
        (hero.crit_chance + passive + self.bonus(Item::SteelCore, 0.1)).min(1.0)
    }

    pub fn crit_multiplier(&self, hero: &Hero) -> f32 {
        hero.crit_multiplier + self.bonus(Item::WeightedGrip, 0.3)
    }

    pub fn regen(&self) -> f32 {
        4.0 * self.count(Upgrade::Regen) + self.bonus(Item::TraumaKit, 3.0)
    }

    pub fn healing(&self) -> f32 {
        self.share(Item::TraumaKit, 1.2)
    }

    pub fn extra_xp(&self) -> f32 {
        self.bonus(Item::SalvageMagnet, 0.06)
    }

    pub fn burn(&self) -> f32 {
        self.bonus(Item::FuelCan, BURN_PER_SECOND)
    }

    pub fn thorns(&self) -> f32 {
        self.bonus(Item::SpikedGuard, THORNS)
    }

    pub fn damage_share(&self, hero: &Hero, distance: f32) -> f32 {
        let mut share = 1.0;
        if distance <= CLOSE_METRES {
            share += self.bonus(Item::Whetstone, 0.2);
        }
        if distance > FAR_METRES {
            share += self.bonus(Item::Scope, 0.2);
        }
        if self.has_set(ItemSet::LongSight) {
            share += (distance * 0.04).min(0.3);
        }
        if self.has_set(ItemSet::HitAndRun) {
            share += ((self.move_speed(hero) - HIT_AND_RUN_SPEED) * 0.1).clamp(0.0, 0.4);
        }
        share
    }

    pub fn max_hp(&self, hero: &Hero) -> f32 {
        hero.max_hp * (1.0 + 0.12 * self.count(Upgrade::Vigor))
    }

    pub fn armor(&self, hero: &Hero) -> f32 {
        hero.armor + 8.0 * self.count(Upgrade::Plating) + self.bonus(Item::PlateCarrier, 14.0)
    }

    pub fn move_speed(&self, hero: &Hero) -> f32 {
        let passive = 1.0 + 0.06 * self.count(Upgrade::Swift);
        (hero.move_speed * passive * self.share(Item::RunningShoes, 1.08)).min(MAX_MOVE_SPEED)
    }

    pub fn pickup_radius(&self, hero: &Hero) -> f32 {
        let passive = 1.0 + 0.3 * self.count(Upgrade::Magnet);
        hero.pickup_radius * passive * self.share(Item::SalvageMagnet, 1.45)
    }

    fn has_timed_effects(&self, hero: &Hero) -> bool {
        let timed = |weapon: &SharedWeapon| {
            self.ranks[*weapon as usize] > 0 && weapon.level(1).duration > 0.0
        };
        hero.slow > 0.0 || self.wears(Item::FuelCan) || SharedWeapon::ALL.iter().any(timed)
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Badge {
    pub icon: &'static str,
    pub text: String,
    pub owned: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Card {
    pub tag: &'static str,
    pub line: String,
    pub change: String,
    pub badge: Option<Badge>,
    pub sets: Vec<String>,
}

fn short(value: f32) -> String {
    let text = format!("{value:.1}");
    text.strip_suffix(".0").map_or(text.clone(), str::to_string)
}

fn strikes(count: u32, damage: f32, cooldown: f32) -> String {
    format!("{count} x {} every {cooldown:.2}s", short(damage))
}

fn arm_use(weapon: SharedWeapon, arm: ArmLevel, evolved: bool) -> String {
    let damage = short(arm.damage);
    match weapon {
        SharedWeapon::OrbitBlades if evolved => format!("{} x {damage}, always on", arm.count),
        SharedWeapon::OrbitBlades => format!(
            "{} x {damage} for {:.1}s, then {:.1}s rest",
            arm.count, arm.duration, arm.cooldown
        ),
        SharedWeapon::FireArrows => format!(
            "{} x {} a second for {:.1}s, every {:.2}s",
            arm.count,
            short(arm.damage / FIRE_TICK),
            arm.duration,
            arm.cooldown
        ),
        _ => strikes(arm.count, arm.damage, arm.cooldown),
    }
}

fn numbers(hero: &Hero, build: &Build, upgrade: Upgrade) -> String {
    let weapon = build.weapon(hero);
    let percent = |share: f32| format!("+{:.0}% damage", (share - 1.0) * 100.0);
    match upgrade {
        Upgrade::Weapon => strikes(weapon.count, weapon.damage, weapon.cooldown),
        Upgrade::Evolve(Slot::Signature) => format!(
            "{}, {:.2} m",
            strikes(weapon.count, weapon.damage, weapon.cooldown),
            weapon.area
        ),
        Upgrade::Arm(shared) | Upgrade::Evolve(Slot::Shared(shared)) => {
            build.arm(shared).map_or("none".into(), |arm| {
                let use_text = arm_use(shared, arm, build.is_evolved(shared));
                format!("{use_text}, {:.2} m", arm.area)
            })
        }
        Upgrade::Power | Upgrade::Gear(Item::HollowPoints) => {
            format!("{} damage", short(weapon.damage))
        }
        Upgrade::Haste | Upgrade::Gear(Item::BatteryPack) => {
            format!("every {:.2}s", weapon.cooldown)
        }
        Upgrade::Vigor => format!("{} HP", short(build.max_hp(hero))),
        Upgrade::Plating | Upgrade::Gear(Item::PlateCarrier) => {
            format!("{} armor", short(build.armor(hero)))
        }
        Upgrade::Swift | Upgrade::Gear(Item::RunningShoes) => {
            format!("{:.2} m/s", build.move_speed(hero))
        }
        Upgrade::Magnet | Upgrade::Gear(Item::SalvageMagnet) => {
            format!("{} m", short(build.pickup_radius(hero)))
        }
        Upgrade::Area | Upgrade::Gear(Item::WideNozzle) => format!("{:.2} m", weapon.area),
        Upgrade::Crit | Upgrade::Gear(Item::SteelCore) => {
            format!("{:.0}% crit", build.crit_chance(hero) * 100.0)
        }
        Upgrade::Duration | Upgrade::Gear(Item::LongFuse) => {
            format!("{:.2}x time", build.duration())
        }
        Upgrade::Regen | Upgrade::Gear(Item::TraumaKit) => {
            format!("{} HP/s", short(build.regen()))
        }
        Upgrade::Gear(Item::FuelCan) => format!("{} burn/s", short(build.burn())),
        Upgrade::Gear(Item::SpikedGuard) => format!("{} thorns", short(build.thorns())),
        Upgrade::Gear(Item::WeightedGrip) => {
            format!("{:.1}x crits", build.crit_multiplier(hero))
        }
        Upgrade::Gear(Item::ExtraBarrel) => format!("{} per attack", weapon.count),
        Upgrade::Gear(Item::Whetstone) => percent(build.share(Item::Whetstone, 1.2)),
        Upgrade::Gear(Item::Scope) => percent(build.share(Item::Scope, 1.2)),
    }
}

fn now_and_next(hero: &Hero, build: &Build, upgrade: Upgrade) -> (String, String) {
    let mut after = build.clone();
    after.apply(upgrade);
    (
        numbers(hero, build, upgrade),
        numbers(hero, &after, upgrade),
    )
}

fn badge(hero: &Hero, build: &Build, upgrade: Upgrade) -> Option<Badge> {
    let evolves = |into: &str, paired: Upgrade| {
        let (_, name, icon, _) = paired.passive();
        Badge {
            icon,
            text: format!("Evolves into {into} with {name}"),
            owned: build.count(paired) > 0.0,
        }
    };
    match upgrade {
        Upgrade::Weapon => {
            signature_evolution(&hero.id).map(|evolution| evolves(evolution.name, evolution.paired))
        }
        Upgrade::Arm(weapon) => Some(evolves(weapon.evolved_name(), weapon.paired())),
        Upgrade::Evolve(_) | Upgrade::Gear(_) => None,
        passive => {
            let signature = signature_evolution(&hero.id)
                .filter(|evolution| {
                    evolution.paired == passive
                        && !build.signature_evolved
                        && build.weapon_index(hero) > 0
                })
                .map(|evolution| (hero.weapon_name.as_str(), evolution.name));
            let shared = SharedWeapon::ALL
                .into_iter()
                .filter(|&weapon| {
                    weapon.paired() == passive
                        && build.ranks[weapon as usize] > 0
                        && !build.is_evolved(weapon)
                })
                .map(|weapon| (weapon.name(), weapon.evolved_name()));
            let (weapon, evolved) = signature.into_iter().chain(shared).next()?;
            Some(Badge {
                icon: passive.passive().2,
                text: format!("Evolves {weapon} into {evolved}"),
                owned: true,
            })
        }
    }
}

pub fn card(hero: &Hero, build: &Build, upgrade: Upgrade) -> Card {
    let (tag, _, _, passive_line) = upgrade.passive();
    let line = match upgrade {
        Upgrade::Weapon => format!(
            "{} level {}",
            hero.weapon_name,
            build.weapon_index(hero) + 2
        ),
        Upgrade::Arm(weapon) => match build.ranks[weapon as usize] {
            0 => format!("NEW: {}. {}", weapon.name(), weapon.line()),
            rank => format!("{} level {}", weapon.name(), rank + 1),
        },
        Upgrade::Evolve(Slot::Signature) => {
            let name = signature_evolution(&hero.id).map_or("", |evolution| evolution.name);
            format!("{} becomes {name}", hero.weapon_name)
        }
        Upgrade::Evolve(Slot::Shared(weapon)) => {
            format!("{} becomes {}", weapon.name(), weapon.evolved_name())
        }
        Upgrade::Gear(item) => format!("{}. {}", item.name(), item.line()),
        _ => passive_line.into(),
    };
    let sets = match upgrade {
        Upgrade::Gear(item) => {
            let mut after = build.clone();
            after.apply(upgrade);
            ItemSet::ALL
                .into_iter()
                .filter(|set| set.items().contains(&item))
                .map(|set| {
                    format!(
                        "{} {}/{SET_NEED} -> {}/{SET_NEED}: {}",
                        set.name(),
                        build.set_progress(set),
                        after.set_progress(set),
                        set.bonus()
                    )
                })
                .collect()
        }
        _ => Vec::new(),
    };
    let (now, next) = now_and_next(hero, build, upgrade);
    let only_for_set = matches!(upgrade, Upgrade::Gear(_)) && now == next;
    Card {
        tag,
        line,
        change: if only_for_set {
            format!("Now: {now}, the limit. Only the set gets better")
        } else {
            format!("Now: {now} -> Next: {next}")
        },
        badge: badge(hero, build, upgrade),
        sets,
    }
}

struct Pool {
    cards: Vec<(Upgrade, usize)>,
    spare: Vec<Upgrade>,
}

impl Pool {
    fn new(hero: &Hero, build: &Build) -> Self {
        let owned = |weapon: SharedWeapon| build.ranks[weapon as usize];
        let shared_count = SharedWeapon::ALL.iter().filter(|w| owned(**w) > 0).count();
        let mut wanted: Vec<Upgrade> = SharedWeapon::ALL
            .into_iter()
            .filter(|&weapon| owned(weapon) > 0 && !build.is_evolved(weapon))
            .map(SharedWeapon::paired)
            .collect();
        wanted.extend(signature_evolution(&hero.id).map(|evolution| evolution.paired));
        let mut pool = Self {
            cards: Vec::new(),
            spare: Vec::new(),
        };
        for upgrade in Upgrade::ALL {
            let allowed = match upgrade {
                Upgrade::Weapon => build.weapon_index(hero) + 1 < hero.levels.len(),
                Upgrade::Duration => {
                    build.has_timed_effects(hero) || wanted.contains(&Upgrade::Duration)
                }
                _ => true,
            };
            if !allowed {
                continue;
            }
            let (now, next) = now_and_next(hero, build, upgrade);
            if now == next {
                pool.spare.push(upgrade);
                continue;
            }
            let weight = match upgrade {
                Upgrade::Weapon => 3,
                passive if wanted.contains(&passive) && build.count(passive) == 0.0 => 2,
                _ => 1,
            };
            pool.cards.push((upgrade, weight));
        }
        for weapon in SharedWeapon::ALL {
            match owned(weapon) {
                0 if shared_count < MAX_SHARED => pool.cards.push((Upgrade::Arm(weapon), 1)),
                1..TOP_RANK => pool.cards.push((Upgrade::Arm(weapon), 3)),
                _ => {}
            }
        }
        pool
    }

    fn draw(&mut self, rng: &mut Rng) -> Upgrade {
        let total: usize = self.cards.iter().map(|(_, weight)| weight).sum();
        if total == 0 {
            return self.spare.swap_remove(rng.below(self.spare.len()));
        }
        let mut roll = rng.below(total);
        let index = self
            .cards
            .iter()
            .position(|(_, weight)| {
                let chosen = roll < *weight;
                roll = roll.saturating_sub(*weight);
                chosen
            })
            .unwrap_or(0);
        self.cards.swap_remove(index).0
    }
}

fn gear_helps(hero: &Hero, build: &Build, item: Item) -> bool {
    let (now, next) = now_and_next(hero, build, Upgrade::Gear(item));
    now != next
        || ItemSet::ALL.into_iter().any(|set| {
            set.items().contains(&item) && (1..SET_NEED).contains(&build.set_progress(set))
        })
}

fn draw_gear(hero: &Hero, build: &Build, rng: &mut Rng) -> Option<Upgrade> {
    if build.items.len() >= MAX_ITEMS {
        return None;
    }
    let choices: Vec<Item> = Item::ALL
        .into_iter()
        .filter(|&item| !build.wears(item))
        .filter(|&item| item != Item::ExtraBarrel || hero.attack != Attack::Pulse)
        .filter(|&item| item != Item::LongFuse || build.has_timed_effects(hero))
        .filter(|&item| gear_helps(hero, build, item))
        .collect();
    let index = rng.below(choices.len());
    choices.get(index).copied().map(Upgrade::Gear)
}

pub fn offer(hero: &Hero, build: &Build, rng: &mut Rng) -> [Upgrade; 3] {
    let mut pool = Pool::new(hero, build);
    let gear = (rng.unit() < GEAR_CHANCE)
        .then(|| draw_gear(hero, build, rng))
        .flatten();
    let place = rng.below(3);
    std::array::from_fn(|index| match gear {
        Some(gear) if index == place => gear,
        _ => pool.draw(rng),
    })
}

pub fn access_offer(hero: &Hero, build: &Build, rng: &mut Rng) -> [Upgrade; 3] {
    let mut pool = Pool::new(hero, build);
    let evolutions = build
        .ready_evolutions(hero)
        .into_iter()
        .map(Upgrade::Evolve);
    let mut first: Vec<Upgrade> = evolutions.take(3).collect();
    if first.is_empty() {
        first.extend(draw_gear(hero, build, rng));
    }
    std::array::from_fn(|index| first.get(index).copied().unwrap_or_else(|| pool.draw(rng)))
}
