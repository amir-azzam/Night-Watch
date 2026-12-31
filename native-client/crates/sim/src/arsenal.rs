use crate::progression::Upgrade;

pub const TOP_RANK: u8 = 5;
pub const MAX_SHARED: usize = 3;
pub const FIRE_TICK: f32 = 0.5;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum SharedWeapon {
    OrbitBlades,
    ChainLightning,
    FireArrows,
    HookBlade,
    DamageAura,
    Mines,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Slot {
    Signature,
    Shared(SharedWeapon),
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ArmLevel {
    pub cooldown: f32,
    pub count: u32,
    pub damage: f32,
    pub area: f32,
    pub duration: f32,
}

const fn arm(cooldown: f32, count: u32, damage: f32, area: f32, duration: f32) -> ArmLevel {
    ArmLevel {
        cooldown,
        count,
        damage,
        area,
        duration,
    }
}

impl SharedWeapon {
    pub const ALL: [Self; 6] = [
        Self::OrbitBlades,
        Self::ChainLightning,
        Self::FireArrows,
        Self::HookBlade,
        Self::DamageAura,
        Self::Mines,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Self::OrbitBlades => "Orbit blades",
            Self::ChainLightning => "Chain lightning",
            Self::FireArrows => "Fire arrows",
            Self::HookBlade => "Hook blade",
            Self::DamageAura => "Damage aura",
            Self::Mines => "Mines",
        }
    }

    pub fn evolved_name(self) -> &'static str {
        match self {
            Self::OrbitBlades => "Endless saws",
            Self::ChainLightning => "Storm cage",
            Self::FireArrows => "Wildfire",
            Self::HookBlade => "Razor halo",
            Self::DamageAura => "Radiant wall",
            Self::Mines => "Minefield",
        }
    }

    pub fn line(self) -> &'static str {
        match self {
            Self::OrbitBlades => "Blades circle you",
            Self::ChainLightning => "Shock the toughest enemy, then jump",
            Self::FireArrows => "Set the ground on fire",
            Self::HookBlade => "A blade flies out and returns",
            Self::DamageAura => "Burn everything around you",
            Self::Mines => "Drop mines at your feet",
        }
    }

    pub fn paired(self) -> Upgrade {
        match self {
            Self::OrbitBlades => Upgrade::Duration,
            Self::ChainLightning => Upgrade::Crit,
            Self::FireArrows => Upgrade::Area,
            Self::HookBlade => Upgrade::Haste,
            Self::DamageAura => Upgrade::Vigor,
            Self::Mines => Upgrade::Power,
        }
    }

    fn levels(self) -> [ArmLevel; 5] {
        match self {
            Self::OrbitBlades => [
                arm(5.0, 2, 22.0, 1.5, 3.0),
                arm(4.8, 3, 26.0, 1.6, 3.5),
                arm(4.6, 3, 30.0, 1.7, 4.0),
                arm(4.4, 4, 34.0, 1.8, 4.5),
                arm(4.2, 5, 40.0, 1.9, 5.0),
            ],
            Self::ChainLightning => [
                arm(3.0, 3, 35.0, 2.4, 0.0),
                arm(2.8, 4, 42.0, 2.5, 0.0),
                arm(2.6, 5, 50.0, 2.6, 0.0),
                arm(2.3, 6, 58.0, 2.7, 0.0),
                arm(2.0, 7, 68.0, 2.8, 0.0),
            ],
            Self::FireArrows => [
                arm(3.5, 1, 10.0, 0.9, 2.5),
                arm(3.3, 1, 13.0, 1.0, 2.75),
                arm(3.0, 2, 14.0, 1.1, 3.0),
                arm(2.8, 2, 17.0, 1.2, 3.25),
                arm(2.5, 3, 20.0, 1.3, 3.5),
            ],
            Self::HookBlade => [
                arm(2.4, 1, 40.0, 0.35, 0.0),
                arm(2.2, 1, 54.0, 0.4, 0.0),
                arm(2.1, 2, 54.0, 0.45, 0.0),
                arm(1.9, 2, 66.0, 0.5, 0.0),
                arm(1.7, 3, 76.0, 0.55, 0.0),
            ],
            Self::DamageAura => [
                arm(0.8, 1, 8.0, 1.5, 0.0),
                arm(0.75, 1, 10.0, 1.7, 0.0),
                arm(0.7, 1, 13.0, 1.9, 0.0),
                arm(0.62, 1, 16.0, 2.1, 0.0),
                arm(0.55, 1, 20.0, 2.3, 0.0),
            ],
            Self::Mines => [
                arm(3.0, 1, 60.0, 1.1, 6.0),
                arm(2.8, 2, 75.0, 1.2, 6.0),
                arm(2.5, 2, 95.0, 1.3, 7.0),
                arm(2.3, 3, 115.0, 1.4, 7.0),
                arm(2.0, 3, 140.0, 1.5, 8.0),
            ],
        }
    }

    pub fn level(self, rank: u8) -> ArmLevel {
        self.levels()[usize::from(rank.clamp(1, TOP_RANK)) - 1]
    }

    pub fn evolved(self) -> ArmLevel {
        match self {
            Self::OrbitBlades => arm(1.0, 6, 55.0, 2.5, 5.0),
            Self::ChainLightning => arm(1.5, 14, 100.0, 3.2, 0.0),
            Self::FireArrows => arm(2.2, 5, 30.0, 1.7, 4.0),
            Self::HookBlade => arm(1.5, 6, 90.0, 0.65, 0.0),
            Self::DamageAura => arm(0.5, 1, 32.0, 3.0, 0.0),
            Self::Mines => arm(1.8, 6, 220.0, 1.9, 9.0),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Evolution {
    pub name: &'static str,
    pub paired: Upgrade,
    pub cooldown: f32,
    pub damage: f32,
    pub area: f32,
    pub extra: u32,
    pub form: Form,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Form {
    Stronger,
    FullCircle,
    Pierce(u32),
}

pub fn signature_evolution(hero: &str) -> Option<Evolution> {
    use Form::{FullCircle, Pierce, Stronger};
    let (name, paired, [cooldown, damage, area], extra, form) = match hero {
        "pella" => (
            "Magnesium rain",
            Upgrade::Area,
            [0.882, 1.188, 1.174],
            1,
            Stronger,
        ),
        "sivra" => (
            "Living cure",
            Upgrade::Regen,
            [0.889, 1.122, 1.167],
            0,
            Stronger,
        ),
        "brontel" => (
            "Siege gate",
            Upgrade::Plating,
            [0.917, 1.184, 1.114],
            0,
            FullCircle,
        ),
        "torven" => (
            "Hard target",
            Upgrade::Haste,
            [0.833, 1.133, 1.0],
            0,
            Pierce(3),
        ),
        "kestil" => (
            "Wind cutter",
            Upgrade::Swift,
            [0.923, 1.15, 1.132],
            0,
            Stronger,
        ),
        "dorrum" => (
            "Aftershock",
            Upgrade::Power,
            [0.893, 1.167, 1.117],
            0,
            Stronger,
        ),
        "veskir" => (
            "True flight",
            Upgrade::Crit,
            [0.85, 1.171, 1.25],
            0,
            Pierce(u32::MAX),
        ),
        "nacreth" => (
            "Black ice",
            Upgrade::Duration,
            [0.909, 1.161, 1.167],
            1,
            Stronger,
        ),
        "tullo" => (
            "Breaker robots",
            Upgrade::Magnet,
            [0.833, 1.161, 1.154],
            0,
            Stronger,
        ),
        "ombru" => (
            "Blast furnace",
            Upgrade::Vigor,
            [0.85, 1.2, 1.115],
            0,
            Stronger,
        ),
        _ => return None,
    };
    Some(Evolution {
        name,
        paired,
        cooldown,
        damage,
        area,
        extra,
        form,
    })
}
