use bevy::{light::NotShadowCaster, prelude::*};
use night_watch_sim::map::{Decal, GameMap, Prop};
use std::f32::consts::PI;

const WALL: [f32; 3] = [0.34, 0.39, 0.48];
const ROOF: [f32; 3] = [0.25, 0.29, 0.37];
const TRIM: [f32; 3] = [0.62, 0.72, 0.86];
const DARK: [f32; 3] = [0.10, 0.12, 0.16];
const WINDOW: [f32; 3] = [0.95, 0.80, 0.42];
const WOOD: [f32; 3] = [0.40, 0.31, 0.22];
const CANVAS: [f32; 3] = [0.46, 0.47, 0.34];
const SAND: [f32; 3] = [0.58, 0.52, 0.38];
const LEAF: [f32; 3] = [0.17, 0.36, 0.27];
const STEEL: [f32; 3] = [0.45, 0.50, 0.58];
const HAZARD: [f32; 3] = [0.90, 0.74, 0.22];
const WATER: [f32; 3] = [0.08, 0.17, 0.28];
const PAINT: [f32; 3] = [0.46, 0.50, 0.56];
const CARS: [[f32; 3]; 4] = [
    [0.22, 0.42, 0.52],
    [0.45, 0.47, 0.50],
    [0.30, 0.38, 0.30],
    [0.50, 0.42, 0.26],
];
const PATCH_STEP: f32 = 0.002;
const DECAL_LIFT: f32 = 0.05;
const TRIM_WIDTH: f32 = 0.12;

#[derive(Component)]
pub struct Scenery;

struct Parts(Vec<Mesh>);

impl Parts {
    fn add(&mut self, mesh: Mesh, [r, g, b]: [f32; 3]) {
        let color = Color::srgb(r, g, b).to_linear().to_f32_array();
        let colors = vec![color; mesh.count_vertices()];
        self.0
            .push(mesh.with_inserted_attribute(Mesh::ATTRIBUTE_COLOR, colors));
    }

    fn block(&mut self, size: [f32; 3], at: Vec3, color: [f32; 3]) {
        self.add(
            Mesh::from(Cuboid::from_size(size.into())).translated_by(at),
            color,
        );
    }

    fn drum(&mut self, radius: f32, height: f32, at: Vec3, color: [f32; 3]) {
        let mesh = Cylinder::new(radius, height).mesh().resolution(12).build();
        self.add(mesh.translated_by(at), color);
    }

    fn ball(&mut self, radius: f32, at: Vec3, color: [f32; 3]) {
        let mesh = Sphere::new(radius).mesh().uv(9, 6);
        self.add(mesh.translated_by(at), color);
    }

    fn flat(&mut self, size: [f32; 2], at: Vec3, turn: f32, color: [f32; 3]) {
        let mesh = Plane3d::default().mesh().size(size[0], size[1]).build();
        self.add(
            mesh.rotated_by(Quat::from_rotation_y(-turn))
                .translated_by(at),
            color,
        );
    }

    fn merged(self) -> Option<Mesh> {
        self.0.into_iter().reduce(|mut whole, part| {
            if let Err(error) = whole.merge(&part) {
                warn!("a building part was left out: {error}");
            }
            whole
        })
    }
}

struct Lot {
    at: Vec3,
    w: f32,
    d: f32,
    h: f32,
    seed: usize,
}

impl Lot {
    fn point(&self, x: f32, y: f32, z: f32) -> Vec3 {
        self.at + Vec3::new(x, y, z)
    }

    fn long(&self, along: f32, across: f32) -> [f32; 2] {
        if self.w >= self.d {
            [self.w * along, self.d * across]
        } else {
            [self.w * across, self.d * along]
        }
    }
}

fn outline(parts: &mut Parts, lot: &Lot, height: f32) {
    let y = height + 0.06;
    let (x, z) = ((lot.w - TRIM_WIDTH) / 2.0, (lot.d - TRIM_WIDTH) / 2.0);
    for side in [-1.0, 1.0] {
        parts.block([lot.w, 0.18, TRIM_WIDTH], lot.point(0.0, y, z * side), TRIM);
        parts.block([TRIM_WIDTH, 0.18, lot.d], lot.point(x * side, y, 0.0), TRIM);
    }
}

fn building(parts: &mut Parts, lot: &Lot, wall: [f32; 3], roof: [f32; 3]) {
    let Lot { w, d, h, seed, .. } = *lot;
    parts.block([w, h, d], lot.point(0.0, h / 2.0, 0.0), wall);
    parts.block(
        [w - 0.1, 0.04, d - 0.1],
        lot.point(0.0, h + 0.02, 0.0),
        roof,
    );
    parts.block([w + 0.14, 0.12, d + 0.14], lot.point(0.0, 0.06, 0.0), DARK);
    outline(parts, lot, h);
    parts.block(
        [0.8, 0.35, 0.6],
        lot.point(w * 0.22, h + 0.2, -d * 0.2),
        STEEL,
    );
    parts.block(
        [0.45, 0.25, 0.45],
        lot.point(-w * 0.25, h + 0.15, d * 0.15),
        STEEL,
    );
    let columns = (w / 0.8) as usize;
    let floors = ((h - 0.4) / 0.95) as usize;
    for floor in 0..floors {
        for column in 0..columns {
            let lit = (column * 7 + floor * 5 + seed * 3) % 5 < 2;
            let x = (column as f32 + 0.5) / columns as f32 * w - w / 2.0;
            parts.block(
                [0.38, 0.42, 0.04],
                lot.point(x, 0.85 + floor as f32 * 0.95, d / 2.0 + 0.01),
                if lit { WINDOW } else { DARK },
            );
        }
    }
}

fn vehicle(parts: &mut Parts, lot: &Lot, long_cabin: bool) {
    let color = CARS[lot.seed % CARS.len()];
    let body = lot.long(0.98, 0.92);
    let low = lot.h * 0.5;
    parts.block(
        [body[0], low, body[1]],
        lot.point(0.0, 0.18 + low / 2.0, 0.0),
        color,
    );
    let cabin = lot.long(if long_cabin { 0.94 } else { 0.5 }, 0.8);
    let top = lot.h - low - 0.18;
    parts.block(
        [cabin[0], top, cabin[1]],
        lot.point(0.0, 0.18 + low + top / 2.0, 0.0),
        DARK,
    );
    parts.block(
        [cabin[0] * 0.96, 0.05, cabin[1] * 0.96],
        lot.point(0.0, lot.h, 0.0),
        color,
    );
    let wheel = lot.long(0.64, 0.86);
    for (x, z) in [(-1.0, -1.0), (-1.0, 1.0), (1.0, -1.0), (1.0, 1.0)] {
        parts.block(
            [0.36, 0.36, 0.36],
            lot.point(x * wheel[0] / 2.0, 0.18, z * wheel[1] / 2.0),
            DARK,
        );
    }
}

fn tree(parts: &mut Parts, lot: &Lot, bare: bool) {
    parts.block(
        [lot.w, lot.h, lot.d],
        lot.point(0.0, lot.h / 2.0, 0.0),
        WOOD,
    );
    parts.drum(0.1, 1.7, lot.point(0.0, 0.85, 0.0), WOOD);
    if !bare {
        parts.ball(0.5, lot.point(0.0, 1.75, 0.0), LEAF);
        parts.ball(0.32, lot.point(0.2, 2.1, 0.1), LEAF);
    }
}

fn mast(parts: &mut Parts, lot: &Lot) {
    parts.block([lot.w, 0.25, lot.d], lot.point(0.0, 0.12, 0.0), DARK);
    parts.drum(0.06, lot.h, lot.point(0.0, lot.h / 2.0, 0.0), STEEL);
    parts.block([0.6, 0.08, 0.16], lot.point(0.24, lot.h, 0.0), TRIM);
    parts.block(
        [0.24, 0.05, 0.18],
        lot.point(0.42, lot.h - 0.06, 0.0),
        WINDOW,
    );
}

fn rails(parts: &mut Parts, lot: &Lot, color: [f32; 3]) {
    for height in [0.35, 0.75] {
        let rail = lot.long(1.0, 0.18);
        parts.block(
            [rail[0], 0.1, rail[1]],
            lot.point(0.0, lot.h * height + 0.1, 0.0),
            color,
        );
    }
    let ends = lot.long(0.9, 0.0);
    for side in [-0.5, 0.0, 0.5] {
        parts.block(
            [0.14, lot.h, 0.14],
            lot.point(ends[0] * side, lot.h / 2.0, ends[1] * side),
            WOOD,
        );
    }
    parts.block([lot.w, 0.05, lot.d], lot.point(0.0, 0.025, 0.0), DARK);
}

fn slab(parts: &mut Parts, lot: &Lot, color: [f32; 3]) {
    parts.block(
        [lot.w, lot.h, lot.d],
        lot.point(0.0, lot.h / 2.0, 0.0),
        color,
    );
}

fn river(parts: &mut Parts, lot: &Lot) {
    parts.block([lot.w, 0.08, lot.d], lot.point(0.0, 0.04, 0.0), WATER);
    let stones = (lot.d / 0.8).ceil() as usize;
    for index in 0..stones {
        let z = (index as f32 + 0.5) / stones as f32 * lot.d - lot.d / 2.0;
        let size = 0.2 + (index * 7 % 4) as f32 * 0.05;
        for side in [-0.5, 0.5] {
            parts.ball(size, lot.point(lot.w * side, 0.05, z), STEEL);
        }
    }
}

fn drum_house(parts: &mut Parts, lot: &Lot, color: [f32; 3]) {
    slab(parts, &Lot { h: 0.5, ..*lot }, DARK);
    let radius = lot.w.min(lot.d) / 2.0;
    parts.drum(radius, lot.h, lot.point(0.0, lot.h / 2.0, 0.0), color);
    parts.drum(radius * 0.8, 0.12, lot.point(0.0, lot.h + 0.05, 0.0), TRIM);
}

fn solid_prop(parts: &mut Parts, kind: &str, lot: &Lot) {
    match kind {
        "rooftop_apt" | "rooftop_shop_a" | "rooftop_shop_b" | "kiosk_booth"
        | "kiosk_booth_angled" => building(parts, lot, WALL, ROOF),
        "command" | "barracks" | "infirmary" => building(parts, lot, CANVAS, [0.36, 0.38, 0.27]),
        "barn" | "house" => building(parts, lot, WOOD, [0.30, 0.24, 0.20]),
        "mill" | "silo" => drum_house(parts, lot, STEEL),
        "fuel" | "well" | "generator" => drum_house(parts, lot, CARS[0]),
        "shipping_container" | "shipping_container_angled" | "container" => {
            slab(parts, lot, CARS[(lot.seed * 3) % CARS.len()]);
            outline(parts, lot, lot.h - 0.1);
        }
        "car_wreck_h" | "car_wreck_v" | "car_rusted_h" | "jeep" | "tractor" | "cart" => {
            vehicle(parts, lot, false);
        }
        "bus_wreck_h" | "bus_wreck_angled" | "van_wreck_h" | "truck" => vehicle(parts, lot, true),
        "street_tree" | "street_tree_angled" | "oak" | "pine" => tree(parts, lot, false),
        "snag" => tree(parts, lot, true),
        "lamp_post" => mast(parts, lot),
        "tower" | "floodlight" | "radio" => {
            slab(parts, &Lot { h: 1.2, ..*lot }, CANVAS);
            mast(parts, lot);
            parts.block(
                [lot.w * 0.8, 0.5, lot.d * 0.5],
                lot.point(0.0, lot.h - 0.3, 0.0),
                STEEL,
            );
        }
        "fence" | "wire" | "gate" => rails(parts, lot, STEEL),
        "road_barricade" => rails(parts, lot, HAZARD),
        "rocks" => river(parts, lot),
        "sandbag_wall" | "sandbags" | "hay" => {
            slab(parts, lot, SAND);
            let top = lot.long(0.8, 0.6);
            parts.block(
                [top[0], 0.14, top[1]],
                lot.point(0.0, lot.h + 0.05, 0.0),
                SAND,
            );
        }
        _ => {
            slab(parts, lot, STEEL);
            let stripe = lot.long(0.96, 0.4);
            parts.block(
                [stripe[0], 0.05, stripe[1]],
                lot.point(0.0, lot.h + 0.02, 0.0),
                HAZARD,
            );
        }
    }
}

fn walk_over_prop(parts: &mut Parts, prop: &Prop) {
    let at = Vec3::new(prop.at.x, 0.0, prop.at.y);
    match prop.kind.as_str() {
        "bridge" => parts.block([4.6, 0.1, 1.5], at + Vec3::Y * 0.1, WOOD),
        "log" => parts.block([0.9, 0.12, 0.24], at + Vec3::Y * 0.06, WOOD),
        _ => parts.ball(0.16, at, STEEL),
    }
}

fn patch_color(kind: &str) -> [f32; 3] {
    match kind {
        "asphalt" => [0.105, 0.12, 0.155],
        "sidewalk" => [0.185, 0.205, 0.25],
        "plaza_tile" => [0.215, 0.215, 0.26],
        "grass" => [0.10, 0.15, 0.13],
        "mud" | "field" => [0.16, 0.15, 0.13],
        "gravel" | "dirt" => [0.20, 0.19, 0.18],
        "river" => WATER,
        _ => [0.13, 0.15, 0.18],
    }
}

fn paint(parts: &mut Parts, decal: &Decal, lift: f32) {
    let at = Vec3::new(decal.at.x, lift, decal.at.y);
    let size = decal.scale;
    match decal.kind.as_str() {
        "road_line" => parts.flat([2.4 * size, 0.16 * size], at, decal.turn, PAINT),
        "crosswalk" => {
            let along = Quat::from_rotation_y(-decal.turn) * Vec3::X;
            for stripe in 0..6 {
                let step = (stripe as f32 - 2.5) * 0.56 * size;
                parts.flat(
                    [0.3 * size, 1.7 * size],
                    at + along * step,
                    decal.turn,
                    PAINT,
                );
            }
        }
        "turn_arrow" => parts.flat([0.24 * size, 1.4 * size], at, decal.turn, PAINT),
        "landing_pad" => {
            parts.flat([4.4, 4.4], at, PI / 4.0, [0.24, 0.26, 0.30]);
            parts.flat([0.3, 2.0], at + Vec3::new(-0.6, 0.01, 0.0), 0.0, PAINT);
            parts.flat([0.3, 2.0], at + Vec3::new(0.6, 0.01, 0.0), 0.0, PAINT);
            parts.flat([1.2, 0.3], at + Vec3::Y * 0.01, 0.0, PAINT);
        }
        "puddle" => parts.flat([1.3 * size, 0.8 * size], at, decal.turn, [0.13, 0.19, 0.28]),
        "tracks" => parts.flat(
            [1.2 * size, 0.14 * size],
            at,
            decal.turn,
            [0.13, 0.13, 0.12],
        ),
        _ => parts.flat(
            [0.5 * size, 0.4 * size],
            at,
            decal.turn,
            [0.075, 0.085, 0.11],
        ),
    }
}

fn streets(map: &GameMap) -> Option<Mesh> {
    let mut parts = Parts(Vec::new());
    for (layer, patch) in map.ground.iter().enumerate() {
        let (centre, size) = (patch.rect.centre(), patch.rect.size());
        let at = Vec3::new(centre.x, PATCH_STEP * (layer + 1) as f32, centre.y);
        parts.flat([size.x, size.y], at, 0.0, patch_color(&patch.kind));
    }
    for (index, decal) in map.decals.iter().enumerate() {
        paint(&mut parts, decal, DECAL_LIFT + index as f32 * 0.0001);
    }
    parts.merged()
}

fn structures(map: &GameMap) -> Option<Mesh> {
    let mut parts = Parts(Vec::new());
    for (seed, prop) in map.props.iter().enumerate() {
        let Some(solid) = prop.solid else {
            walk_over_prop(&mut parts, prop);
            continue;
        };
        let (centre, size) = (solid.centre(), solid.size());
        let lot = Lot {
            at: Vec3::new(centre.x, 0.0, centre.y),
            w: size.x,
            d: size.y,
            h: prop.height,
            seed,
        };
        solid_prop(&mut parts, &prop.kind, &lot);
    }
    parts.merged()
}

fn border(half: f32) -> Option<Mesh> {
    let mut parts = Parts(Vec::new());
    let edge = half + 0.2;
    let long = edge * 2.0 + 0.4;
    let color = [0.35, 0.65, 0.95];
    for side in [-edge, edge] {
        parts.block([long, 0.6, 0.3], Vec3::new(0.0, 0.3, side), color);
        parts.block([0.3, 0.6, long], Vec3::new(side, 0.3, 0.0), color);
    }
    parts.merged()
}

pub fn build(
    commands: &mut Commands,
    map: &GameMap,
    meshes: &mut Assets<Mesh>,
    materials: &mut Assets<StandardMaterial>,
) {
    let painted = materials.add(StandardMaterial {
        perceptual_roughness: 1.0,
        reflectance: 0.0,
        ..default()
    });
    if let Some(mesh) = streets(map) {
        commands.spawn((
            Scenery,
            Mesh3d(meshes.add(mesh)),
            MeshMaterial3d(painted.clone()),
            NotShadowCaster,
        ));
    }
    for mesh in [structures(map), border(map.half)].into_iter().flatten() {
        commands.spawn((
            Scenery,
            Mesh3d(meshes.add(mesh)),
            MeshMaterial3d(painted.clone()),
        ));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use night_watch_sim::map::{EMBEDDED_MAPS, parse_maps};

    #[test]
    fn every_building_of_every_map_is_in_one_mesh_and_fills_its_footprint() {
        for map in parse_maps(EMBEDDED_MAPS).unwrap() {
            let mesh = structures(&map).unwrap();
            assert!(mesh.attribute(Mesh::ATTRIBUTE_COLOR).is_some());
            let points = mesh
                .attribute(Mesh::ATTRIBUTE_POSITION)
                .and_then(|values| values.as_float3())
                .unwrap();
            for solid in map.solids() {
                let touches = |x: f32, z: f32| {
                    points
                        .iter()
                        .any(|p| (p[0] - x).abs() < 0.3 && (p[2] - z).abs() < 0.3)
                };
                assert!(
                    touches(solid.min.x, solid.min.y) && touches(solid.max.x, solid.max.y),
                    "{}: {solid:?} has no walls on screen",
                    map.id
                );
            }
        }
    }
}
