use serde::Deserialize;
use std::{f32::consts::PI, ops::RangeInclusive, path::PathBuf};

pub const PLAYABLE: [&str; 4] = ["pella", "dorrum", "torven", "kestil"];
pub const EMBEDDED: &str = include_str!("heroes_fallback.json");

const JSON_UNITS_PER_METRE: f32 = 100.0;

const RANGE_METRES: RangeInclusive<f32> = 1.0..=30.0;
const AREA_METRES: RangeInclusive<f32> = 0.05..=10.0;
const COOLDOWN_SECONDS: RangeInclusive<f32> = 0.05..=30.0;
const PROJECTILES: RangeInclusive<u32> = 1..=32;
const KNOCKBACK_METRES: RangeInclusive<f32> = 0.0..=10.0;

struct WeaponFallback {
    id: &'static str,
    arc_degrees: Option<f32>,
    knockback_units: f32,
}

const WEAPON_FALLBACKS: [WeaponFallback; 4] = [
    WeaponFallback {
        id: "pella",
        arc_degrees: None,
        knockback_units: 25.0,
    },
    WeaponFallback {
        id: "dorrum",
        arc_degrees: Some(150.0),
        knockback_units: 75.0,
    },
    WeaponFallback {
        id: "torven",
        arc_degrees: None,
        knockback_units: 25.0,
    },
    WeaponFallback {
        id: "kestil",
        arc_degrees: Some(100.0),
        knockback_units: 25.0,
    },
];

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
        let fallback = WEAPON_FALLBACKS.iter().find(|entry| entry.id == raw.id);
        let knockback_units = weapon
            .knockback
            .or_else(|| number_after(&weapon.behavior, "enemies back "))
            .or(fallback.map(|entry| entry.knockback_units))
            .ok_or_else(|| format!("{}: the weapon has no knockback", raw.id))?;
        let attack = match weapon.shape.as_str() {
            "blast radius" => Attack::Burst,
            "round width" => Attack::Bolt,
            "arc reach" => Attack::Arc {
                half_angle: weapon
                    .arc_degrees
                    .or_else(|| number_before(&weapon.behavior, " degree"))
                    .or(fallback.and_then(|entry| entry.arc_degrees))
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
            Attack::Burst | Attack::Bolt => true,
        };
        aims && positive(self.max_hp)
            && positive(self.move_speed)
            && positive(self.hitbox)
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
