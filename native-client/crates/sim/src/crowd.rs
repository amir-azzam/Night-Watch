use crate::{map::WALL_BODY, math::Vec2, nav::Ground};

const CELL_METRES: f32 = 1.0;
const KNOCKBACK_DECAY: f32 = 8.0;
const FLASH_SECONDS: f32 = 0.12;
const SEPARATION_RATE: f32 = 20.0;
const MAX_SEPARATION_SHARE: f32 = 0.5;
const MAX_SEPARATION_STEP: f32 = 0.25;
const BITE_REACH: f32 = 0.1;
const SLAM_COOLDOWN: f32 = 4.0;
const SLAM_RANGE: f32 = 2.4;
const ELITE_KNOCKBACK: f32 = 0.15;
const GOLDEN_ANGLE: f32 = 2.399_963_1;

pub struct SpatialHash {
    cell: f32,
    starts: Vec<u32>,
    entries: Vec<Entry>,
}

#[derive(Clone, Copy, Default)]
struct Entry {
    cell: (i32, i32),
    at: Vec2,
    index: u32,
}

impl SpatialHash {
    pub fn new(cell: f32) -> Self {
        Self {
            cell,
            starts: Vec::new(),
            entries: Vec::new(),
        }
    }

    fn cell_of(&self, at: Vec2) -> (i32, i32) {
        (
            (at.x / self.cell).floor() as i32,
            (at.y / self.cell).floor() as i32,
        )
    }

    fn bucket(cell: (i32, i32), buckets: usize) -> usize {
        let mixed =
            (cell.0 as u32).wrapping_mul(0x9E37_79B1) ^ (cell.1 as u32).wrapping_mul(0x85EB_CA77);
        (mixed ^ (mixed >> 15)) as usize & (buckets - 1)
    }

    pub fn rebuild(&mut self, points: &[Vec2]) {
        let buckets = (points.len() * 2).next_power_of_two().max(16);
        self.starts.clear();
        self.starts.resize(buckets + 1, 0);
        self.entries.clear();
        self.entries.resize(points.len(), Entry::default());
        for &at in points {
            let bucket = Self::bucket(self.cell_of(at), buckets);
            self.starts[bucket] += 1;
        }
        let mut end = 0;
        for start in &mut self.starts {
            end += *start;
            *start = end;
        }
        for (index, &at) in points.iter().enumerate() {
            let cell = self.cell_of(at);
            let bucket = Self::bucket(cell, buckets);
            self.starts[bucket] -= 1;
            self.entries[self.starts[bucket] as usize] = Entry {
                cell,
                at,
                index: index as u32,
            };
        }
    }

    pub fn for_each_near(&self, at: Vec2, radius: f32, mut visit: impl FnMut(usize, Vec2)) {
        if self.entries.is_empty() {
            return;
        }
        let buckets = self.starts.len() - 1;
        let reach = Vec2::new(radius, radius);
        let (low, high) = (self.cell_of(at - reach), self.cell_of(at + reach));
        for cell in (low.0..=high.0).flat_map(|x| (low.1..=high.1).map(move |y| (x, y))) {
            let bucket = Self::bucket(cell, buckets);
            let range = self.starts[bucket] as usize..self.starts[bucket + 1] as usize;
            for entry in &self.entries[range] {
                if entry.cell == cell && entry.at.distance(at) <= radius {
                    visit(entry.index as usize, entry.at);
                }
            }
        }
    }
}

pub fn spawn_position(index: usize) -> Vec2 {
    Vec2::from_angle(index as f32 * GOLDEN_ANGLE) * (2.5 + 0.42 * (index as f32).sqrt())
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum EnemyKind {
    Shambler,
    Runner,
    Brute,
    Elite,
}

struct KindStats {
    radius: f32,
    hp: f32,
    speed: f32,
    bite: f32,
    bite_seconds: f32,
    danger: f32,
    reward: u32,
}

impl EnemyKind {
    pub const MAX_RADIUS: f32 = 0.8;

    fn stats(self) -> KindStats {
        match self {
            Self::Shambler => KindStats {
                radius: 0.35,
                hp: 20.0,
                speed: 2.2,
                bite: 35.0,
                bite_seconds: 0.8,
                danger: 1.0,
                reward: 1,
            },
            Self::Runner => KindStats {
                radius: 0.3,
                hp: 14.0,
                speed: 3.4,
                bite: 25.0,
                bite_seconds: 0.6,
                danger: 1.4,
                reward: 2,
            },
            Self::Brute => KindStats {
                radius: 0.6,
                hp: 110.0,
                speed: 1.7,
                bite: 90.0,
                bite_seconds: 1.1,
                danger: 1.2,
                reward: 6,
            },
            Self::Elite => KindStats {
                radius: Self::MAX_RADIUS,
                hp: 600.0,
                speed: 1.75,
                bite: 0.0,
                bite_seconds: SLAM_COOLDOWN,
                danger: 1.3,
                reward: 25,
            },
        }
    }

    pub fn radius(self) -> f32 {
        self.stats().radius
    }

    pub fn danger(self) -> f32 {
        self.stats().danger
    }

    pub fn reward(self) -> u32 {
        self.stats().reward
    }
}

pub struct Enemy {
    pub kind: EnemyKind,
    pub pos: Vec2,
    pub hp: f32,
    pub flash: f32,
    pub heading: Vec2,
    pub last_volley: u32,
    pub id: u32,
    pub hunted: bool,
    slow_share: f32,
    slow_left: f32,
    burn_rate: f32,
    burn_left: f32,
    knockback: Vec2,
    bite_wait: f32,
}

impl Enemy {
    pub fn new(kind: EnemyKind, pos: Vec2, hp_scale: f32) -> Self {
        Self {
            kind,
            pos,
            hp: kind.stats().hp * hp_scale,
            flash: 0.0,
            heading: Vec2::Y,
            last_volley: 0,
            id: 0,
            hunted: false,
            slow_share: 0.0,
            slow_left: 0.0,
            burn_rate: 0.0,
            burn_left: 0.0,
            knockback: Vec2::ZERO,
            bite_wait: 0.0,
        }
    }

    pub fn alive(&self) -> bool {
        self.hp > 0.0
    }

    pub fn slow(&mut self, share: f32, seconds: f32) {
        if share >= self.slow_share || self.slow_left <= 0.0 {
            self.slow_share = share;
            self.slow_left = seconds;
        }
    }

    pub fn slowed(&self) -> bool {
        self.slow_left > 0.0
    }

    pub fn ignite(&mut self, per_second: f32, seconds: f32) {
        self.burn_rate = per_second;
        self.burn_left = seconds;
    }

    fn feel_effects(&mut self, dt: f32) -> f32 {
        self.hp -= self.burn_rate * self.burn_left.clamp(0.0, dt);
        self.burn_left -= dt;
        self.slow_left -= dt;
        if self.slowed() {
            1.0 - self.slow_share
        } else {
            1.0
        }
    }
}

pub struct Crowd {
    pub enemies: Vec<Enemy>,
    last_id: u32,
    hash: SpatialHash,
    positions: Vec<Vec2>,
}

impl Default for Crowd {
    fn default() -> Self {
        Self {
            enemies: Vec::new(),
            last_id: 0,
            hash: SpatialHash::new(CELL_METRES),
            positions: Vec::new(),
        }
    }
}

impl Crowd {
    fn reindex(&mut self) {
        self.positions.clear();
        self.positions
            .extend(self.enemies.iter().map(|enemy| enemy.pos));
        self.hash.rebuild(&self.positions);
    }

    pub fn step(&mut self, dt: f32, player: Vec2, player_radius: f32, ground: &Ground) {
        self.reindex();
        let decay = (-KNOCKBACK_DECAY * dt).exp();
        let share = (SEPARATION_RATE * dt).min(MAX_SEPARATION_SHARE);
        for (index, enemy) in self.enemies.iter_mut().enumerate() {
            let KindStats { radius, speed, .. } = enemy.kind.stats();
            if enemy.id == 0 {
                self.last_id += 1;
                enemy.id = self.last_id;
            }
            let pace = speed * enemy.feel_effects(dt);
            let mut push = Vec2::ZERO;
            let from = enemy.pos;
            self.hash.for_each_near(from, radius * 2.0, |other, at| {
                if other == index {
                    return;
                }
                let gap = from.distance(at);
                let away = if gap > 1e-4 {
                    (from - at) * (1.0 / gap)
                } else {
                    Vec2::from_angle(index as f32 * GOLDEN_ANGLE)
                };
                push += away * (radius * 2.0 - gap);
            });
            let heading = ground.heading(from, player);
            if heading != Vec2::ZERO {
                enemy.heading = heading;
            }
            let push = push * share;
            let push = push * (MAX_SEPARATION_STEP / push.length().max(MAX_SEPARATION_STEP));
            let mut delta =
                heading * (pace * dt) + push + enemy.knockback * ((1.0 - decay) / KNOCKBACK_DECAY);
            enemy.knockback = enemy.knockback * decay;
            enemy.flash = (enemy.flash - dt).max(0.0);
            enemy.bite_wait = (enemy.bite_wait - dt).max(0.0);

            let offset = from + delta - player;
            let reach = player_radius + radius;
            if offset.length_squared() < reach * reach {
                let out = match offset.normalize_or_zero() {
                    Vec2::ZERO => Vec2::from_angle(index as f32 * GOLDEN_ANGLE),
                    out => out,
                };
                delta = player + out * reach - from;
            }
            enemy.pos = ground.map.slide(from, delta, WALL_BODY);
        }
        self.reindex();
    }

    pub fn near(&self, at: Vec2, radius: f32, found: &mut Vec<usize>) {
        found.clear();
        self.hash
            .for_each_near(at, radius + EnemyKind::MAX_RADIUS, |index, spot| {
                let enemy = &self.enemies[index];
                if enemy.alive() && spot.distance(at) <= radius + enemy.kind.radius() {
                    found.push(index);
                }
            });
    }

    pub fn bite(&mut self, player: Vec2, player_radius: f32) -> (f32, Vec<usize>) {
        let (mut total, mut biters) = (0.0, Vec::new());
        for (index, enemy) in self.enemies.iter_mut().enumerate() {
            let stats = enemy.kind.stats();
            let reach = player_radius + stats.radius + BITE_REACH;
            if stats.bite > 0.0
                && enemy.alive()
                && enemy.bite_wait <= 0.0
                && enemy.pos.distance(player) <= reach
            {
                enemy.bite_wait = stats.bite_seconds;
                total += stats.bite;
                biters.push(index);
            }
        }
        (total, biters)
    }

    pub fn start_slams(&mut self, player: Vec2) -> Vec<Vec2> {
        let ready = |enemy: &&mut Enemy| {
            enemy.kind == EnemyKind::Elite
                && enemy.alive()
                && enemy.bite_wait <= 0.0
                && enemy.pos.distance(player) <= SLAM_RANGE
        };
        self.enemies
            .iter_mut()
            .filter(ready)
            .map(|enemy| {
                enemy.bite_wait = SLAM_COOLDOWN;
                enemy.pos
            })
            .collect()
    }

    pub fn hit(&mut self, index: usize, damage: f32, direction: Vec2, knockback: f32) {
        let enemy = &mut self.enemies[index];
        enemy.hp -= damage;
        enemy.flash = FLASH_SECONDS;
        let share = if enemy.kind == EnemyKind::Elite {
            ELITE_KNOCKBACK
        } else {
            1.0
        };
        enemy.knockback = direction * (knockback * share * KNOCKBACK_DECAY);
    }

    pub fn remove_dead(&mut self) -> Vec<Enemy> {
        let mut dead = Vec::new();
        for index in (0..self.enemies.len()).rev() {
            if !self.enemies[index].alive() {
                let enemy = self.enemies.swap_remove(index);
                dead.push(enemy);
            }
        }
        dead
    }
}
