use crate::{game::Session, view::flat_on_ground};
use bevy::{light::NotShadowCaster, prelude::*};
use night_watch_sim::{
    crowd::EnemyKind,
    events::EventKind,
    math::Vec2 as Flat,
    run::{Run, SLAM_RADIUS},
};

pub const ABOVE_BUILDINGS: f32 = 1.0e7;
const POINTER_METRES: f32 = 4.0;

#[derive(Clone, Copy, PartialEq)]
enum Look {
    ZoneRing,
    ZoneFill,
    Beam,
    Pointer,
    SlamRing,
    SlamFill,
    EliteRing,
    HuntRing,
    AccessCard,
    Blade,
    Mine,
    Fire,
    Aura,
}

const LOOKS: usize = Look::Aura as usize + 1;

#[derive(Resource)]
pub struct MarkerLooks([(Handle<Mesh>, Handle<StandardMaterial>); LOOKS]);

#[derive(Component)]
pub struct MarkerSlot(usize);

struct Marker {
    look: Look,
    place: Transform,
}

fn ring() -> Mesh {
    flat_on_ground(Annulus::new(0.92, 1.0).mesh())
}

fn disc() -> Mesh {
    flat_on_ground(Circle::new(1.0).mesh())
}

fn cuboid(size: [f32; 3]) -> Mesh {
    Mesh::from(Cuboid::from_size(size.into()))
}

pub fn setup(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let mut look = |mesh: Mesh, [r, g, b, a]: [f32; 4], on_top: bool| {
        let material = StandardMaterial {
            base_color: Color::srgba(r, g, b, a),
            unlit: true,
            alpha_mode: if a < 1.0 || on_top {
                AlphaMode::Blend
            } else {
                AlphaMode::Opaque
            },
            depth_bias: if on_top { ABOVE_BUILDINGS } else { 0.0 },
            ..default()
        };
        (meshes.add(mesh), materials.add(material))
    };
    let pointer = Triangle2d::new(
        Vec2::new(-0.4, 1.9),
        Vec2::new(0.4, 1.9),
        Vec2::new(0.0, 2.7),
    );
    commands.insert_resource(MarkerLooks([
        look(ring(), [1.0, 0.85, 0.25, 0.95], true),
        look(disc(), [1.0, 0.85, 0.25, 0.22], true),
        look(cuboid([0.16, 9.0, 0.16]), [1.0, 0.85, 0.25, 0.4], true),
        look(
            flat_on_ground(pointer.mesh()),
            [1.0, 0.85, 0.25, 0.95],
            true,
        ),
        look(ring(), [1.0, 0.12, 0.08, 1.0], true),
        look(disc(), [1.0, 0.12, 0.08, 0.35], true),
        look(ring(), [1.0, 0.45, 0.85, 0.9], true),
        look(ring(), [1.0, 0.85, 0.25, 1.0], true),
        look(cuboid([0.5, 0.7, 0.08]), [1.0, 0.45, 0.85, 1.0], false),
        look(cuboid([0.7, 0.08, 0.2]), [0.85, 0.92, 1.0, 1.0], false),
        look(cuboid([0.34, 0.16, 0.34]), [1.0, 0.65, 0.2, 1.0], false),
        look(disc(), [1.0, 0.5, 0.12, 0.4], false),
        look(ring(), [1.0, 0.94, 0.6, 0.35], false),
    ]));
}

fn on_ground(look: Look, at: Flat, height: f32, radius: f32) -> Marker {
    Marker {
        look,
        place: Transform::from_xyz(at.x, height, at.y).with_scale(Vec3::new(radius, 1.0, radius)),
    }
}

fn standing(look: Look, at: Flat, height: f32, turn: f32) -> Marker {
    Marker {
        look,
        place: Transform::from_xyz(at.x, height, at.y).with_rotation(Quat::from_rotation_y(turn)),
    }
}

fn pointer(player: Flat, target: Flat) -> Option<Marker> {
    let way = target - player;
    (way.length() > POINTER_METRES)
        .then(|| standing(Look::Pointer, player, 0.1, way.x.atan2(way.y)))
}

fn markers(run: &Run) -> Vec<Marker> {
    let mut shown = Vec::new();
    if let Some(event) = run.event() {
        if event.kind == EventKind::Hold {
            shown.push(on_ground(Look::ZoneRing, event.at, 0.12, event.radius));
            let filled = event.held / night_watch_sim::events::HOLD_SECONDS;
            shown.push(on_ground(
                Look::ZoneFill,
                event.at,
                0.11,
                event.radius * filled.clamp(0.05, 1.0),
            ));
        }
        shown.push(standing(Look::Beam, event.at, 4.5, 0.0));
        shown.extend(pointer(run.player, event.at));
    }
    for slam in &run.slams {
        shown.push(on_ground(Look::SlamRing, slam.at, 0.14, SLAM_RADIUS));
        let fill = SLAM_RADIUS * slam.progress().max(0.05);
        shown.push(on_ground(Look::SlamFill, slam.at, 0.13, fill));
    }
    let elites = run.crowd.enemies.iter();
    for elite in elites.filter(|enemy| enemy.kind == EnemyKind::Elite) {
        let look = if elite.hunted {
            Look::HuntRing
        } else {
            Look::EliteRing
        };
        shown.push(on_ground(look, elite.pos, 0.1, 1.15));
    }
    let spin = run.seconds * 2.0;
    for &at in &run.access_cards {
        shown.push(standing(Look::AccessCard, at, 0.9, spin));
        shown.extend(pointer(run.player, at));
    }
    for at in run.blades() {
        shown.push(standing(Look::Blade, at, 0.8, spin * 6.0));
    }
    for mine in run.mines() {
        shown.push(standing(Look::Mine, mine.at, 0.08, 0.0));
    }
    for fire in run.fires() {
        shown.push(on_ground(Look::Fire, fire.at, 0.09, fire.area));
    }
    if let Some(radius) = run.aura() {
        shown.push(on_ground(Look::Aura, run.player, 0.08, radius));
    }
    shown
}

type Slots<'w, 's> = Query<
    'w,
    's,
    (
        &'static MarkerSlot,
        &'static mut Transform,
        &'static mut Visibility,
        &'static mut Mesh3d,
        &'static mut MeshMaterial3d<StandardMaterial>,
    ),
>;

pub fn place(
    mut commands: Commands,
    session: Res<Session>,
    looks: Res<MarkerLooks>,
    mut pool: Local<usize>,
    mut slots: Slots,
) {
    let shown = markers(&session.run);
    for (slot, mut transform, mut visibility, mut mesh, mut material) in &mut slots {
        let marker = shown.get(slot.0);
        crate::view::show(&mut visibility, marker.is_some());
        let Some(marker) = marker else {
            continue;
        };
        *transform = marker.place;
        let (shape, paint) = &looks.0[marker.look as usize];
        if mesh.0 != *shape {
            mesh.0 = shape.clone();
        }
        if material.0 != *paint {
            material.0 = paint.clone();
        }
    }
    for (index, marker) in shown.iter().enumerate().skip(*pool) {
        let (shape, paint) = looks.0[marker.look as usize].clone();
        commands.spawn((
            MarkerSlot(index),
            Mesh3d(shape),
            MeshMaterial3d(paint),
            marker.place,
            NotShadowCaster,
        ));
    }
    *pool = shown.len().max(*pool);
}
