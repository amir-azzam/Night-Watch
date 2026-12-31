use super::{EffectKind, Run, Shot, ShotKind};
use crate::{
    arsenal::{ArmLevel, FIRE_TICK, SharedWeapon},
    map::WALL_BODY,
    math::Vec2,
};
use std::f32::consts::TAU;

const BLADE_TICK: f32 = 0.3;
const BLADE_SPIN: f32 = 2.6;
const BLADE_REACH: f32 = 0.35;
const INNER_RING: f32 = 0.6;
const CHAIN_RANGE: f32 = 6.0;
const CHAIN_STUN: f32 = 0.5;
const FIRE_RANGE: f32 = 6.5;
const HOOK_RANGE: f32 = 6.5;
const HOOK_SPEED: f32 = 13.0;
const HOOK_FAN: f32 = 0.35;
const MINE_TRIGGER: f32 = 0.5;
const MINE_SPREAD: f32 = 0.9;
const MAX_MINES: usize = 32;
const MAX_FIRES: usize = 24;
const PUSH: f32 = 0.2;
const WALL_BLAST_RADIUS: f32 = 1.0;
const WALL_BLAST_DAMAGE: f32 = 60.0;

#[derive(Debug, Clone, Copy)]
pub struct Trap {
    pub at: Vec2,
    pub area: f32,
    left: f32,
    tick: f32,
    damage: f32,
}

#[derive(Default)]
pub(super) struct Arms {
    waits: [f32; SharedWeapon::ALL.len()],
    blades_left: f32,
    blade_tick: f32,
    pub mines: Vec<Trap>,
    pub fires: Vec<Trap>,
}

impl Run {
    pub fn mines(&self) -> &[Trap] {
        &self.arms.mines
    }

    pub fn fires(&self) -> &[Trap] {
        &self.arms.fires
    }

    pub fn aura(&self) -> Option<f32> {
        self.build.arm(SharedWeapon::DamageAura).map(|arm| arm.area)
    }

    pub fn blades(&self) -> impl Iterator<Item = Vec2> + use<> {
        let arm = self
            .build
            .arm(SharedWeapon::OrbitBlades)
            .filter(|_| self.arms.blades_left > 0.0);
        let (player, turn) = (self.player, self.seconds * BLADE_SPIN);
        let inner = if self.build.is_evolved(SharedWeapon::OrbitBlades) {
            INNER_RING
        } else {
            1.0
        };
        arm.into_iter().flat_map(move |arm| {
            (0..arm.count).map(move |index| {
                let angle = turn + index as f32 * TAU / arm.count as f32;
                let ring = if index % 2 == 0 { 1.0 } else { inner };
                player + Vec2::from_angle(angle) * (arm.area * ring)
            })
        })
    }

    pub(super) fn use_arms(&mut self, dt: f32) {
        for weapon in SharedWeapon::ALL {
            let Some(arm) = self.build.arm(weapon) else {
                continue;
            };
            let wait = &mut self.arms.waits[weapon as usize];
            *wait -= dt;
            if *wait <= 0.0 && self.fire_arm(weapon, arm) {
                let spins = weapon == SharedWeapon::OrbitBlades && !self.build.is_evolved(weapon);
                let active = if spins { arm.duration } else { 0.0 };
                self.arms.waits[weapon as usize] = active + arm.cooldown;
            }
        }
        self.spin_blades(dt);
        self.tend_mines(dt);
        self.tend_fires(dt);
    }

    fn fire_arm(&mut self, weapon: SharedWeapon, arm: ArmLevel) -> bool {
        match weapon {
            SharedWeapon::OrbitBlades => {
                self.arms.blades_left = arm.duration;
                true
            }
            SharedWeapon::ChainLightning => self.strike_chain(arm),
            SharedWeapon::FireArrows => self.light_fires(arm),
            SharedWeapon::HookBlade => self.throw_hooks(arm),
            SharedWeapon::DamageAura => {
                self.burn_around(arm);
                true
            }
            SharedWeapon::Mines => {
                for index in 0..arm.count {
                    if self.arms.mines.len() >= MAX_MINES {
                        self.arms.mines.remove(0);
                    }
                    let spread = if arm.count == 1 { 0.0 } else { MINE_SPREAD };
                    let angle = index as f32 * TAU / arm.count as f32;
                    let step = Vec2::from_angle(angle) * spread;
                    self.arms.mines.push(Trap {
                        at: self.ground.map.slide(self.player, step, WALL_BODY),
                        area: arm.area,
                        left: arm.duration,
                        tick: 0.0,
                        damage: arm.damage,
                    });
                }
                true
            }
        }
    }

    fn burn_around(&mut self, arm: ArmLevel) {
        let hit = self.blast(self.player, arm.area, arm.damage, 0.0);
        self.reward_big_hit(hit.len());
        if !self.build.is_evolved(SharedWeapon::DamageAura) {
            return;
        }
        let killed: Vec<Vec2> = hit
            .into_iter()
            .map(|index| &self.crowd.enemies[index])
            .filter(|enemy| !enemy.alive())
            .map(|enemy| enemy.pos)
            .collect();
        for at in killed {
            self.show(EffectKind::Burst, at, Vec2::X, WALL_BLAST_RADIUS);
            self.blast(at, WALL_BLAST_RADIUS, WALL_BLAST_DAMAGE, 0.0);
        }
    }

    fn seen_within(&self, from: Vec2, range: f32) -> Vec<usize> {
        let mut found = Vec::new();
        self.crowd.near(from, range, &mut found);
        found.retain(|&index| self.sees(from, self.crowd.enemies[index].pos));
        found
    }

    fn strike_chain(&mut self, arm: ArmLevel) -> bool {
        let toughest = self
            .seen_within(self.player, CHAIN_RANGE)
            .into_iter()
            .max_by(|&a, &b| {
                let hp = |index: usize| self.crowd.enemies[index].hp;
                hp(a).total_cmp(&hp(b))
            });
        let Some(mut target) = toughest else {
            return false;
        };
        let stuns = self.build.is_evolved(SharedWeapon::ChainLightning);
        let (mut from, mut struck) = (self.player, Vec::new());
        loop {
            let at = self.crowd.enemies[target].pos;
            self.show(EffectKind::Zap, from, at - from, from.distance(at));
            let damage = self.roll_damage(arm.damage);
            self.strike(target, damage, Vec2::ZERO, 0.0);
            if stuns {
                self.crowd.enemies[target].slow(1.0, CHAIN_STUN);
            }
            struck.push(target);
            if struck.len() >= arm.count as usize {
                break;
            }
            let next = self
                .seen_within(at, arm.area)
                .into_iter()
                .filter(|index| !struck.contains(index))
                .min_by(|&a, &b| {
                    let far = |index: usize| self.crowd.enemies[index].pos.distance(at);
                    far(a).total_cmp(&far(b))
                });
            let Some(next) = next else {
                break;
            };
            (from, target) = (at, next);
        }
        self.reward_big_hit(struck.len());
        true
    }

    fn light_fires(&mut self, arm: ArmLevel) -> bool {
        let mut seen = self.seen_within(self.player, FIRE_RANGE);
        let lit = seen.len().min(arm.count as usize);
        for _ in 0..lit {
            let index = seen.swap_remove(self.rng.below(seen.len()));
            if self.arms.fires.len() >= MAX_FIRES {
                self.arms.fires.remove(0);
            }
            self.arms.fires.push(Trap {
                at: self.crowd.enemies[index].pos,
                area: arm.area,
                left: arm.duration,
                tick: 0.0,
                damage: arm.damage,
            });
        }
        lit > 0
    }

    fn throw_hooks(&mut self, arm: ArmLevel) -> bool {
        let nearest = self
            .seen_within(self.player, HOOK_RANGE)
            .into_iter()
            .map(|index| self.crowd.enemies[index].pos - self.player)
            .min_by(|a, b| a.length_squared().total_cmp(&b.length_squared()));
        let Some(toward) = nearest else {
            return false;
        };
        let evolved = self.build.is_evolved(SharedWeapon::HookBlade);
        let step = if evolved {
            TAU / arm.count as f32
        } else {
            HOOK_FAN
        };
        let middle = (arm.count - 1) as f32 / 2.0;
        for index in 0..arm.count {
            let direction = toward
                .normalize_or_zero()
                .rotated((index as f32 - middle) * step);
            let damage = self.roll_damage(arm.damage);
            self.add_shot(Shot {
                kind: ShotKind::Hook,
                pos: self.player,
                velocity: direction * HOOK_SPEED,
                area: arm.area,
                range_left: HOOK_RANGE,
                damage,
                volley: 0,
                pierce: u32::MAX,
                struck: Vec::new(),
                returning: false,
            });
        }
        true
    }

    fn spin_blades(&mut self, dt: f32) {
        self.arms.blades_left -= dt;
        self.arms.blade_tick -= dt;
        if self.arms.blades_left <= 0.0 || self.arms.blade_tick > 0.0 {
            return;
        }
        self.arms.blade_tick = BLADE_TICK;
        let Some(arm) = self.build.arm(SharedWeapon::OrbitBlades) else {
            return;
        };
        for at in self.blades() {
            if !self.sees(self.player, at) {
                continue;
            }
            for index in self.seen_within(at, BLADE_REACH) {
                let damage = self.roll_damage(arm.damage);
                let away = (at - self.player).normalize_or_zero();
                self.strike(index, damage, away, PUSH);
            }
        }
    }

    fn tend_mines(&mut self, dt: f32) {
        let mut mines = std::mem::take(&mut self.arms.mines);
        let mut found = std::mem::take(&mut self.found);
        mines.retain_mut(|mine| {
            mine.left -= dt;
            self.crowd.near(mine.at, MINE_TRIGGER, &mut found);
            if !found.is_empty() {
                self.show(EffectKind::Burst, mine.at, Vec2::X, mine.area);
                let hit = self.blast(mine.at, mine.area, mine.damage, PUSH);
                self.reward_big_hit(hit.len());
                return false;
            }
            mine.left > 0.0
        });
        self.found = found;
        self.arms.mines = mines;
    }

    fn tend_fires(&mut self, dt: f32) {
        let mut fires = std::mem::take(&mut self.arms.fires);
        fires.retain_mut(|fire| {
            fire.left -= dt;
            fire.tick -= dt;
            if fire.tick <= 0.0 {
                fire.tick += FIRE_TICK;
                self.blast(fire.at, fire.area, fire.damage, 0.0);
            }
            fire.left > 0.0
        });
        self.arms.fires = fires;
    }
}
