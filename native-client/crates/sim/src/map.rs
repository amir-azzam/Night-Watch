use crate::math::Vec2;
use serde::Deserialize;
use std::{collections::HashMap, ops::RangeInclusive, path::PathBuf};

pub const MAP_IDS: [&str; 3] = ["city", "camp", "farm"];
pub const EMBEDDED_MAPS: &str = include_str!("maps_fallback.json");
pub const WALL_BODY: f32 = 0.3;

const UNITS_PER_METRE: f32 = 100.0;
const SIZE_UNITS: f32 = 4800.0;
const EDGE_SLACK_UNITS: f32 = 200.0;
const SCALES: RangeInclusive<f32> = 0.05..=10.0;
const ZONE_UNITS: RangeInclusive<f32> = 20.0..=1000.0;
const MAX_TURN: f32 = 100.0;
const BUCKET: f32 = 1.6;
const BUCKET_MARGIN: f32 = 1.0;
const SETTLE_PASSES: usize = 4;
const COVER_HEIGHT: f32 = 1.1;
const COVER_WIDTH: f32 = 0.5;
const HERO_CHEST: f32 = 0.8;
const HERO_HALF_WIDTH: f32 = 0.25;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rect {
    pub min: Vec2,
    pub max: Vec2,
}

impl Rect {
    pub fn centre(&self) -> Vec2 {
        (self.min + self.max) * 0.5
    }

    pub fn size(&self) -> Vec2 {
        self.max - self.min
    }

    fn nearest(&self, at: Vec2) -> Vec2 {
        Vec2::new(
            at.x.clamp(self.min.x, self.max.x),
            at.y.clamp(self.min.y, self.max.y),
        )
    }

    fn push_out(&self, at: Vec2, radius: f32) -> Option<Vec2> {
        let nearest = self.nearest(at);
        let offset = at - nearest;
        let gap = offset.length();
        if gap >= radius {
            return None;
        }
        if gap > 1e-5 {
            return Some(nearest + offset * (radius / gap));
        }
        let (low, high) = (at - self.min, self.max - at);
        let shallowest = low.x.min(high.x).min(low.y).min(high.y);
        Some(if shallowest == low.x {
            Vec2::new(self.min.x - radius, at.y)
        } else if shallowest == high.x {
            Vec2::new(self.max.x + radius, at.y)
        } else if shallowest == low.y {
            Vec2::new(at.x, self.min.y - radius)
        } else {
            Vec2::new(at.x, self.max.y + radius)
        })
    }

    fn entry(&self, from: Vec2, to: Vec2) -> Option<f32> {
        let path = to - from;
        let (mut enter, mut leave) = (0.0_f32, 1.0_f32);
        for (start, step, low, high) in [
            (from.x, path.x, self.min.x, self.max.x),
            (from.y, path.y, self.min.y, self.max.y),
        ] {
            if step.abs() < 1e-9 {
                if start < low || start > high {
                    return None;
                }
                continue;
            }
            let (a, b) = ((low - start) / step, (high - start) / step);
            enter = enter.max(a.min(b));
            leave = leave.min(a.max(b));
        }
        (enter <= leave).then_some(enter)
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Prop {
    pub kind: String,
    pub at: Vec2,
    pub scale: f32,
    pub solid: Option<Rect>,
    pub height: f32,
}

impl Prop {
    pub fn blocks_shots(&self) -> bool {
        self.solid.is_some_and(|solid| {
            let size = solid.size();
            self.height >= COVER_HEIGHT && size.x.min(size.y) >= COVER_WIDTH
        })
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Patch {
    pub kind: String,
    pub rect: Rect,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Decal {
    pub kind: String,
    pub at: Vec2,
    pub turn: f32,
    pub scale: f32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Zone {
    pub at: Vec2,
    pub radius: f32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct GameMap {
    pub id: String,
    pub name: String,
    pub half: f32,
    pub spawn: Vec2,
    pub ground: Vec<Patch>,
    pub decals: Vec<Decal>,
    pub props: Vec<Prop>,
    pub zones: Vec<Zone>,
    cover: Vec<(Rect, f32)>,
    columns: usize,
    buckets: Vec<Vec<Rect>>,
}

#[derive(Debug, PartialEq)]
pub enum MapSource {
    File(PathBuf),
    Embedded,
}

#[derive(Deserialize)]
struct RawMap {
    name: String,
    ground: Vec<RawPatch>,
    decals: Vec<RawDecal>,
    props: Vec<RawProp>,
    spawn: RawPoint,
    zones: Vec<RawZone>,
}

#[derive(Deserialize)]
struct RawPatch {
    texture: String,
    rect: [f32; 4],
}

#[derive(Deserialize)]
struct RawDecal {
    image: String,
    x: f32,
    y: f32,
    rot: f32,
    scale: f32,
}

#[derive(Deserialize)]
struct RawProp {
    image: String,
    x: f32,
    y: f32,
    scale: f32,
    collide: Option<[f32; 4]>,
}

#[derive(Deserialize)]
struct RawPoint {
    x: f32,
    y: f32,
}

#[derive(Deserialize)]
struct RawZone {
    x: f32,
    y: f32,
    r: f32,
}

fn height_of(kind: &str) -> f32 {
    match kind {
        "rooftop_apt" | "barn" | "radio" => 2.6,
        "rooftop_shop_a" | "rooftop_shop_b" | "house" | "container" => 2.3,
        "shipping_container" | "shipping_container_angled" | "command" => 2.3,
        "lamp_post" | "tower" | "floodlight" | "mill" | "silo" => 2.8,
        "barracks" | "infirmary" => 2.1,
        "kiosk_booth" | "kiosk_booth_angled" => 1.9,
        "bus_wreck_h" | "bus_wreck_angled" | "truck" | "van_wreck_h" => 1.7,
        "tractor" | "jeep" => 1.4,
        "fence" | "gate" | "fuel" | "hay" | "well" | "cart" | "scarecrow" => 1.0,
        "sandbag_wall" | "sandbags" | "road_barricade" | "ammo" | "wire" => 0.7,
        "jersey_barrier_h" | "jersey_barrier_v" => 0.7,
        "street_tree" | "street_tree_angled" | "oak" | "snag" | "pine" => 0.5,
        "rocks" => 0.3,
        _ => 1.2,
    }
}

fn file_stem(image: &str) -> String {
    let name = image.rsplit('/').next().unwrap_or(image);
    name.trim_end_matches(".png").to_string()
}

fn metres(x: f32, y: f32) -> Vec2 {
    (Vec2::new(x, y) - Vec2::new(SIZE_UNITS, SIZE_UNITS) * 0.5) * (1.0 / UNITS_PER_METRE)
}

fn point_metres(x: f32, y: f32) -> Result<Vec2, String> {
    let allowed = -EDGE_SLACK_UNITS..=SIZE_UNITS + EDGE_SLACK_UNITS;
    if allowed.contains(&x) && allowed.contains(&y) {
        Ok(metres(x, y))
    } else {
        Err(format!("the point [{x}, {y}] is not on the map"))
    }
}

fn within(name: &str, value: f32, safe: RangeInclusive<f32>) -> Result<f32, String> {
    if safe.contains(&value) {
        Ok(value)
    } else {
        Err(format!("the {name} {value} is not safe"))
    }
}

fn rect_metres([x, y, w, h]: [f32; 4]) -> Result<Rect, String> {
    let allowed = -EDGE_SLACK_UNITS..=SIZE_UNITS + EDGE_SLACK_UNITS;
    if !(w > 0.0 && h > 0.0 && [x, y, x + w, y + h].iter().all(|v| allowed.contains(v))) {
        return Err(format!("the rectangle [{x}, {y}, {w}, {h}] is not safe"));
    }
    Ok(Rect {
        min: metres(x, y),
        max: metres(x + w, y + h),
    })
}

fn build(id: &str, raw: RawMap) -> Result<GameMap, String> {
    let mut map = GameMap::open(SIZE_UNITS / UNITS_PER_METRE / 2.0);
    map.id = id.to_string();
    map.name = raw.name;
    map.spawn = point_metres(raw.spawn.x, raw.spawn.y)?;
    for patch in raw.ground {
        map.ground.push(Patch {
            kind: file_stem(&patch.texture),
            rect: rect_metres(patch.rect)?,
        });
    }
    for decal in raw.decals {
        map.decals.push(Decal {
            kind: file_stem(&decal.image),
            at: point_metres(decal.x, decal.y)?,
            turn: within("turn", decal.rot, -MAX_TURN..=MAX_TURN)?,
            scale: within("scale", decal.scale, SCALES)?,
        });
    }
    for prop in raw.props {
        let kind = file_stem(&prop.image);
        map.props.push(Prop {
            height: height_of(&kind),
            kind,
            at: point_metres(prop.x, prop.y)?,
            scale: within("scale", prop.scale, SCALES)?,
            solid: prop.collide.map(rect_metres).transpose()?,
        });
    }
    for zone in raw.zones {
        map.zones.push(Zone {
            at: point_metres(zone.x, zone.y)?,
            radius: within("zone radius", zone.r, ZONE_UNITS)? / UNITS_PER_METRE,
        });
    }
    map.index_solids();
    if !map.spawn.within(map.half) || map.blocked(map.spawn, WALL_BODY) {
        return Err("the hero would start inside a building".into());
    }
    Ok(map)
}

pub fn parse_maps(json: &str) -> Result<Vec<GameMap>, String> {
    let mut maps: HashMap<String, serde_json::Value> =
        serde_json::from_str(json).map_err(|error| error.to_string())?;
    MAP_IDS
        .iter()
        .map(|id| {
            let value = maps.remove(*id).ok_or_else(|| format!("{id} is missing"))?;
            serde_json::from_value(value)
                .map_err(|error| error.to_string())
                .and_then(|raw| build(id, raw))
                .map_err(|error| format!("{id}: {error}"))
        })
        .collect()
}

pub fn load_maps(paths: &[PathBuf]) -> (Vec<GameMap>, MapSource) {
    for path in paths {
        let Ok(text) = std::fs::read_to_string(path) else {
            continue;
        };
        match parse_maps(&text) {
            Ok(maps) => return (maps, MapSource::File(path.clone())),
            Err(error) => eprintln!("{} was not used: {error}", path.display()),
        }
    }
    let maps = parse_maps(EMBEDDED_MAPS).expect("the embedded maps are covered by tests");
    (maps, MapSource::Embedded)
}

impl GameMap {
    pub fn open(half: f32) -> Self {
        let columns = (half * 2.0 / BUCKET).ceil().max(1.0) as usize;
        Self {
            id: "open".into(),
            name: "Open ground".into(),
            half,
            spawn: Vec2::ZERO,
            ground: Vec::new(),
            decals: Vec::new(),
            props: Vec::new(),
            zones: Vec::new(),
            cover: Vec::new(),
            columns,
            buckets: vec![Vec::new(); columns * columns],
        }
    }

    pub fn with_solids(half: f32, solids: &[(Rect, f32)]) -> Self {
        let mut map = Self::open(half);
        map.props = solids
            .iter()
            .map(|&(solid, height)| Prop {
                kind: "block".into(),
                at: solid.centre(),
                scale: 1.0,
                solid: Some(solid),
                height,
            })
            .collect();
        map.index_solids();
        map
    }

    pub fn solids(&self) -> impl Iterator<Item = Rect> {
        self.props.iter().filter_map(|prop| prop.solid)
    }

    fn index_solids(&mut self) {
        self.cover = self
            .props
            .iter()
            .filter(|prop| prop.blocks_shots())
            .filter_map(|prop| Some((prop.solid?, prop.height)))
            .collect();
        let margin = Vec2::new(BUCKET_MARGIN, BUCKET_MARGIN);
        let solids: Vec<Rect> = self.solids().collect();
        for solid in solids {
            let (left, top) = self.bucket_cell(solid.min - margin);
            let (right, bottom) = self.bucket_cell(solid.max + margin);
            for row in top..=bottom {
                for column in left..=right {
                    self.buckets[row * self.columns + column].push(solid);
                }
            }
        }
    }

    fn bucket_cell(&self, at: Vec2) -> (usize, usize) {
        let cell = |v: f32| (((v + self.half) / BUCKET) as usize).min(self.columns - 1);
        (cell(at.x), cell(at.y))
    }

    fn near(&self, at: Vec2) -> &[Rect] {
        let (column, row) = self.bucket_cell(at);
        &self.buckets[row * self.columns + column]
    }

    pub fn blocked(&self, at: Vec2, radius: f32) -> bool {
        !at.within(self.half)
            || self
                .near(at)
                .iter()
                .any(|solid| solid.nearest(at).distance(at) < radius)
    }

    fn settle(&self, at: Vec2, radius: f32) -> Vec2 {
        let mut at = at.clamped(self.half - radius);
        for _ in 0..SETTLE_PASSES {
            let mut moved = false;
            for solid in self.near(at) {
                if let Some(out) = solid.push_out(at, radius) {
                    at = out;
                    moved = true;
                }
            }
            if !moved {
                break;
            }
            at = at.clamped(self.half - radius);
        }
        at
    }

    pub fn slide(&self, from: Vec2, delta: Vec2, radius: f32) -> Vec2 {
        let steps = (delta.length() / radius).ceil().max(1.0);
        let step = delta * (1.0 / steps);
        let mut at = from;
        for _ in 0..steps as usize {
            let next = self.settle(at + step, radius);
            if self.blocked(next, radius * 0.98) && !self.blocked(at, radius * 0.98) {
                break;
            }
            at = next;
        }
        at
    }

    pub fn shot_stop(&self, from: Vec2, to: Vec2) -> Option<f32> {
        self.cover
            .iter()
            .filter_map(|(solid, _)| solid.entry(from, to))
            .min_by(f32::total_cmp)
    }

    pub fn sees(&self, from: Vec2, to: Vec2) -> bool {
        self.shot_stop(from, to).is_none()
    }

    pub fn hides(&self, at: Vec2, camera_pitch_degrees: f32) -> bool {
        let climb = camera_pitch_degrees.to_radians().tan();
        self.cover.iter().any(|(solid, height)| {
            at.x > solid.min.x - HERO_HALF_WIDTH
                && at.x < solid.max.x + HERO_HALF_WIDTH
                && at.y <= solid.min.y
                && HERO_CHEST + (solid.min.y - at.y) * climb < *height
        })
    }
}
