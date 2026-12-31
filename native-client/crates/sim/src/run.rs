mod arms;

use crate::{
    arsenal::Form,
    combat::{AimMode, Dash, Threat, in_arc, mitigate, pick_target, segment_hits_circle},
    crowd::{Crowd, Enemy, EnemyKind, spawn_position},
    events::{ActiveEvent, Director, EventKind, Signal},
    gear::ItemSet,
    gpu::Limits,
    hero::{Attack, Hero, WeaponLevel},
    map::{GameMap, WALL_BODY},
    math::Vec2,
    nav::Ground,
    progression::{Build, Card, Upgrade, access_offer, card, offer, xp_to_next},
    rng::Rng,
    waves::{elite_time, hp_scale, kind_for, spawns_per_second, target_alive},
};
use arms::Arms;
pub use arms::Trap;
use std::{f32::consts::PI, sync::Arc};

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
const ROBOT_SPEED: f32 = 11.0;
const RETURN_DAMAGE: f32 = 1.5;
const WALL_GAP: f32 = 0.02;
const RANDOM_SPOTS: usize = 60;
const SPIRAL_POINTS: usize = 28_000;
const SPIRAL_TURNS: usize = 8;
const MAX_ACCESS_CARDS: usize = 8;
const FIRESTORM_KILLS: u32 = 3;
const FIRESTORM_DAMAGE: f32 = 90.0;
const FIRESTORM_RADIUS: f32 = 1.3;
const BRAWLER_HITS: usize = 4;
const BRAWLER_HEAL: f32 = 0.015;
const BURN_SECONDS: f32 = 2.0;
const CARD_REACH: f32 = 1.0;
const REWARD_RADIUS: f32 = 5.0;
const REWARD_DAMAGE: f32 = 200.0;
const REWARD_HEAL: f32 = 0.15;
const EVENT_NEAREST: f32 = 5.0;
const EVENT_FARTHEST: f32 = 22.0;
const EVENT_RADIUS: f32 = 1.8;
const NOTICE_SECONDS: f32 = 3.0;

pub const SLAM_RADIUS: f32 = 2.3;
pub const SLAM_WARNING: f32 = 0.9;
const SLAM_DAMAGE: f32 = 160.0;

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
    Robot,
    Hook,
}

pub struct Shot {
    pub kind: ShotKind,
    pub pos: Vec2,
    pub velocity: Vec2,
    pub area: f32,
    range_left: f32,
    damage: f32,
    volley: u32,
    pierce: u32,
    struck: Vec<u32>,
    returning: bool,
}

pub struct Slam {
    pub at: Vec2,
    left: f32,
}

impl Slam {
    pub fn progress(&self) -> f32 {
        1.0 - (self.left / SLAM_WARNING).clamp(0.0, 1.0)
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum OfferSource {
    Level,
    Access,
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
    Pulse,
    Zap,
    Slam,
    Death,
}

impl EffectKind {
    fn life(self) -> f32 {
        match self {
            Self::Burst => 0.28,
            Self::Slash => 0.14,
            Self::Pulse => 0.2,
            Self::Zap => 0.12,
            Self::Slam => 0.3,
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
    pub ground: Ground,
    pub crowd: Crowd,
    pub shots: Vec<Shot>,
    pub orbs: Vec<Orb>,
    pub effects: Vec<Effect>,
    pub slams: Vec<Slam>,
    pub access_cards: Vec<Vec2>,
    pub kills: u32,
    pub gold: u64,
    pub xp: u32,
    xp_part: f32,
    pub level: u32,
    pub offer: Option<[Upgrade; 3]>,
    pub offer_source: OfferSource,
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
    arms: Arms,
    director: Director,
    next_elite: usize,
    access_waiting: u32,
    blasts: Vec<Vec2>,
    notice: Option<(&'static str, f32)>,
}

impl Run {
    pub fn new(hero: Hero, limits: Limits, seed: u64) -> Self {
        Self::on_map(hero, limits, seed, Arc::new(GameMap::open(ARENA_HALF)))
    }

    pub fn on_map(hero: Hero, limits: Limits, seed: u64, map: Arc<GameMap>) -> Self {
        let mut ground = Ground::new(map);
        let player = ground.map.spawn;
        ground.update(player);
        Self {
            hp: hero.max_hp,
            hero,
            build: Build::default(),
            spawning: true,
            player,
            facing: Vec2::X,
            ground,
            crowd: Crowd::default(),
            shots: Vec::with_capacity(limits.shots),
            orbs: Vec::with_capacity(limits.orbs),
            effects: Vec::with_capacity(limits.effects),
            slams: Vec::new(),
            access_cards: Vec::new(),
            kills: 0,
            gold: 0,
            xp: 0,
            xp_part: 0.0,
            level: 1,
            offer: None,
            offer_source: OfferSource::Level,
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
            arms: Arms::default(),
            director: Director::default(),
            next_elite: 0,
            access_waiting: 0,
            blasts: Vec::new(),
            notice: None,
        }
    }

    pub fn step(&mut self, dt: f32, input: &Input) {
        if self.is_over() || self.offer.is_some() || !dt.is_finite() || dt <= 0.0 {
            return;
        }
        let dt = dt.min(MAX_STEP_SECONDS);
        self.seconds += dt;
        self.hurt = (self.hurt - dt).max(0.0);
        self.notice = self
            .notice
            .map(|(text, left)| (text, left - dt))
            .filter(|(_, left)| *left > 0.0);
        self.move_player(dt, input);
        self.ground.update(self.player);
        self.spawn(dt);
        self.run_event(dt);
        let contact = if self.dash.active() {
            0.0
        } else {
            self.hero.hitbox
        };
        self.crowd.step(dt, self.player, contact, &self.ground);
        self.aim(input);
        self.attack(dt, input);
        self.use_arms(dt);
        self.fly_shots(dt);
        self.set_off_blasts();
        self.take_bites();
        self.take_slams(dt);
        self.recover(dt);
        self.dash.tick(dt);
        self.collect_dead();
        self.pick_up_cards();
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
        self.player = self.ground.map.slide(self.player, velocity * dt, WALL_BODY);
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
        if self.seconds >= elite_time(self.next_elite) {
            self.next_elite += 1;
            self.spawn_elite(false);
        }
        let elites = |enemy: &&Enemy| enemy.kind == EnemyKind::Elite;
        let elites = self.crowd.enemies.iter().filter(elites).count();
        let wanted = elites + target_alive(self.seconds).min(self.limits.enemies);
        self.spawn_credit += spawns_per_second(self.seconds) * dt;
        while self.spawn_credit >= 1.0 && self.crowd.enemies.len() < wanted {
            self.spawn_credit -= 1.0;
            self.spawn_one();
        }
        self.spawn_credit = self.spawn_credit.min(1.0);
    }

    fn can_stand(&self, at: Vec2) -> bool {
        !self.ground.map.blocked(at, WALL_BODY) && self.ground.reaches(at)
    }

    fn random_spot(&mut self) -> Vec2 {
        let half = self.ground.map.half;
        Vec2::new(self.rng.unit() - 0.5, self.rng.unit() - 0.5) * (half * 2.0)
    }

    fn spawn_point(&mut self) -> Vec2 {
        for _ in 0..SPAWN_TRIES {
            let angle = self.rng.unit() * std::f32::consts::TAU;
            let distance = SPAWN_NEAREST + self.rng.unit() * SPAWN_SPREAD;
            let candidate = self.player + Vec2::from_angle(angle) * distance;
            if self.can_stand(candidate) {
                return candidate;
            }
        }
        let mut best = self.ground.map.spawn;
        for _ in 0..RANDOM_SPOTS {
            let candidate = self.random_spot();
            if !self.can_stand(candidate) {
                continue;
            }
            let distance = candidate.distance(self.player);
            if distance >= SPAWN_NEAREST {
                return candidate;
            }
            if distance > best.distance(self.player) {
                best = candidate;
            }
        }
        best
    }

    fn spawn_one(&mut self) {
        let at = self.spawn_point();
        let kind = kind_for(self.seconds, self.rng.unit());
        self.crowd
            .enemies
            .push(Enemy::new(kind, at, hp_scale(self.seconds)));
    }

    fn spawn_elite(&mut self, hunted: bool) -> Vec2 {
        let at = self.spawn_point();
        let mut elite = Enemy::new(EnemyKind::Elite, at, hp_scale(self.seconds));
        elite.hunted = hunted;
        self.crowd.enemies.push(elite);
        at
    }

    fn run_event(&mut self, dt: f32) {
        if self.stress.is_some() || (!self.spawning && self.director.active.is_none()) {
            return;
        }
        let quarry = self.crowd.enemies.iter().find(|enemy| enemy.hunted);
        let quarry = quarry.map(|enemy| enemy.pos);
        match self.director.step(dt, self.seconds, self.player, quarry) {
            Signal::Quiet => {}
            Signal::Due(EventKind::Hold) => {
                let (at, radius) = self.event_site();
                self.director.begin(EventKind::Hold, at, radius);
            }
            Signal::Due(EventKind::Hunt) => {
                let at = self.spawn_elite(true);
                self.director.begin(EventKind::Hunt, at, EVENT_RADIUS);
            }
            Signal::Won(_) => self.pay_event(),
            Signal::Lost(_) => {
                for enemy in &mut self.crowd.enemies {
                    enemy.hunted = false;
                }
                self.notice = Some(("EVENT LOST", NOTICE_SECONDS));
            }
        }
    }

    fn event_site(&mut self) -> (Vec2, f32) {
        let fits = |run: &Self, at: Vec2| {
            let distance = at.distance(run.player);
            (EVENT_NEAREST..=EVENT_FARTHEST).contains(&distance) && run.can_stand(at)
        };
        let zones = self.ground.map.zones.iter();
        let zones: Vec<(Vec2, f32)> = zones
            .filter(|zone| fits(self, zone.at))
            .map(|zone| (zone.at, zone.radius.max(EVENT_RADIUS)))
            .collect();
        if let Some(&zone) = zones.get(self.rng.below(zones.len())) {
            return zone;
        }
        for _ in 0..RANDOM_SPOTS {
            let at = self.random_spot();
            if fits(self, at) {
                return (at, EVENT_RADIUS);
            }
        }
        (self.player, EVENT_RADIUS)
    }

    fn pay_event(&mut self) {
        self.access_waiting += 1;
        self.notice = Some(("EVENT WON: ACCESS CARD", NOTICE_SECONDS));
        self.heal(self.max_hp() * REWARD_HEAL);
        for orb in &mut self.orbs {
            orb.pulled = true;
        }
        for enemy in &mut self.crowd.enemies {
            if enemy.pos.distance(self.player) <= REWARD_RADIUS {
                enemy.hp -= REWARD_DAMAGE;
            }
        }
        self.show(EffectKind::Pulse, self.player, Vec2::X, REWARD_RADIUS);
    }

    pub fn event(&self) -> Option<&ActiveEvent> {
        self.director.active.as_ref()
    }

    pub fn notice(&self) -> Option<&'static str> {
        self.notice.map(|(text, _)| text)
    }

    fn heal(&mut self, amount: f32) {
        self.restore(amount * self.build.healing());
    }

    fn restore(&mut self, hp: f32) {
        self.hp = (self.hp + hp).min(self.max_hp());
    }

    fn sees(&self, from: Vec2, to: Vec2) -> bool {
        self.ground.map.sees(from, to)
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
                let widest = sight.max(weapon.area + EnemyKind::MAX_RADIUS);
                let mut seen = std::mem::take(&mut self.found);
                seen.clear();
                seen.extend((0..self.crowd.enemies.len()).filter(|&index| {
                    let at = self.crowd.enemies[index].pos;
                    at.distance(self.player) <= widest && self.sees(self.player, at)
                }));
                let threats = seen.iter().map(|&index| {
                    let enemy = &self.crowd.enemies[index];
                    Threat {
                        at: enemy.pos,
                        danger: enemy.kind.danger(),
                        reach: match self.hero.attack {
                            Attack::Arc { .. } | Attack::Pulse => weapon.area + enemy.kind.radius(),
                            _ => self.hero.weapon_range,
                        },
                    }
                });
                if let Some(target) = pick_target(self.player, sight, threats) {
                    self.target = Some(self.crowd.enemies[seen[target.index]].pos);
                    self.target_in_reach = target.in_reach;
                }
                self.found = seen;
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
            Attack::Burst => self.throw(ShotKind::Flare, weapon, input.aim_offset),
            Attack::Robots => self.throw(ShotKind::Robot, weapon, input.aim_offset),
            Attack::Pulse => {
                let hit = self.blast(self.player, weapon.area, weapon.damage, self.hero.knockback);
                self.reward_big_hit(hit.len());
                self.show(EffectKind::Pulse, self.player, Vec2::X, weapon.area);
            }
        }
    }

    fn has_something_to_attack(&self) -> bool {
        self.aim_mode == AimMode::Cursor || self.target_in_reach
    }

    pub fn roll_damage(&mut self, damage: f32) -> f32 {
        if self.rng.unit() < self.build.crit_chance(&self.hero) {
            damage * self.build.crit_multiplier(&self.hero)
        } else {
            damage
        }
    }

    fn strike(&mut self, index: usize, damage: f32, direction: Vec2, knockback: f32) {
        let distance = self.crowd.enemies[index].pos.distance(self.player);
        let share = self.build.damage_share(&self.hero, distance);
        self.crowd.hit(index, damage * share, direction, knockback);
        let burn = self.build.burn();
        if burn > 0.0 {
            let seconds = BURN_SECONDS * self.build.duration();
            self.crowd.enemies[index].ignite(burn, seconds);
        }
    }

    fn blast(&mut self, at: Vec2, area: f32, damage: f32, knockback: f32) -> Vec<usize> {
        let mut found = Vec::new();
        self.crowd.near(at, area, &mut found);
        found.retain(|&index| self.sees(at, self.crowd.enemies[index].pos));
        for &index in &found {
            let damage = self.roll_damage(damage);
            let away = (self.crowd.enemies[index].pos - at).normalize_or_zero();
            self.strike(index, damage, away, knockback);
        }
        found
    }

    fn reward_big_hit(&mut self, hits: usize) {
        if hits >= BRAWLER_HITS && self.build.has_set(ItemSet::Brawler) {
            self.heal(self.max_hp() * BRAWLER_HEAL);
        }
    }

    pub fn swing_half_angle(&self) -> Option<f32> {
        let Attack::Arc { half_angle } = self.hero.attack else {
            return None;
        };
        let form = self.build.evolution(&self.hero).map(|it| it.form);
        Some(if form == Some(Form::FullCircle) {
            PI
        } else {
            half_angle
        })
    }

    fn swing(&mut self, weapon: WeaponLevel) {
        let Some(half_angle) = self.swing_half_angle() else {
            return;
        };
        let mut found = std::mem::take(&mut self.found);
        self.crowd.near(self.player, weapon.area, &mut found);
        let mut hits = 0;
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
            ) && self.sees(self.player, at)
            {
                let damage = self.roll_damage(weapon.damage);
                let away = (at - self.player).normalize_or_zero();
                self.strike(index, damage, away, self.hero.knockback);
                hits += 1;
            }
        }
        self.found = found;
        self.reward_big_hit(hits);
        let kind = if half_angle < PI {
            EffectKind::Slash
        } else {
            EffectKind::Pulse
        };
        self.show(kind, self.player, self.facing, weapon.area);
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

    fn throw(&mut self, kind: ShotKind, weapon: WeaponLevel, aim_offset: Option<Vec2>) {
        let speed = if kind == ShotKind::Robot {
            ROBOT_SPEED
        } else {
            FLARE_SPEED
        };
        self.volley = self.volley.wrapping_add(1).max(1);
        let range = self.hero.weapon_range;
        if self.aim_mode == AimMode::Cursor {
            let distance = aim_offset
                .map_or(range, Vec2::length)
                .clamp(SHORTEST_THROW.min(range), range);
            let middle = (weapon.count - 1) as f32 / 2.0;
            for index in 0..weapon.count {
                let direction = self.facing.rotated((index as f32 - middle) * FLARE_FAN);
                self.launch(kind, direction * speed, distance, weapon);
            }
            return;
        }
        let mut spots: Vec<(f32, Vec2)> = self
            .crowd
            .enemies
            .iter()
            .map(|enemy| (enemy.pos.distance(self.player), enemy.pos))
            .filter(|&(distance, at)| distance <= range && self.sees(self.player, at))
            .collect();
        spots.sort_by(|a, b| a.0.total_cmp(&b.0));
        for (distance, at) in spots.into_iter().take(weapon.count as usize) {
            let direction = (at - self.player).normalize_or_zero();
            self.launch(kind, direction * speed, distance, weapon);
        }
    }

    fn launch(&mut self, kind: ShotKind, velocity: Vec2, range: f32, weapon: WeaponLevel) {
        let damage = self.roll_damage(weapon.damage);
        self.add_shot(Shot {
            kind,
            pos: self.player,
            velocity,
            area: weapon.area,
            range_left: range,
            damage,
            volley: self.volley,
            pierce: match kind {
                ShotKind::Bolt => self.build.pierce(&self.hero),
                _ => 1,
            },
            struck: Vec::new(),
            returning: false,
        });
    }

    fn add_shot(&mut self, shot: Shot) {
        if self.shots.len() < self.limits.shots {
            self.shots.push(shot);
        }
    }

    fn fly_shots(&mut self, dt: f32) {
        let mut found = std::mem::take(&mut self.found);
        for index in (0..self.shots.len()).rev() {
            let shot = self.shots.swap_remove(index);
            if let Some(shot) = self.fly(shot, dt, &mut found) {
                self.shots.push(shot);
            }
        }
        self.found = found;
    }

    fn fly(&mut self, mut shot: Shot, dt: f32, found: &mut Vec<usize>) -> Option<Shot> {
        let from = shot.pos;
        if shot.returning {
            let home = self.player - from;
            shot.velocity = home.normalize_or_zero() * shot.velocity.length();
            shot.range_left = home.length();
        }
        let direction = shot.velocity.normalize_or_zero();
        let mut travel = (shot.velocity.length() * dt).min(shot.range_left);
        shot.range_left -= travel;
        let wall = self.ground.map.shot_stop(from, from + direction * travel);
        if let Some(share) = wall {
            travel = (travel * share - WALL_GAP).max(0.0);
            shot.range_left = 0.0;
        }
        let to = from + direction * travel;
        shot.pos = to;
        let width = match shot.kind {
            ShotKind::Bolt | ShotKind::Hook => shot.area,
            ShotKind::Flare | ShotKind::Robot => 0.0,
        };
        self.crowd
            .near((from + to) * 0.5, travel * 0.5 + width, found);
        let along = |hit: usize| (self.crowd.enemies[hit].pos - from).dot(direction);
        found.retain(|&hit| {
            let enemy = &self.crowd.enemies[hit];
            segment_hits_circle(from, to, enemy.pos, width + enemy.kind.radius())
                && !shot.struck.contains(&enemy.id)
                && (wall.is_none() || self.sees(to, enemy.pos))
        });
        found.sort_by(|&a, &b| along(a).total_cmp(&along(b)));
        found.truncate(shot.pierce as usize);
        let landed = shot.range_left <= 0.0;
        match shot.kind {
            ShotKind::Flare | ShotKind::Robot => {
                if landed || !found.is_empty() {
                    self.burst(&shot, found);
                    return None;
                }
            }
            ShotKind::Bolt | ShotKind::Hook => {
                let before = shot.struck.len();
                for &hit in found.iter() {
                    shot.struck.push(self.crowd.enemies[hit].id);
                    self.strike(hit, shot.damage, direction, self.hero.knockback);
                }
                if before < BRAWLER_HITS {
                    self.reward_big_hit(shot.struck.len());
                }
                shot.pierce = shot.pierce.saturating_sub(found.len() as u32);
                if shot.pierce == 0 {
                    return None;
                }
            }
        }
        if !landed {
            return Some(shot);
        }
        if shot.kind == ShotKind::Hook && !shot.returning {
            shot.returning = true;
            shot.damage *= RETURN_DAMAGE;
            shot.struck.clear();
            return Some(shot);
        }
        None
    }

    fn burst(&mut self, shot: &Shot, found: &mut Vec<usize>) {
        self.crowd.near(shot.pos, shot.area, found);
        found.retain(|&index| self.sees(shot.pos, self.crowd.enemies[index].pos));
        let slow_seconds = self.hero.slow_seconds * self.build.duration();
        for &index in found.iter() {
            let enemy = &mut self.crowd.enemies[index];
            let share = if enemy.last_volley == shot.volley {
                REPEAT_BURST_SHARE
            } else {
                1.0
            };
            enemy.last_volley = shot.volley;
            if self.hero.slow > 0.0 {
                enemy.slow(self.hero.slow, slow_seconds);
            }
            let away = (enemy.pos - shot.pos).normalize_or_zero();
            self.strike(index, shot.damage * share, away, self.hero.knockback);
        }
        self.reward_big_hit(found.len());
        self.show(EffectKind::Burst, shot.pos, Vec2::X, shot.area);
    }

    fn set_off_blasts(&mut self) {
        for at in std::mem::take(&mut self.blasts) {
            self.blast(at, FIRESTORM_RADIUS, FIRESTORM_DAMAGE, 0.0);
            self.show(EffectKind::Burst, at, Vec2::X, FIRESTORM_RADIUS);
        }
    }

    fn take_slams(&mut self, dt: f32) {
        if self.stress.is_some() {
            return;
        }
        for at in self.crowd.start_slams(self.player) {
            self.slams.push(Slam {
                at,
                left: SLAM_WARNING,
            });
        }
        let mut landed = Vec::new();
        self.slams.retain_mut(|slam| {
            slam.left -= dt;
            if slam.left <= 0.0 {
                landed.push(slam.at);
            }
            slam.left > 0.0
        });
        for at in landed {
            self.show(EffectKind::Slam, at, Vec2::X, SLAM_RADIUS);
            let reached = at.distance(self.player) <= SLAM_RADIUS && self.sees(at, self.player);
            if reached && !self.dash.active() {
                self.hurt_player(SLAM_DAMAGE);
            }
        }
    }

    fn hurt_player(&mut self, damage: f32) {
        self.hp = (self.hp - mitigate(damage, self.build.armor(&self.hero))).max(0.0);
        self.hurt = HURT_SECONDS;
    }

    fn recover(&mut self, dt: f32) {
        if !self.is_over() {
            let regen = self.build.regen();
            if regen > 0.0 {
                self.restore(regen * dt);
            }
        }
    }

    fn take_bites(&mut self) {
        if self.dash.active() || self.stress.is_some() {
            return;
        }
        let (damage, biters) = self.crowd.bite(self.player, self.hero.hitbox);
        if damage > 0.0 {
            self.hurt_player(damage);
            let thorns = self.build.thorns();
            if thorns > 0.0 {
                for index in biters {
                    self.strike(index, thorns, Vec2::ZERO, 0.0);
                }
            }
        }
    }

    fn collect_dead(&mut self) {
        let explodes = self.build.has_set(ItemSet::Firestorm);
        for enemy in self.crowd.remove_dead() {
            let (kind, at) = (enemy.kind, enemy.pos);
            self.show(EffectKind::Death, at, Vec2::X, kind.radius() * 2.0);
            if self.stress.is_some() {
                continue;
            }
            self.kills += 1;
            self.gold += u64::from(kind.reward());
            self.drop_orb(at, kind.reward());
            if explodes && self.kills.is_multiple_of(FIRESTORM_KILLS) {
                self.blasts.push(at);
            }
            if kind == EnemyKind::Elite && !enemy.hunted {
                if self.access_cards.len() >= MAX_ACCESS_CARDS {
                    self.access_cards.remove(0);
                    self.access_waiting += 1;
                }
                self.access_cards.push(at);
            }
        }
    }

    fn pick_up_cards(&mut self) {
        let reach = self.build.pickup_radius(&self.hero).max(CARD_REACH);
        let before = self.access_cards.len();
        let player = self.player;
        self.access_cards.retain(|at| at.distance(player) > reach);
        self.access_waiting += (before - self.access_cards.len()) as u32;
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
        self.xp_part += gained as f32 * self.build.extra_xp();
        let extra = self.xp_part.floor();
        self.xp_part -= extra;
        self.xp = self.xp.saturating_add(gained).saturating_add(extra as u32);
        self.open_offer();
    }

    fn open_offer(&mut self) {
        if self.offer.is_some() || self.is_over() {
            return;
        }
        let needed = xp_to_next(self.level);
        if self.xp >= needed {
            self.xp -= needed;
            self.level += 1;
            self.heal(self.max_hp() * LEVEL_UP_HEAL);
            self.offer_source = OfferSource::Level;
            self.offer = Some(offer(&self.hero, &self.build, &mut self.rng));
        } else if self.access_waiting > 0 {
            self.access_waiting -= 1;
            self.offer_source = OfferSource::Access;
            self.offer = Some(access_offer(&self.hero, &self.build, &mut self.rng));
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
        self.open_offer();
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
        self.slams.clear();
        self.director.active = None;
        for at in self.crowd_places(count.unwrap_or(0)) {
            let kind = kind_for(self.seconds, self.rng.unit());
            self.crowd.enemies.push(Enemy::new(kind, at, 1.0));
        }
    }

    fn crowd_places(&self, count: usize) -> Vec<Vec2> {
        let places: Vec<Vec2> = (0..SPIRAL_POINTS * SPIRAL_TURNS)
            .map(|index| {
                let turn = (index / SPIRAL_POINTS) as f32;
                self.player + spawn_position(index % SPIRAL_POINTS).rotated(turn)
            })
            .filter(|&at| self.can_stand(at))
            .take(count)
            .collect();
        if places.is_empty() {
            return vec![self.ground.map.spawn; count];
        }
        places.iter().copied().cycle().take(count).collect()
    }

    pub fn start_stage(&mut self, count: usize, seed: u64) {
        *self = Self {
            aim_mode: self.aim_mode,
            ..Self::on_map(
                self.hero.clone(),
                self.limits,
                seed,
                self.ground.map.clone(),
            )
        };
        self.set_stress(Some(count));
    }

    pub fn counts_for_records(&self) -> bool {
        !self.was_stressed
    }
}
