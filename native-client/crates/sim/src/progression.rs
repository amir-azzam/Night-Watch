use crate::{
    hero::{Hero, WeaponLevel},
    rng::Rng,
};

const MIN_COOLDOWN: f32 = 0.05;
const MAX_MOVE_SPEED: f32 = 8.0;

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
}

impl Upgrade {
    pub const ALL: [Self; 7] = [
        Self::Weapon,
        Self::Power,
        Self::Haste,
        Self::Vigor,
        Self::Plating,
        Self::Swift,
        Self::Magnet,
    ];
}

#[derive(Default, Clone)]
pub struct Build {
    taken: [u16; Upgrade::ALL.len()],
}

impl Build {
    fn count(&self, upgrade: Upgrade) -> f32 {
        f32::from(self.taken[upgrade as usize])
    }

    pub fn apply(&mut self, upgrade: Upgrade) {
        let taken = &mut self.taken[upgrade as usize];
        *taken = taken.saturating_add(1);
    }

    fn weapon_index(&self, hero: &Hero) -> usize {
        usize::from(self.taken[Upgrade::Weapon as usize]).min(hero.levels.len() - 1)
    }

    pub fn weapon(&self, hero: &Hero) -> WeaponLevel {
        let base = hero.levels[self.weapon_index(hero)];
        WeaponLevel {
            cooldown: (base.cooldown * 0.92_f32.powf(self.count(Upgrade::Haste))).max(MIN_COOLDOWN),
            damage: base.damage * (1.0 + 0.15 * self.count(Upgrade::Power)),
            ..base
        }
    }

    pub fn max_hp(&self, hero: &Hero) -> f32 {
        hero.max_hp * (1.0 + 0.12 * self.count(Upgrade::Vigor))
    }

    pub fn armor(&self, hero: &Hero) -> f32 {
        hero.armor + 8.0 * self.count(Upgrade::Plating)
    }

    pub fn move_speed(&self, hero: &Hero) -> f32 {
        (hero.move_speed * (1.0 + 0.06 * self.count(Upgrade::Swift))).min(MAX_MOVE_SPEED)
    }

    pub fn pickup_radius(&self, hero: &Hero) -> f32 {
        hero.pickup_radius * (1.0 + 0.3 * self.count(Upgrade::Magnet))
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Card {
    pub tag: &'static str,
    pub line: String,
    pub change: String,
}

fn short(value: f32) -> String {
    let text = format!("{value:.1}");
    text.strip_suffix(".0").map_or(text.clone(), str::to_string)
}

fn numbers(hero: &Hero, build: &Build, upgrade: Upgrade) -> String {
    let weapon = build.weapon(hero);
    match upgrade {
        Upgrade::Weapon => format!(
            "{} x {} every {:.2}s",
            weapon.count,
            short(weapon.damage),
            weapon.cooldown
        ),
        Upgrade::Power => format!("{} damage", short(weapon.damage)),
        Upgrade::Haste => format!("every {:.2}s", weapon.cooldown),
        Upgrade::Vigor => format!("{} HP", short(build.max_hp(hero))),
        Upgrade::Plating => format!("{} armor", short(build.armor(hero))),
        Upgrade::Swift => format!("{:.2} m/s", build.move_speed(hero)),
        Upgrade::Magnet => format!("{} m", short(build.pickup_radius(hero))),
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

pub fn card(hero: &Hero, build: &Build, upgrade: Upgrade) -> Card {
    let (tag, line) = match upgrade {
        Upgrade::Weapon => (
            "WEAPON",
            format!(
                "{} level {}",
                hero.weapon_name,
                build.weapon_index(hero) + 2
            ),
        ),
        Upgrade::Power => ("DAMAGE", "Every hit is harder".into()),
        Upgrade::Haste => ("ATTACK SPEED", "Attack more often".into()),
        Upgrade::Vigor => ("HEALTH", "More HP, and heal that much".into()),
        Upgrade::Plating => ("ARMOR", "Take less damage".into()),
        Upgrade::Swift => ("SPEED", "Move faster".into()),
        Upgrade::Magnet => ("PICKUP", "Pull XP from farther away".into()),
    };
    let (now, next) = now_and_next(hero, build, upgrade);
    Card {
        tag,
        line,
        change: format!("Now: {now} -> Next: {next}"),
    }
}

pub fn offer(hero: &Hero, build: &Build, rng: &mut Rng) -> [Upgrade; 3] {
    let weapon_can_grow = build.weapon_index(hero) + 1 < hero.levels.len();
    let (mut useful, mut spare): (Vec<Upgrade>, Vec<Upgrade>) = Upgrade::ALL
        .into_iter()
        .filter(|&upgrade| upgrade != Upgrade::Weapon || weapon_can_grow)
        .partition(|&upgrade| {
            let (now, next) = now_and_next(hero, build, upgrade);
            now != next
        });
    std::array::from_fn(|_| {
        let pool = if useful.is_empty() {
            &mut spare
        } else {
            &mut useful
        };
        pool.swap_remove(rng.below(pool.len()))
    })
}
