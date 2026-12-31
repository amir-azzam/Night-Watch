use crate::{
    game::{Phase, Session},
    gpu::Gpu,
};
use bevy::{
    light::{CascadeShadowConfigBuilder, NotShadowCaster},
    prelude::*,
    render::view::{DebandDither, Tonemapping},
};
use night_watch_sim::{
    combat::AimMode,
    crowd::EnemyKind,
    hero::Attack,
    math::Vec2 as Flat,
    run::{ARENA_HALF, EffectKind, ShotKind},
    waves::MAX_ALIVE,
};
use std::f32::consts::{FRAC_PI_2, PI};

const PITCH_DEGREES: f32 = 55.0;
const FOV_DEGREES: f32 = 30.0;
const CAMERA_DISTANCE: f32 = 26.0;
const RETICLE_LIFT: f32 = 2.0;
const GRID_METRES: i32 = 3;

#[derive(SystemSet, Debug, Clone, PartialEq, Eq, Hash)]
pub struct ViewSystems;

#[derive(Resource, Default)]
pub struct FocusPoint(pub Flat);

#[derive(Resource)]
struct Looks {
    enemy: Handle<Mesh>,
    bolt: Handle<Mesh>,
    flare: Handle<Mesh>,
    disc: Handle<Mesh>,
    sector: Handle<Mesh>,
    kinds: [Handle<StandardMaterial>; 3],
    struck: Handle<StandardMaterial>,
    burst: Handle<StandardMaterial>,
    slash: Handle<StandardMaterial>,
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
                (dress_hero, grow_enemy_pool),
                (
                    place_hero,
                    place_camera,
                    place_reticle,
                    place_enemies,
                    place_orbs,
                    place_shots,
                    place_effects,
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

fn flat_on_ground(mesh: impl MeshBuilder) -> Mesh {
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
        _ => Color::srgb(0.45, 1.0, 0.80),
    }
}

fn grid_mesh() -> Mesh {
    let half = ARENA_HALF as i32;
    let long = ARENA_HALF * 2.0;
    let lines = (-half..=half)
        .step_by(GRID_METRES as usize)
        .flat_map(|step| {
            let step = step as f32;
            [
                block([0.05, 0.01, long], [step, 0.01, 0.0]),
                block([long, 0.01, 0.05], [0.0, 0.01, step]),
            ]
        });
    merged(block([0.01, 0.01, 0.01], [0.0; 3]), lines)
}

fn border_mesh() -> Mesh {
    let edge = ARENA_HALF + 0.9;
    let long = edge * 2.0 + 0.4;
    merged(
        block([long, 0.9, 0.4], [0.0, 0.45, edge]),
        [
            block([long, 0.9, 0.4], [0.0, 0.45, -edge]),
            block([0.4, 0.9, long], [edge, 0.45, 0.0]),
            block([0.4, 0.9, long], [-edge, 0.45, 0.0]),
        ],
    )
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
        Mesh3d(meshes.add(grid_mesh())),
        MeshMaterial3d(glow(Color::srgb(0.20, 0.26, 0.36))),
        NotShadowCaster,
    ));
    commands.spawn((
        Mesh3d(meshes.add(border_mesh())),
        MeshMaterial3d(glow(Color::srgb(0.35, 0.65, 0.95))),
        NotShadowCaster,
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
        disc: meshes.add(flat_on_ground(Circle::new(1.0).mesh())),
        sector: meshes.add(flat_on_ground(CircularSector::new(1.0, FRAC_PI_2).mesh())),
        kinds,
        struck: white,
        burst: glow(Color::srgba(1.0, 0.75, 0.25, 0.55)),
        slash: glow(Color::srgba(0.85, 0.97, 1.0, 0.45)),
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
    commands
        .entity(entity)
        .despawn_children()
        .with_children(|parts| {
            parts.spawn((Mesh3d(meshes.add(body)), MeshMaterial3d(body_material)));
            parts.spawn((Mesh3d(meshes.add(weapon)), MeshMaterial3d(weapon_material)));
        });
    if let Attack::Arc { half_angle } = hero.attack {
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

fn show(visibility: &mut Mut<Visibility>, visible: bool) {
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
) {
    let run = &session.run;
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
            EffectKind::Death => (&looks.disc, &looks.death, 1.0 - progress),
        };
        *transform = Transform {
            translation: world(effect.pos, 0.12 + slot.0 as f32 * 0.001),
            rotation: facing(effect.direction),
            scale: Vec3::splat(effect.radius * size),
        };
        if mesh.0 != *shape {
            mesh.0 = shape.clone();
        }
        if material.0 != *look {
            material.0 = look.clone();
        }
    }
}
