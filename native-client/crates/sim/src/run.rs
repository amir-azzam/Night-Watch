use crate::{
    combat::{AimMode, Dash, Threat, in_arc, mitigate, pick_target, segment_hits_circle},
    crowd::{Crowd, Enemy, spawn_position},
    gpu::Limits,
    hero::{Attack, Hero, WeaponLevel},
    math::Vec2,
    progression::{Build, Card, Upgrade, card, offer, xp_to_next},
    rng::Rng,
    waves::{hp_scale, kind_for, spawns_per_second, target_alive},
};

pub const ARENA_HALF: f32 = 30.0;

const MAX_STEP_SECONDS: f32 = 0.05;
const SPAWN_NEAREST: f32 = 15.0;
const SPAWN_SPREAD: f32 = 3.0;
const SPAWN_TRIES: usize = 12;
const MELEE_SIGHT: f32 = 4.0;
const SHORTEST_THROW: f32 = 1.0;
const FLARE_SPEED: f32 = 14.0;
const FLARE_FAN: f32 = 0.16;
const REPEAT_BURST_SHARE: f32 = 0.3;
const BOLT_SPEED: f32 = 28.0;
const EXTRA_CUT_SECONDS: f32 = 0.12;
const ORB_SPEED: f32 = 14.0;
const ORB_TOUCH: f32 = 0.5;
const LEVEL_UP_HEAL: f32 = 0.1;
const HURT_SECONDS: f32 = 0.25;

#[derive(Default, Clone, Copy)]
pub struct Input {
    pub movement: Vec2,
    pub dash: bool,
    pub aim_offset: Option<Vec2>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum ShotKind {
    Bolt,
    Flare,
}

pub struct Shot {
    pub kind: ShotKind,
    pub pos: Vec2,
    pub velocity: Vec2,
    range_left: f32,
    area: f32,
    damage: f32,
    volley: u32,
}

pub struct Orb {
    pub pos: Vec2,
    pub value: u32,
    pulled: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum EffectKind {
    Burst,
    Slash,
    Death,
}

impl EffectKind {
    fn life(self) -> f32 {
        match self {
            Self::Burst => 0.28,
            Self::Slash => 0.14,
            Self::Death => 0.25,
        }
    }
}

pub struct Effect {
    pub kind: EffectKind,
    pub pos: Vec2,
    pub direction: Vec2,
    pub radius: f32,
    age: f32,
}

impl Effect {
    pub fn progress(&self) -> f32 {
        (self.age / self.kind.life()).min(1.0)
    }
}

pub struct Run {
    pub hero: Hero,
    pub build: Build,
    pub spawning: bool,
    pub player: Vec2,
    pub facing: Vec2,
    pub crowd: Crowd,
    pub shots: Vec<Shot>,
    pub orbs: Vec<Orb>,
    pub effects: Vec<Effect>,
    pub kills: u32,
    pub gold: u64,
    pub xp: u32,
    pub level: u32,
    pub offer: Option<[Upgrade; 3]>,
    pub seconds: f32,
    pub hp: f32,
    pub aim_mode: AimMode,
    pub target: Option<Vec2>,
    target_in_reach: bool,
    limits: Limits,
    rng: Rng,
    dash: Dash,
    hurt: f32,
    attack_wait: f32,
    extra_cuts: u32,
    cut_wait: f32,
    volley: u32,
    spawn_credit: f32,
    stress: Option<usize>,
    was_stressed: bool,
    found: Vec<usize>,
}

impl Run {
    pub fn new(hero: Hero, limits: Limits, seed: u64) -> Self {
        Self {
            hp: hero.max_hp,
            hero,
            build: Build::default(),
            spawning: true,
            player: Vec2::ZERO,
            facing: Vec2::X,
            crowd: Crowd::default(),
            shots: Vec::with_capacity(limits.shots),
            orbs: Vec::with_capacity(limits.orbs),
            effects: Vec::with_capacity(limits.effects),
            kills: 0,
            gold: 0,
            xp: 0,
            level: 1,
            offer: None,
            seconds: 0.0,
            aim_mode: AimMode::Auto,
            target: None,
            target_in_reach: false,
            limits,
            rng: Rng::new(seed),
            dash: Dash::default(),
            hurt: 0.0,
            attack_wait: 0.0,
            extra_cuts: 0,
            cut_wait: 0.0,
            volley: 0,
            spawn_credit: 0.0,
            stress: None,
            was_stressed: false,
            found: Vec::new(),
        }
    }

    pub fn step(&mut self, dt: f32, input: &Input) {
        if self.is_over() || self.offer.is_some() || !dt.is_finite() || dt <= 0.0 {
            return;
        }
        let dt = dt.min(MAX_STEP_SECONDS);
        self.seconds += dt;
        self.hurt = (self.hurt - dt).max(0.0);
        self.move_player(dt, input);
        self.spawn(dt);
        let contact = if self.dash.active() {
            0.0
        } else {
            self.hero.hitbox
        };
        self.crowd.step(dt, self.player, contact, ARENA_HALF);
        self.aim(input);
        self.attack(dt, input);
        self.fly_shots(dt);
        self.take_bites();
        self.dash.tick(dt);
        self.collect_dead();
        self.pull_orbs(dt);
        self.age_effects(dt);
    }

    fn move_player(&mut self, dt: f32, input: &Input) {
        let heading = input.movement.normalize_or_zero();
        if input.dash {
            let direction = if heading == Vec2::ZERO {
                self.facing
            } else {
                heading
            };
            self.dash.start(direction);
        }
        let velocity = self
            .dash
            .velocity()
            .unwrap_or(heading * self.build.move_speed(&self.hero));
        self.player = (self.player + velocity * dt).clamped(ARENA_HALF);
    }

    fn spawn(&mut self, dt: f32) {
        if let Some(count) = self.stress {
            while self.crowd.enemies.len() < count {
                self.spawn_one();
            }
            return;
        }
        if !self.spawning {
            return;
        }
        let wanted = target_alive(self.seconds).min(self.limits.enemies);
        self.spawn_credit += spawns_per_second(self.seconds) * dt;
        while self.spawn_credit >= 1.0 && self.crowd.enemies.len() < wanted {
            self.spawn_credit -= 1.0;
            self.spawn_one();
        }
        self.spawn_credit = self.spawn_credit.min(1.0);
    }

    fn spawn_one(&mut self) {
        let mut at = self.player - self.player.normalize_or_zero() * SPAWN_NEAREST;
        for _ in 0..SPAWN_TRIES {
            let angle = self.rng.unit() * std::f32::consts::TAU;
            let distance = SPAWN_NEAREST + self.rng.unit() * SPAWN_SPREAD;
            let candidate = self.player + Vec2::from_angle(angle) * distance;
            if candidate.within(ARENA_HALF) {
                at = candidate;
                break;
            }
        }
        let kind = kind_for(self.seconds, self.rng.unit());
        self.crowd
            .enemies
            .push(Enemy::new(kind, at, hp_scale(self.seconds)));
    }

    fn aim(&mut self, input: &Input) {
        self.target = None;
        self.target_in_reach = false;
        match self.aim_mode {
            AimMode::Cursor => {
                let direction = input.aim_offset.unwrap_or_default().normalize_or_zero();
                if direction != Vec2::ZERO {
                    self.facing = direction;
                }
            }
            AimMode::Auto => {
                let sight = self.hero.weapon_range.max(MELEE_SIGHT);
                let weapon = self.build.weapon(&self.hero);
                let threats = self.crowd.enemies.iter().map(|enemy| Threat {
                    at: enemy.pos,
                    danger: enemy.kind.danger(),
                    reach: match self.hero.attack {
                        Attack::Arc { .. } => weapon.area + enemy.kind.radius(),
                        Attack::Bolt | Attack::Burst => self.hero.weapon_range,
                    },
                });
                if let Some(target) = pick_target(self.player, sight, threats) {
                    self.target = Some(self.crowd.enemies[target.index].pos);
                    self.target_in_reach = target.in_reach;
                }
                let direction = self
                    .target
                    .map_or(input.movement, |at| at - self.player)
                    .normalize_or_zero();
                if direction != Vec2::ZERO {
                    self.facing = direction;
                }
            }
        }
    }

    fn attack(&mut self, dt: f32, input: &Input) {
        let weapon = self.build.weapon(&self.hero);
        self.attack_wait = (self.attack_wait - dt).max(0.0);
        if self.extra_cuts > 0 {
            self.cut_wait -= dt;
            if self.cut_wait <= 0.0 {
                self.cut_wait += EXTRA_CUT_SECONDS;
                self.extra_cuts -= 1;
                self.swing(weapon);
            }
        }
        if self.attack_wait > 0.0 || !self.has_something_to_attack() {
            return;
        }
        self.attack_wait = weapon.cooldown;
        match self.hero.attack {
            Attack::Arc { .. } => {
                self.swing(weapon);
                self.extra_cuts = weapon.count - 1;
                self.cut_wait = EXTRA_CUT_SECONDS;
            }
            Attack::Bolt => self.shoot_bolts(weapon),
            Attack::Burst => self.throw_flares(weapon, input.aim_offset),
        }
    }

    fn has_something_to_attack(&self) -> bool {
        self.aim_mode == AimMode::Cursor || self.target_in_reach
    }

    fn roll_damage(&mut self, damage: f32) -> f32 {
        if self.rng.unit() < self.hero.crit_chance {
            damage * self.hero.crit_multiplier
        } else {
            damage
        }
    }

    fn swing(&mut self, weapon: WeaponLevel) {
        let Attack::Arc { half_angle } = self.hero.attack else {
            return;
        };
        let mut found = std::mem::take(&mut self.found);
        self.crowd.near(self.player, weapon.area, &mut found);
        for &index in &found {
            let (at, radius) = {
                let enemy = &self.crowd.enemies[index];
                (enemy.pos, enemy.kind.radius())
            };
            if in_arc(
                self.player,
                self.facing,
                weapon.area,
                half_angle,
                at,
                radius,
            ) {
                let damage = self.roll_damage(weapon.damage);
                let away = (at - self.player).normalize_or_zero();
                self.crowd.hit(index, damage, away, self.hero.knockback);
            }
        }
        self.found = found;
        self.show(EffectKind::Slash, self.player, self.facing, weapon.area);
    }

    fn shoot_bolts(&mut self, weapon: WeaponLevel) {
        let middle = (weapon.count - 1) as f32 / 2.0;
        for index in 0..weapon.count {
            let direction = self.facing.rotated((index as f32 - middle) * FLARE_FAN);
            self.launch(
                ShotKind::Bolt,
                direction * BOLT_SPEED,
                self.hero.weapon_range,
                weapon,
            );
        }
    }

    fn throw_flares(&mut self, weapon: WeaponLevel, aim_offset: Option<Vec2>) {
        self.volley = self.volley.wrapping_add(1).max(1);
        let range = self.hero.weapon_range;
        if self.aim_mode == AimMode::Cursor {
            let distance = aim_offset
                .map_or(range, Vec2::length)
                .clamp(SHORTEST_THROW.min(range), range);
            let middle = (weapon.count - 1) as f32 / 2.0;
            for index in 0..weapon.count {
                let direction = self.facing.rotated((index as f32 - middle) * FLARE_FAN);
                self.launch(ShotKind::Flare, direction * FLARE_SPEED, distance, weapon);
            }
            return;
        }
        let mut spots: Vec<(f32, Vec2)> = self
            .crowd
            .enemies
            .iter()
            .map(|enemy| (enemy.pos.distance(self.player), enemy.pos))
            .filter(|(distance, _)| *distance <= range)
            .collect();
        spots.sort_by(|a, b| a.0.total_cmp(&b.0));
        for (distance, at) in spots.into_iter().take(weapon.count as usize) {
            let direction = (at - self.player).normalize_or_zero();
            self.launch(ShotKind::Flare, direction * FLARE_SPEED, distance, weapon);
        }
    }

    fn launch(&mut self, kind: ShotKind, velocity: Vec2, range: f32, weapon: WeaponLevel) {
        if self.shots.len() >= self.limits.shots {
            return;
        }
        let damage = self.roll_damage(weapon.damage);
        self.shots.push(Shot {
            kind,
            pos: self.player,
            velocity,
            range_left: range,
            area: weapon.area,
            damage,
            volley: self.volley,
        });
    }

    fn fly_shots(&mut self, dt: f32) {
        let mut found = std::mem::take(&mut self.found);
        for index in (0..self.shots.len()).rev() {
            let shot = &mut self.shots[index];
            let from = shot.pos;
            let direction = shot.velocity.normalize_or_zero();
            let travel = (shot.velocity.length() * dt).min(shot.range_left);
            shot.pos += direction * travel;
            shot.range_left -= travel;
            let to = shot.pos;
            let width = match shot.kind {
                ShotKind::Bolt => shot.area,
                ShotKind::Flare => 0.0,
            };
            self.crowd
                .near((from + to) * 0.5, travel * 0.5 + width, &mut found);
            let enemies = &self.crowd.enemies;
            let struck = found
                .iter()
                .copied()
                .filter(|&hit| {
                    let enemy = &enemies[hit];
                    segment_hits_circle(from, to, enemy.pos, width + enemy.kind.radius())
                })
                .min_by(|&a, &b| {
                    let along = |hit: usize| (enemies[hit].pos - from).dot(direction);
                    along(a).total_cmp(&along(b))
                });
            if struck.is_none() && shot.range_left > 0.0 {
                continue;
            }
            let shot = self.shots.swap_remove(index);
            match (shot.kind, struck) {
                (ShotKind::Bolt, Some(hit)) => {
                    self.crowd
                        .hit(hit, shot.damage, direction, self.hero.knockback);
                }
                (ShotKind::Bolt, None) => {}
                (ShotKind::Flare, _) => self.burst(&shot, &mut found),
            }
        }
        self.found = found;
    }

    fn burst(&mut self, shot: &Shot, found: &mut Vec<usize>) {
        self.crowd.near(shot.pos, shot.area, found);
        for &index in found.iter() {
            let enemy = &mut self.crowd.enemies[index];
            let share = if enemy.last_volley == shot.volley {
                REPEAT_BURST_SHARE
            } else {
                1.0
            };
            enemy.last_volley = shot.volley;
            let away = (enemy.pos - shot.pos).normalize_or_zero();
            self.crowd
                .hit(index, shot.damage * share, away, self.hero.knockback);
        }
        self.show(EffectKind::Burst, shot.pos, Vec2::X, shot.area);
    }

    fn take_bites(&mut self) {
        if self.dash.active() || self.stress.is_some() {
            return;
        }
        let bites = self.crowd.bite(self.player, self.hero.hitbox);
        if bites > 0.0 {
            self.hp = (self.hp - mitigate(bites, self.build.armor(&self.hero))).max(0.0);
            self.hurt = HURT_SECONDS;
        }
    }

    fn collect_dead(&mut self) {
        for (kind, at) in self.crowd.remove_dead() {
            self.show(EffectKind::Death, at, Vec2::X, kind.radius() * 2.0);
            if self.stress.is_none() {
                self.kills += 1;
                self.gold += u64::from(kind.reward());
                self.drop_orb(at, kind.reward());
            }
        }
    }

    pub fn drop_orb(&mut self, pos: Vec2, value: u32) {
        if self.orbs.len() < self.limits.orbs {
            self.orbs.push(Orb {
                pos,
                value,
                pulled: false,
            });
        } else if let Some(orb) = self.orbs.last_mut() {
            orb.value = orb.value.saturating_add(value);
        }
    }

    fn pull_orbs(&mut self, dt: f32) {
        let reach = self.build.pickup_radius(&self.hero).max(ORB_TOUCH);
        let player = self.player;
        let mut gained = 0u32;
        self.orbs.retain_mut(|orb| {
            let offset = player - orb.pos;
            let distance = offset.length();
            orb.pulled |= distance <= reach;
            if !orb.pulled {
                return true;
            }
            let travel = ORB_SPEED * dt;
            if distance <= ORB_TOUCH + travel {
                gained = gained.saturating_add(orb.value);
                return false;
            }
            orb.pos += offset.normalize_or_zero() * travel;
            true
        });
        self.xp = self.xp.saturating_add(gained);
        self.check_level_up();
    }

    fn check_level_up(&mut self) {
        let needed = xp_to_next(self.level);
        if self.xp >= needed && self.offer.is_none() && !self.is_over() {
            self.xp -= needed;
            self.level += 1;
            self.hp = (self.hp + self.max_hp() * LEVEL_UP_HEAL).min(self.max_hp());
            self.offer = Some(offer(&self.hero, &self.build, &mut self.rng));
        }
    }

    pub fn choose(&mut self, index: usize) -> bool {
        let Some(&upgrade) = self.offer.as_ref().and_then(|cards| cards.get(index)) else {
            return false;
        };
        let before = self.max_hp();
        self.build.apply(upgrade);
        self.hp += self.max_hp() - before;
        self.offer = None;
        self.check_level_up();
        true
    }

    pub fn cards(&self) -> Option<[Card; 3]> {
        self.offer
            .map(|offered| offered.map(|upgrade| card(&self.hero, &self.build, upgrade)))
    }

    fn show(&mut self, kind: EffectKind, pos: Vec2, direction: Vec2, radius: f32) {
        if self.effects.len() >= self.limits.effects {
            self.effects.remove(0);
        }
        self.effects.push(Effect {
            kind,
            pos,
            direction,
            radius,
            age: 0.0,
        });
    }

    fn age_effects(&mut self, dt: f32) {
        self.effects.retain_mut(|effect| {
            effect.age += dt;
            effect.age < effect.kind.life()
        });
    }

    pub fn is_over(&self) -> bool {
        self.hp <= 0.0
    }

    pub fn max_hp(&self) -> f32 {
        self.build.max_hp(&self.hero)
    }

    pub fn dash_ready(&self) -> f32 {
        self.dash.ready_fraction()
    }

    pub fn dashing(&self) -> bool {
        self.dash.active()
    }

    pub fn hurt_fraction(&self) -> f32 {
        self.hurt / HURT_SECONDS
    }

    pub fn stress(&self) -> Option<usize> {
        self.stress
    }

    pub fn set_stress(&mut self, count: Option<usize>) {
        self.stress = count;
        self.was_stressed |= count.is_some();
        self.orbs.clear();
        self.crowd.enemies.clear();
        for index in 0..count.unwrap_or(0) {
            let kind = kind_for(self.seconds, self.rng.unit());
            self.crowd
                .enemies
                .push(Enemy::new(kind, spawn_position(index), 1.0));
        }
    }

    pub fn start_stage(&mut self, count: usize, seed: u64) {
        *self = Self {
            aim_mode: self.aim_mode,
            ..Self::new(self.hero.clone(), self.limits, seed)
        };
        self.set_stress(Some(count));
    }

    pub fn counts_for_records(&self) -> bool {
        !self.was_stressed
    }
}
