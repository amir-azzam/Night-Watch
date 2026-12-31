use crate::math::Vec2;

const DASH_SPEED: f32 = 16.0;
const DASH_SECONDS: f32 = 0.18;
const DASH_COOLDOWN: f32 = 1.6;

pub fn mitigate(damage: f32, armor: f32) -> f32 {
    damage * 100.0 / (100.0 + armor.max(0.0))
}

pub fn segment_hits_circle(from: Vec2, to: Vec2, centre: Vec2, radius: f32) -> bool {
    let path = to - from;
    let length_squared = path.length_squared();
    let along = if length_squared > 0.0 {
        ((centre - from).dot(path) / length_squared).clamp(0.0, 1.0)
    } else {
        0.0
    };
    (from + path * along).distance(centre) <= radius
}

pub fn in_arc(
    origin: Vec2,
    direction: Vec2,
    reach: f32,
    half_angle: f32,
    target: Vec2,
    target_radius: f32,
) -> bool {
    let offset = target - origin;
    let distance = offset.length();
    if distance > reach + target_radius {
        return false;
    }
    distance <= target_radius || offset.dot(direction) >= half_angle.cos() * distance
}

pub struct Threat {
    pub at: Vec2,
    pub danger: f32,
    pub reach: f32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Target {
    pub index: usize,
    pub in_reach: bool,
}

pub fn pick_target(
    origin: Vec2,
    sight: f32,
    threats: impl Iterator<Item = Threat>,
) -> Option<Target> {
    threats
        .enumerate()
        .filter_map(|(index, threat)| {
            let distance = origin.distance(threat.at);
            let in_reach = distance <= threat.reach;
            (in_reach || distance <= sight)
                .then_some((Target { index, in_reach }, distance / threat.danger))
        })
        .min_by(|(a, near_a), (b, near_b)| {
            b.in_reach.cmp(&a.in_reach).then(near_a.total_cmp(near_b))
        })
        .map(|(target, _)| target)
}

pub fn ground_point(origin: [f32; 3], direction: [f32; 3]) -> Option<Vec2> {
    let [x, height, z] = origin;
    let [dx, dy, dz] = direction;
    if dy > -1e-4 {
        return None;
    }
    let along = -height / dy;
    Some(Vec2::new(x + dx * along, z + dz * along))
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum AimMode {
    Auto,
    Cursor,
}

impl AimMode {
    pub fn toggled(self) -> Self {
        match self {
            Self::Auto => Self::Cursor,
            Self::Cursor => Self::Auto,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Auto => "AUTO",
            Self::Cursor => "CURSOR",
        }
    }
}

#[derive(Default)]
pub struct Dash {
    direction: Vec2,
    seconds_left: f32,
    cooldown_left: f32,
}

impl Dash {
    pub fn start(&mut self, direction: Vec2) -> bool {
        let direction = direction.normalize_or_zero();
        if self.cooldown_left > 0.0 || direction == Vec2::ZERO {
            return false;
        }
        self.direction = direction;
        self.seconds_left = DASH_SECONDS;
        self.cooldown_left = DASH_COOLDOWN;
        true
    }

    pub fn active(&self) -> bool {
        self.seconds_left > 0.0
    }

    pub fn velocity(&self) -> Option<Vec2> {
        self.active().then(|| self.direction * DASH_SPEED)
    }

    pub fn tick(&mut self, dt: f32) {
        self.seconds_left = (self.seconds_left - dt).max(0.0);
        self.cooldown_left = (self.cooldown_left - dt).max(0.0);
    }

    pub fn ready_fraction(&self) -> f32 {
        1.0 - self.cooldown_left / DASH_COOLDOWN
    }
}
