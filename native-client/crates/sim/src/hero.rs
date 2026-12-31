use serde::Deserialize;
use std::{f32::consts::PI, ops::RangeInclusive, path::PathBuf};

pub const PLAYABLE: [&str; 10] = [
    "pella", "dorrum", "torven", "kestil", "sivra", "brontel", "ombru", "veskir", "nacreth",
    "tullo",
];
pub const EMBEDDED: &str = include_str!("heroes_fallback.json");

const JSON_UNITS_PER_METRE: f32 = 100.0;

const HITBOX_METRES: RangeInclusive<f32> = 0.05..=2.0;
const RANGE_METRES: RangeInclusive<f32> = 1.0..=30.0;
const AREA_METRES: RangeInclusive<f32> = 0.05..=10.0;
const COOLDOWN_SECONDS: RangeInclusive<f32> = 0.05..=30.0;
const PROJECTILES: RangeInclusive<u32> = 1..=32;
const KNOCKBACK_METRES: RangeInclusive<f32> = 0.0..=10.0;

struct Traits {
    arc_degrees: Option<f32>,
    knockback_units: f32,
    pierce: u32,
    slow: f32,
    slow_seconds: f32,
    damage_per_armor: f32,
    damage_per_hp: f32,
}

const PLAIN: Traits = Traits {
    arc_degrees: None,
    knockback_units: 25.0,
    pierce: 1,
    slow: 0.0,
    slow_seconds: 0.0,
    damage_per_armor: 0.0,
    damage_per_hp: 0.0,
};

fn traits(id: &str) -> Traits {
    match id {
        "dorrum" => Traits {
            arc_degrees: Some(150.0),
            knockback_units: 75.0,
            ..PLAIN
        },
        "kestil" => Traits {
            arc_degrees: Some(100.0),
            ..PLAIN
        },
        "brontel" => Traits {
            arc_degrees: Some(180.0),
            damage_per_armor: 0.6,
            ..PLAIN
        },
        "ombru" => Traits {
            damage_per_hp: 0.015,
            ..PLAIN
        },
        "veskir" => Traits { pierce: 4, ..PLAIN },
        "nacreth" => Traits {
            slow: 0.25,
            slow_seconds: 1.5,
            ..PLAIN
        },
        _ => PLAIN,
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct WeaponLevel {
    pub cooldown: f32,
    pub count: u32,
    pub damage: f32,
    pub area: f32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Attack {
    Burst,
    Bolt,
    Arc { half_angle: f32 },
    Pulse,
    Robots,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Hero {
    pub id: String,
    pub name: String,
    pub class: String,
    pub tagline: String,
    pub max_hp: f32,
    pub armor: f32,
    pub move_speed: f32,
    pub pickup_radius: f32,
    pub hitbox: f32,
    pub crit_chance: f32,
    pub crit_multiplier: f32,
    pub weapon_name: String,
    pub weapon_range: f32,
    pub knockback: f32,
    pub attack: Attack,
    pub pierce: u32,
    pub slow: f32,
    pub slow_seconds: f32,
    pub damage_per_armor: f32,
    pub damage_per_hp: f32,
    pub levels: Vec<WeaponLevel>,
}

#[derive(Debug, PartialEq)]
pub enum RosterSource {
    File(PathBuf),
    Embedded,
}

#[derive(Deserialize)]
struct RawHero {
    id: String,
    name: String,
    class: String,
    tagline: String,
    stats: RawStats,
    weapon: RawWeapon,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawStats {
    max_hp: f32,
    armor: f32,
    move_speed: f32,
    pickup_radius: f32,
    crit_chance: f32,
    crit_multiplier: f32,
    hitbox_radius: f32,
}

#[derive(Deserialize)]
struct RawWeapon {
    name: String,
    range: f32,
    behavior: String,
    shape: String,
    #[serde(alias = "arcDegrees")]
    arc_degrees: Option<f32>,
    #[serde(alias = "knockback_units", alias = "knockbackUnits")]
    knockback: Option<f32>,
    levels: Vec<RawLevel>,
}

#[derive(Deserialize)]
struct RawLevel {
    cooldown: f32,
    count: u32,
    damage: f32,
    area: f32,
}

impl TryFrom<RawHero> for Hero {
    type Error = String;

    fn try_from(raw: RawHero) -> Result<Self, String> {
        let RawHero { stats, weapon, .. } = raw;
        let traits = traits(&raw.id);
        let knockback_units = weapon
            .knockback
            .or_else(|| number_after(&weapon.behavior, "enemies back "))
            .unwrap_or(traits.knockback_units);
        let attack = match weapon.shape.as_str() {
            "blast radius" | "splash radius" => Attack::Burst,
            "round width" | "line width" => Attack::Bolt,
            "pulse radius" => Attack::Pulse,
            "bite radius" => Attack::Robots,
            "arc reach" => Attack::Arc {
                half_angle: weapon
                    .arc_degrees
                    .or_else(|| number_before(&weapon.behavior, " degree"))
                    .or(traits.arc_degrees)
                    .ok_or_else(|| format!("{}: the weapon has no arc angle", raw.id))?
                    .to_radians()
                    / 2.0,
            },
            other => return Err(format!("{}: unknown weapon shape {other}", raw.id)),
        };
        let levels: Vec<WeaponLevel> = weapon
            .levels
            .iter()
            .map(|level| WeaponLevel {
                cooldown: level.cooldown,
                count: level.count,
                damage: level.damage,
                area: level.area / JSON_UNITS_PER_METRE,
            })
            .collect();
        let hero = Self {
            id: raw.id,
            name: raw.name,
            class: raw.class,
            tagline: raw.tagline,
            max_hp: stats.max_hp,
            armor: stats.armor,
            move_speed: stats.move_speed / JSON_UNITS_PER_METRE,
            pickup_radius: stats.pickup_radius / JSON_UNITS_PER_METRE,
            hitbox: stats.hitbox_radius / JSON_UNITS_PER_METRE,
            crit_chance: stats.crit_chance,
            crit_multiplier: stats.crit_multiplier,
            weapon_range: weapon.range / JSON_UNITS_PER_METRE,
            knockback: knockback_units / JSON_UNITS_PER_METRE,
            weapon_name: weapon.name,
            attack,
            pierce: traits.pierce,
            slow: traits.slow,
            slow_seconds: traits.slow_seconds,
            damage_per_armor: traits.damage_per_armor,
            damage_per_hp: traits.damage_per_hp,
            levels,
        };
        if hero.is_safe() {
            Ok(hero)
        } else {
            Err(format!("{}: a number is outside its safe range", hero.id))
        }
    }
}

impl Hero {
    fn is_safe(&self) -> bool {
        let positive = |value: f32| value.is_finite() && value > 0.0;
        let not_negative = |value: f32| value.is_finite() && value >= 0.0;
        let aims = match self.attack {
            Attack::Arc { half_angle } => half_angle > 0.0 && half_angle <= PI,
            Attack::Burst | Attack::Bolt | Attack::Pulse | Attack::Robots => true,
        };
        aims && positive(self.max_hp)
            && positive(self.move_speed)
            && HITBOX_METRES.contains(&self.hitbox)
            && positive(self.pickup_radius)
            && not_negative(self.armor)
            && not_negative(self.crit_chance)
            && not_negative(self.crit_multiplier)
            && RANGE_METRES.contains(&self.weapon_range)
            && KNOCKBACK_METRES.contains(&self.knockback)
            && !self.levels.is_empty()
            && self.levels.iter().all(|level| {
                COOLDOWN_SECONDS.contains(&level.cooldown)
                    && PROJECTILES.contains(&level.count)
                    && AREA_METRES.contains(&level.area)
                    && positive(level.damage)
            })
    }
}

fn number_before(text: &str, marker: &str) -> Option<f32> {
    let (head, _) = text.split_once(marker)?;
    head.split_whitespace().next_back()?.parse().ok()
}

fn number_after(text: &str, marker: &str) -> Option<f32> {
    let (_, tail) = text.split_once(marker)?;
    tail.split_whitespace().next()?.parse().ok()
}

pub fn parse_roster(json: &str) -> Result<Vec<Hero>, String> {
    let entries: Vec<serde_json::Value> =
        serde_json::from_str(json).map_err(|error| error.to_string())?;
    PLAYABLE
        .iter()
        .map(|id| {
            let entry = entries
                .iter()
                .find(|entry| entry["id"] == *id)
                .ok_or_else(|| format!("{id} is missing"))?;
            RawHero::deserialize(entry)
                .map_err(|error| format!("{id}: {error}"))?
                .try_into()
        })
        .collect()
}

pub fn load_roster(paths: &[PathBuf]) -> (Vec<Hero>, RosterSource) {
    for path in paths {
        let Ok(text) = std::fs::read_to_string(path) else {
            continue;
        };
        match parse_roster(&text) {
            Ok(roster) => return (roster, RosterSource::File(path.clone())),
            Err(error) => eprintln!("{} was not used: {error}", path.display()),
        }
    }
    let roster = parse_roster(EMBEDDED).expect("the embedded roster is covered by tests");
    (roster, RosterSource::Embedded)
}
