use crate::{
    city::{self, Scenery},
    game::{Phase, Session},
    gpu::Gpu,
    markers::{self, ABOVE_BUILDINGS},
};
use bevy::{
    light::{CascadeShadowConfigBuilder, NotShadowCaster},
    prelude::*,
    render::view::{DebandDither, Tonemapping},
};
use night_watch_sim::{
    combat::AimMode,
    crowd::EnemyKind,
    map::GameMap,
    math::Vec2 as Flat,
    run::{EffectKind, ShotKind},
    waves::MAX_ALIVE,
};
use std::f32::consts::{FRAC_PI_2, PI};

const PITCH_DEGREES: f32 = 55.0;
const FOV_DEGREES: f32 = 30.0;
const CAMERA_DISTANCE: f32 = 26.0;
const RETICLE_LIFT: f32 = 2.0;
const GHOST_ALPHA: f32 = 0.6;

#[derive(SystemSet, Debug, Clone, PartialEq, Eq, Hash)]
pub struct ViewSystems;

#[derive(Resource, Default)]
pub struct FocusPoint(pub Flat);

#[derive(Resource)]
struct Looks {
    enemy: Handle<Mesh>,
    bolt: Handle<Mesh>,
    flare: Handle<Mesh>,
    robot: Handle<Mesh>,
    hook: Handle<Mesh>,
    zap: Handle<Mesh>,
    disc: Handle<Mesh>,
    ring: Handle<Mesh>,
    sector: Handle<Mesh>,
    kinds: [Handle<StandardMaterial>; 4],
    struck: Handle<StandardMaterial>,
    burst: Handle<StandardMaterial>,
    slash: Handle<StandardMaterial>,
    slam: Handle<StandardMaterial>,
    zap_glow: Handle<StandardMaterial>,
    death: Handle<StandardMaterial>,
}

#[derive(Resource, Default)]
struct EnemyPool(usize);

#[derive(Component)]
struct EnemySlot(usize);

#[derive(Component)]
struct OrbSlot(usize);

#[derive(Component)]
struct ShotSlot(usize);

#[derive(Component)]
struct EffectSlot(usize);

#[derive(Component, Default)]
struct HeroRig(String);

#[derive(Component)]
struct HeroGhost;

#[derive(Component)]
struct HeroRing;

#[derive(Component)]
struct Reticle;

pub fn add_systems(app: &mut App) {
    app.init_resource::<FocusPoint>()
        .init_resource::<EnemyPool>()
        .insert_resource(ClearColor(Color::srgb(0.015, 0.018, 0.028)))
        .insert_resource(GlobalAmbientLight {
            color: Color::srgb(0.7, 0.8, 1.0),
            brightness: 350.0,
            ..default()
        })
        .add_systems(
            Update,
            (
                (dress_map, dress_hero, grow_enemy_pool),
                (
                    place_hero,
                    place_camera,
                    place_reticle,
                    place_enemies,
                    place_orbs,
                    place_shots,
                    place_effects,
                    markers::place,
                ),
            )
                .chain()
                .in_set(ViewSystems),
        );
}

fn world(at: Flat, height: f32) -> Vec3 {
    Vec3::new(at.x, height, at.y)
}

fn facing(direction: Flat) -> Quat {
    Quat::from_rotation_y(direction.x.atan2(direction.y))
}

fn camera_back() -> Vec3 {
    let pitch = PITCH_DEGREES.to_radians();
    Vec3::new(0.0, pitch.sin(), pitch.cos())
}

fn merged(first: Mesh, rest: impl IntoIterator<Item = Mesh>) -> Mesh {
    rest.into_iter().fold(first, |mut whole, part| {
        if let Err(error) = whole.merge(&part) {
            warn!("a mesh part was left out: {error}");
        }
        whole
    })
}

fn block(size: [f32; 3], at: [f32; 3]) -> Mesh {
    Mesh::from(Cuboid::from_size(size.into())).translated_by(at.into())
}

fn ball(radius: f32, at: [f32; 3]) -> Mesh {
    Sphere::new(radius)
        .mesh()
        .uv(10, 6)
        .translated_by(at.into())
}

fn body(radius: f32, height: f32) -> Mesh {
    Capsule3d::new(radius, height)
        .mesh()
        .longitudes(10)
        .latitudes(4)
        .build()
        .translated_by(Vec3::Y * (radius + height / 2.0))
}

pub fn flat_on_ground(mesh: impl MeshBuilder) -> Mesh {
    mesh.build()
        .rotated_by(Quat::from_rotation_y(PI) * Quat::from_rotation_x(-FRAC_PI_2))
}

fn enemy_mesh() -> Mesh {
    merged(
        body(0.26, 0.55),
        [
            ball(0.17, [0.0, 1.2, 0.08]),
            block([0.1, 0.1, 0.5], [-0.27, 0.85, 0.22]),
            block([0.1, 0.1, 0.5], [0.27, 0.85, 0.22]),
        ],
    )
}

fn hero_meshes(id: &str) -> (Mesh, Mesh) {
    match id {
        "pella" => (
            merged(
                body(0.3, 0.75),
                [
                    ball(0.34, [0.0, 1.6, 0.0]),
                    block([0.66, 0.5, 0.5], [0.0, 0.45, 0.0]),
                ],
            ),
            merged(
                Mesh::from(Cylinder::new(0.06, 2.6))
                    .rotated_by(Quat::from_rotation_x(0.7))
                    .translated_by(Vec3::new(0.45, 1.2, 0.35)),
                [ball(0.24, [0.45, 2.2, 1.2])],
            ),
        ),
        "dorrum" => (
            merged(
                block([1.15, 0.9, 0.7], [0.0, 0.95, 0.0]),
                [
                    ball(0.28, [0.0, 1.6, 0.05]),
                    block([0.35, 0.55, 0.45], [-0.3, 0.28, 0.0]),
                    block([0.35, 0.55, 0.45], [0.3, 0.28, 0.0]),
                ],
            ),
            merged(
                block([0.12, 0.12, 1.9], [0.6, 1.0, 0.7]),
                [block([0.95, 0.45, 0.45], [0.6, 1.0, 1.7])],
            ),
        ),
        "torven" => (
            merged(
                body(0.34, 0.75),
                [
                    ball(0.24, [0.0, 1.6, 0.05]),
                    block([0.95, 0.25, 0.45], [0.0, 1.2, 0.0]),
                    block([0.5, 0.6, 0.3], [0.0, 0.95, -0.4]),
                ],
            ),
            merged(
                block([0.14, 0.18, 1.5], [0.25, 1.05, 0.75]),
                [block([0.12, 0.35, 0.15], [0.25, 0.85, 0.6])],
            ),
        ),
        "sivra" => (
            merged(
                body(0.28, 0.8),
                [
                    ball(0.24, [0.0, 1.6, 0.0]),
                    block([0.62, 0.7, 0.4], [0.0, 1.0, -0.38]),
                ],
            ),
            block([0.2, 0.24, 0.9], [0.32, 1.0, 0.55]),
        ),
        "brontel" => (
            merged(
                body(0.45, 0.7),
                [
                    ball(0.26, [0.0, 1.65, 0.0]),
                    block([1.1, 0.4, 0.55], [0.0, 1.2, 0.0]),
                ],
            ),
            block([1.4, 1.25, 0.14], [0.0, 0.85, 0.65]),
        ),
        "ombru" => (
            merged(
                Mesh::from(Cone::new(0.6, 1.4)).translated_by(Vec3::new(0.0, 0.7, 0.0)),
                [ball(0.28, [0.0, 1.55, 0.0])],
            ),
            Mesh::from(Torus::new(0.5, 0.64)).translated_by(Vec3::new(0.0, 0.65, 0.0)),
        ),
        "veskir" => (
            merged(
                body(0.24, 0.9),
                [
                    ball(0.22, [0.0, 1.7, 0.0]),
                    block([0.2, 0.8, 0.2], [0.0, 1.1, -0.32]),
                ],
            ),
            merged(
                block([1.7, 0.08, 0.1], [0.0, 1.1, 0.5]),
                [block([0.05, 0.05, 1.1], [0.0, 1.1, 0.75])],
            ),
        ),
        "nacreth" => (
            merged(
                body(0.3, 0.75),
                [ball(0.26, [0.0, 1.6, 0.0]), ball(0.36, [0.0, 1.0, -0.42])],
            ),
            block([0.3, 0.3, 1.1], [0.35, 1.0, 0.5]),
        ),
        "tullo" => (
            merged(
                body(0.26, 0.7),
                [
                    ball(0.26, [0.0, 1.5, 0.0]),
                    block([0.34, 0.24, 0.44], [-0.75, 0.25, 0.1]),
                    block([0.34, 0.24, 0.44], [0.75, 0.25, 0.1]),
                ],
            ),
            merged(
                block([0.07, 0.07, 1.7], [0.35, 1.0, 0.6]),
                [block([0.4, 0.1, 0.24], [0.35, 1.0, 1.45])],
            ),
        ),
        _ => (
            merged(
                body(0.23, 0.85),
                [
                    Mesh::from(Cone::new(0.3, 0.6)).translated_by(Vec3::new(0.0, 1.65, 0.0)),
                    block([0.4, 0.4, 0.18], [0.0, 0.95, -0.28]),
                ],
            ),
            block([0.06, 0.16, 1.9], [0.42, 0.8, 0.75]),
        ),
    }
}

pub fn hero_color(id: &str) -> Color {
    match id {
        "pella" => Color::srgb(0.80, 0.55, 1.0),
        "dorrum" => Color::srgb(1.0, 0.68, 0.15),
        "torven" => Color::srgb(0.35, 0.70, 1.0),
        "sivra" => Color::srgb(0.38, 0.88, 0.45),
        "brontel" => Color::srgb(0.38, 0.56, 1.0),
        "ombru" => Color::srgb(1.0, 0.56, 0.22),
        "veskir" => Color::srgb(0.72, 0.58, 1.0),
        "nacreth" => Color::srgb(0.45, 0.88, 1.0),
        "tullo" => Color::srgb(0.75, 0.92, 0.28),
        _ => Color::srgb(0.45, 1.0, 0.80),
    }
}

fn arrow_mesh() -> Mesh {
    flat_on_ground(
        Triangle2d::new(
            Vec2::new(-0.32, 1.05),
            Vec2::new(0.32, 1.05),
            Vec2::new(0.0, 1.75),
        )
        .mesh(),
    )
}

fn reticle_mesh() -> Mesh {
    let ticks = [
        block([0.06, 0.02, 0.3], [0.0, 0.0, 0.55]),
        block([0.06, 0.02, 0.3], [0.0, 0.0, -0.55]),
        block([0.3, 0.02, 0.06], [0.55, 0.0, 0.0]),
        block([0.3, 0.02, 0.06], [-0.55, 0.0, 0.0]),
        flat_on_ground(Circle::new(0.07).mesh()),
    ];
    merged(flat_on_ground(Annulus::new(0.36, 0.44).mesh()), ticks)
}

pub fn setup(
    mut commands: Commands,
    gpu: Res<Gpu>,
    session: Res<Session>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let mut lit = |color: Color| {
        materials.add(StandardMaterial {
            base_color: color,
            perceptual_roughness: 1.0,
            reflectance: 0.0,
            ..default()
        })
    };
    let ground = lit(Color::srgb(0.022, 0.028, 0.045));
    let kinds = [
        lit(Color::srgb(0.80, 0.10, 0.08)),
        lit(Color::srgb(1.0, 0.27, 0.12)),
        lit(Color::srgb(0.52, 0.02, 0.08)),
        lit(Color::srgb(0.90, 0.05, 0.30)),
    ];
    let mut glow = |color: Color| {
        materials.add(StandardMaterial {
            base_color: color,
            unlit: true,
            alpha_mode: if color.alpha() < 1.0 {
                AlphaMode::Blend
            } else {
                AlphaMode::Opaque
            },
            ..default()
        })
    };
    let white = glow(Color::srgb(1.0, 1.0, 1.0));
    let teal = glow(Color::srgb(0.15, 0.95, 0.75));
    let yellow = glow(Color::srgb(1.0, 0.88, 0.35));

    commands.spawn((
        Mesh3d(meshes.add(Plane3d::default().mesh().size(160.0, 160.0))),
        MeshMaterial3d(ground),
    ));
    commands.spawn((
        HeroRig::default(),
        Transform::default(),
        Visibility::default(),
    ));
    commands
        .spawn((HeroRing, Transform::default(), Visibility::default()))
        .with_children(|ring| {
            ring.spawn((
                Mesh3d(meshes.add(flat_on_ground(Annulus::new(0.78, 0.9).mesh()))),
                MeshMaterial3d(white.clone()),
                NotShadowCaster,
            ));
            ring.spawn((
                Mesh3d(meshes.add(arrow_mesh())),
                MeshMaterial3d(white.clone()),
                NotShadowCaster,
            ));
        });
    commands.spawn((
        Reticle,
        Mesh3d(meshes.add(reticle_mesh())),
        MeshMaterial3d(yellow.clone()),
        Visibility::Hidden,
        NotShadowCaster,
    ));

    let looks = Looks {
        enemy: meshes.add(enemy_mesh()),
        bolt: meshes.add(block([0.12, 0.12, 0.9], [0.0; 3])),
        flare: meshes.add(ball(0.2, [0.0; 3])),
        robot: meshes.add(merged(
            block([0.34, 0.2, 0.44], [0.0; 3]),
            [block([0.08, 0.1, 0.3], [0.0, 0.0, 0.3])],
        )),
        hook: meshes.add(merged(
            block([0.7, 0.06, 0.16], [0.0; 3]),
            [block([0.16, 0.06, 0.7], [0.0; 3])],
        )),
        zap: meshes.add(block([0.09, 0.09, 1.0], [0.0, 0.0, 0.5])),
        disc: meshes.add(flat_on_ground(Circle::new(1.0).mesh())),
        ring: meshes.add(flat_on_ground(Annulus::new(0.8, 1.0).mesh())),
        sector: meshes.add(flat_on_ground(CircularSector::new(1.0, FRAC_PI_2).mesh())),
        kinds,
        struck: white,
        burst: glow(Color::srgba(1.0, 0.75, 0.25, 0.55)),
        slash: glow(Color::srgba(0.85, 0.97, 1.0, 0.45)),
        slam: glow(Color::srgba(1.0, 0.25, 0.1, 0.6)),
        zap_glow: glow(Color::srgb(0.6, 0.88, 1.0)),
        death: glow(Color::srgba(0.95, 0.12, 0.08, 0.5)),
    };

    let limits = gpu.quality.limits;
    let orb = meshes.add(ball(0.15, [0.0; 3]));
    for index in 0..limits.orbs {
        commands.spawn((
            OrbSlot(index),
            Mesh3d(orb.clone()),
            MeshMaterial3d(teal.clone()),
            Visibility::Hidden,
            NotShadowCaster,
        ));
    }
    for index in 0..limits.shots {
        commands.spawn((
            ShotSlot(index),
            Mesh3d(looks.bolt.clone()),
            MeshMaterial3d(yellow.clone()),
            Visibility::Hidden,
            NotShadowCaster,
        ));
    }
    for index in 0..limits.effects {
        commands.spawn((
            EffectSlot(index),
            Mesh3d(looks.disc.clone()),
            MeshMaterial3d(looks.burst.clone()),
            Visibility::Hidden,
            NotShadowCaster,
        ));
    }
    commands.insert_resource(looks);

    commands.spawn((
        Camera3d::default(),
        Tonemapping::None,
        DebandDither::Disabled,
        if gpu.quality.msaa {
            Msaa::Sample4
        } else {
            Msaa::Off
        },
        Projection::Perspective(PerspectiveProjection {
            fov: FOV_DEGREES.to_radians(),
            ..default()
        }),
        camera_place(session.run.player),
    ));
    commands.spawn((
        DirectionalLight {
            illuminance: 7_000.0,
            shadow_maps_enabled: gpu.quality.shadows,
            ..default()
        },
        CascadeShadowConfigBuilder {
            num_cascades: 2,
            maximum_distance: CAMERA_DISTANCE * 1.8,
            first_cascade_far_bound: CAMERA_DISTANCE,
            ..default()
        }
        .build(),
        Transform::from_xyz(-9.0, 18.0, 7.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));
}

fn camera_place(focus: Flat) -> Transform {
    let focus = world(focus, 0.0);
    Transform::from_translation(focus + camera_back() * CAMERA_DISTANCE).looking_at(focus, Vec3::Y)
}

pub fn hides_hero(map: &GameMap, at: Flat) -> bool {
    map.hides(at, PITCH_DEGREES)
}

fn dress_map(
    mut commands: Commands,
    session: Res<Session>,
    scenery: Query<Entity, With<Scenery>>,
    mut shown: Local<String>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let map = &session.run.ground.map;
    if *shown == map.id {
        return;
    }
    shown.clone_from(&map.id);
    for entity in &scenery {
        commands.entity(entity).despawn();
    }
    city::build(&mut commands, map, &mut meshes, &mut materials);
}

fn dress_hero(
    mut commands: Commands,
    session: Res<Session>,
    rig: Single<(Entity, &mut HeroRig)>,
    looks: Res<Looks>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let (entity, mut rig) = rig.into_inner();
    let hero = &session.run.hero;
    if rig.0 == hero.id {
        return;
    }
    rig.0.clone_from(&hero.id);
    let (body, weapon) = hero_meshes(&hero.id);
    let color = hero_color(&hero.id);
    let glow = color.to_linear() * 0.35;
    let body_material = materials.add(StandardMaterial {
        base_color: color,
        emissive: glow,
        perceptual_roughness: 0.8,
        ..default()
    });
    let weapon_material = materials.add(StandardMaterial {
        base_color: Color::srgb(0.95, 0.96, 1.0),
        perceptual_roughness: 0.5,
        ..default()
    });
    let ghost = materials.add(StandardMaterial {
        base_color: color.with_alpha(GHOST_ALPHA),
        unlit: true,
        alpha_mode: AlphaMode::Blend,
        depth_bias: ABOVE_BUILDINGS,
        ..default()
    });
    let (body, weapon) = (meshes.add(body), meshes.add(weapon));
    commands
        .entity(entity)
        .despawn_children()
        .with_children(|parts| {
            for shape in [&body, &weapon] {
                parts.spawn((
                    HeroGhost,
                    Mesh3d(shape.clone()),
                    MeshMaterial3d(ghost.clone()),
                    Visibility::Hidden,
                    NotShadowCaster,
                ));
            }
            parts.spawn((Mesh3d(body), MeshMaterial3d(body_material)));
            parts.spawn((Mesh3d(weapon), MeshMaterial3d(weapon_material)));
        });
    if let Some(half_angle) = session.run.swing_half_angle() {
        let sector = flat_on_ground(CircularSector::new(1.0, half_angle).mesh());
        if let Err(error) = meshes.insert(looks.sector.id(), sector) {
            warn!("the slash shape was not updated: {error}");
        }
    }
}

fn grow_enemy_pool(
    mut commands: Commands,
    session: Res<Session>,
    looks: Res<Looks>,
    mut pool: ResMut<EnemyPool>,
) {
    let wanted = session.run.crowd.enemies.len().max(MAX_ALIVE);
    for index in pool.0..wanted {
        commands.spawn((
            EnemySlot(index),
            Mesh3d(looks.enemy.clone()),
            MeshMaterial3d(looks.kinds[0].clone()),
            Visibility::Hidden,
        ));
    }
    pool.0 = pool.0.max(wanted);
}

pub fn show(visibility: &mut Mut<Visibility>, visible: bool) {
    visibility.set_if_neq(if visible {
        Visibility::Inherited
    } else {
        Visibility::Hidden
    });
}

fn place_hero(
    session: Res<Session>,
    rig: Single<&mut Transform, (With<HeroRig>, Without<HeroRing>)>,
    ring: Single<&mut Transform, (With<HeroRing>, Without<HeroRig>)>,
    mut ghosts: Query<&mut Visibility, With<HeroGhost>>,
) {
    let run = &session.run;
    let hidden = hides_hero(&run.ground.map, run.player);
    for mut ghost in &mut ghosts {
        show(&mut ghost, hidden);
    }
    let (mut rig, mut ring) = (rig.into_inner(), ring.into_inner());
    rig.translation = world(run.player, 0.0);
    rig.rotation = facing(run.facing);
    rig.scale = if run.dashing() {
        Vec3::new(0.85, 0.8, 1.35)
    } else {
        Vec3::ONE
    };
    ring.translation = world(run.player, 0.05);
    ring.rotation = rig.rotation;
}

fn place_camera(
    session: Res<Session>,
    mut focus: ResMut<FocusPoint>,
    camera: Single<&mut Transform, With<Camera3d>>,
) {
    focus.0 = session.run.player;
    *camera.into_inner() = camera_place(focus.0);
}

fn place_reticle(
    session: Res<Session>,
    reticle: Single<(&mut Transform, &mut Visibility), With<Reticle>>,
) {
    let (mut transform, mut visibility) = reticle.into_inner();
    let run = &session.run;
    let point = match run.aim_mode {
        AimMode::Auto => run.target,
        AimMode::Cursor => session.cursor,
    };
    let active = session.phase == Phase::Playing && run.offer.is_none();
    show(&mut visibility, active && point.is_some());
    if let Some(point) = point {
        let ground = world(point, 0.0);
        let camera = world(run.player, 0.0) + camera_back() * CAMERA_DISTANCE;
        transform.translation = ground + (camera - ground).normalize() * RETICLE_LIFT;
    }
}

fn place_enemies(
    time: Res<Time>,
    session: Res<Session>,
    looks: Res<Looks>,
    mut slots: Query<(
        &EnemySlot,
        &mut Transform,
        &mut Visibility,
        &mut MeshMaterial3d<StandardMaterial>,
    )>,
) {
    let clock = time.elapsed_secs() * 9.0;
    for (slot, mut transform, mut visibility, mut material) in &mut slots {
        let Some(enemy) = session.run.crowd.enemies.get(slot.0) else {
            show(&mut visibility, false);
            continue;
        };
        show(&mut visibility, true);
        let (scale, kind) = match enemy.kind {
            EnemyKind::Shambler => (Vec3::ONE, 0),
            EnemyKind::Runner => (Vec3::new(0.8, 0.85, 1.15), 1),
            EnemyKind::Brute => (Vec3::new(1.85, 1.6, 1.7), 2),
            EnemyKind::Elite => (Vec3::new(2.6, 2.1, 2.4), 3),
        };
        let bob = (clock + slot.0 as f32).sin().abs() * 0.08;
        *transform = Transform {
            translation: world(enemy.pos, bob),
            rotation: facing(enemy.heading),
            scale,
        };
        let look = if enemy.flash > 0.0 {
            &looks.struck
        } else {
            &looks.kinds[kind]
        };
        if material.0 != *look {
            material.0 = look.clone();
        }
    }
}

fn place_orbs(
    session: Res<Session>,
    mut slots: Query<(&OrbSlot, &mut Transform, &mut Visibility)>,
) {
    for (slot, mut transform, mut visibility) in &mut slots {
        let orb = session.run.orbs.get(slot.0);
        show(&mut visibility, orb.is_some());
        if let Some(orb) = orb {
            transform.translation = world(orb.pos, 0.3);
            transform.scale = Vec3::splat((0.9 + orb.value as f32 * 0.1).min(2.0));
        }
    }
}

fn place_shots(
    session: Res<Session>,
    looks: Res<Looks>,
    mut slots: Query<(&ShotSlot, &mut Transform, &mut Visibility, &mut Mesh3d)>,
) {
    for (slot, mut transform, mut visibility, mut mesh) in &mut slots {
        let shot = session.run.shots.get(slot.0);
        show(&mut visibility, shot.is_some());
        if let Some(shot) = shot {
            transform.translation = world(shot.pos, 1.0);
            transform.rotation = facing(shot.velocity);
            let look = match shot.kind {
                ShotKind::Bolt => &looks.bolt,
                ShotKind::Flare => &looks.flare,
                ShotKind::Robot => &looks.robot,
                ShotKind::Hook => &looks.hook,
            };
            if mesh.0 != *look {
                mesh.0 = look.clone();
            }
        }
    }
}

fn place_effects(
    session: Res<Session>,
    looks: Res<Looks>,
    mut slots: Query<(
        &EffectSlot,
        &mut Transform,
        &mut Visibility,
        &mut Mesh3d,
        &mut MeshMaterial3d<StandardMaterial>,
    )>,
) {
    for (slot, mut transform, mut visibility, mut mesh, mut material) in &mut slots {
        let effect = session.run.effects.get(slot.0);
        show(&mut visibility, effect.is_some());
        let Some(effect) = effect else {
            continue;
        };
        let progress = effect.progress();
        let (shape, look, size) = match effect.kind {
            EffectKind::Burst => (&looks.disc, &looks.burst, 0.5 + 0.5 * progress),
            EffectKind::Slash => (&looks.sector, &looks.slash, 0.8 + 0.2 * progress),
            EffectKind::Pulse => (&looks.ring, &looks.slash, 0.6 + 0.4 * progress),
            EffectKind::Slam => (&looks.disc, &looks.slam, 0.9 + 0.1 * progress),
            EffectKind::Zap => (&looks.zap, &looks.zap_glow, 1.0),
            EffectKind::Death => (&looks.disc, &looks.death, 1.0 - progress),
        };
        *transform = Transform {
            translation: world(
                effect.pos,
                if effect.kind == EffectKind::Zap {
                    1.0
                } else {
                    0.12 + slot.0 as f32 * 0.001
                },
            ),
            rotation: facing(effect.direction),
            scale: if effect.kind == EffectKind::Zap {
                Vec3::new(1.0, 1.0, effect.radius)
            } else {
                Vec3::splat(effect.radius * size)
            },
        };
        if mesh.0 != *shape {
            mesh.0 = shape.clone();
        }
        if material.0 != *look {
            material.0 = look.clone();
        }
    }
}
