use bevy::{
    asset::embedded_asset,
    light::CascadeShadowConfigBuilder,
    mesh::MeshTag,
    pbr::{ExtendedMaterial, MaterialExtension},
    prelude::*,
    render::render_resource::AsBindGroup,
    shader::{Shader, ShaderRef},
};

pub type SwarmMaterial = ExtendedMaterial<StandardMaterial, Gait>;

const PITCH_DEGREES: f32 = 55.0;
const FOV_DEGREES: f32 = 30.0;
const CAMERA_DISTANCE: f32 = 85.0;
const FORWARD_SHADER: &str = "embedded://native_bench/swarm.wesl";
const PREPASS_SHADER: &str = "embedded://native_bench/swarm_prepass.wesl";

#[derive(Asset, AsBindGroup, TypePath, Debug, Clone, Default)]
pub struct Gait {}

impl MaterialExtension for Gait {
    fn vertex_shader() -> ShaderRef {
        FORWARD_SHADER.into()
    }

    fn prepass_vertex_shader() -> ShaderRef {
        PREPASS_SHADER.into()
    }
}

#[derive(Resource)]
pub struct GaitShaders(pub [Handle<Shader>; 3]);

pub struct ScenePlugin {
    pub shadows: bool,
}

#[derive(Resource)]
struct Shadows(bool);

#[derive(Resource)]
pub struct EnemyAssets {
    mesh: Handle<Mesh>,
    material: Handle<SwarmMaterial>,
    pub triangles: usize,
}

#[derive(Component)]
pub struct Enemy(pub usize);

impl Plugin for ScenePlugin {
    fn build(&self, app: &mut App) {
        embedded_asset!(app, "gait.wesl");
        embedded_asset!(app, "swarm.wesl");
        embedded_asset!(app, "swarm_prepass.wesl");
        let server = app.world().resource::<AssetServer>();
        let shaders = GaitShaders([
            server.load("embedded://native_bench/gait.wesl"),
            server.load(FORWARD_SHADER),
            server.load(PREPASS_SHADER),
        ]);
        app.add_plugins(MaterialPlugin::<SwarmMaterial>::default())
            .insert_resource(shaders)
            .insert_resource(Shadows(self.shadows))
            .insert_resource(GlobalAmbientLight {
                color: Color::srgb(0.6, 0.7, 0.9),
                brightness: 250.0,
                ..default()
            })
            .add_systems(PreStartup, setup);
    }
}

fn enemy_mesh() -> Mesh {
    let mut body = Mesh::from(
        Capsule3d::new(0.19, 0.24)
            .mesh()
            .longitudes(12)
            .latitudes(8),
    )
    .translated_by(Vec3::new(0.0, 0.62, 0.0));
    let head = Sphere::new(0.16)
        .mesh()
        .ico(2)
        .expect("two subdivisions fit in a sphere mesh")
        .translated_by(Vec3::new(0.0, 1.06, 0.03));
    let limbs = [
        (Vec3::new(0.13, 0.36, 0.15), Vec3::new(-0.11, 0.18, 0.0)),
        (Vec3::new(0.13, 0.36, 0.15), Vec3::new(0.11, 0.18, 0.0)),
        (Vec3::new(0.09, 0.09, 0.38), Vec3::new(-0.24, 0.72, 0.17)),
        (Vec3::new(0.09, 0.09, 0.38), Vec3::new(0.24, 0.72, 0.17)),
    ];
    let limbs = limbs.map(|(size, at)| Mesh::from(Cuboid::from_size(size)).translated_by(at));
    for part in [head].iter().chain(&limbs) {
        body.merge(part)
            .expect("primitive meshes share one vertex layout");
    }
    body
}

fn setup(
    mut commands: Commands,
    shadows: Res<Shadows>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut plain: ResMut<Assets<StandardMaterial>>,
    mut swarm: ResMut<Assets<SwarmMaterial>>,
) {
    let mesh = enemy_mesh();
    let triangles = mesh.indices().map_or(0, |indices| indices.len() / 3);
    commands.insert_resource(EnemyAssets {
        mesh: meshes.add(mesh),
        material: swarm.add(SwarmMaterial {
            base: StandardMaterial {
                base_color: Color::srgb(0.62, 0.2, 0.16),
                perceptual_roughness: 0.8,
                ..default()
            },
            extension: Gait::default(),
        }),
        triangles,
    });
    commands.spawn((
        Mesh3d(meshes.add(Plane3d::default().mesh().size(240.0, 240.0))),
        MeshMaterial3d(plain.add(StandardMaterial {
            base_color: Color::srgb(0.22, 0.25, 0.22),
            perceptual_roughness: 1.0,
            ..default()
        })),
    ));
    commands.spawn((
        Mesh3d(meshes.add(Cylinder::new(0.7, 1.8))),
        MeshMaterial3d(plain.add(StandardMaterial {
            base_color: Color::srgb(0.2, 0.6, 1.0),
            ..default()
        })),
        Transform::from_xyz(0.0, 0.9, 0.0),
    ));
    let pitch = PITCH_DEGREES.to_radians();
    commands.spawn((
        Camera3d::default(),
        Projection::Perspective(PerspectiveProjection {
            fov: FOV_DEGREES.to_radians(),
            ..default()
        }),
        Transform::from_xyz(0.0, pitch.sin(), pitch.cos())
            .looking_at(Vec3::ZERO, Vec3::Y)
            .with_translation(Vec3::new(0.0, pitch.sin(), pitch.cos()) * CAMERA_DISTANCE),
    ));
    commands.spawn((
        DirectionalLight {
            illuminance: 8_000.0,
            shadow_maps_enabled: shadows.0,
            ..default()
        },
        CascadeShadowConfigBuilder {
            maximum_distance: CAMERA_DISTANCE * 1.6,
            first_cascade_far_bound: CAMERA_DISTANCE,
            ..default()
        }
        .build(),
        Transform::from_xyz(-9.0, 18.0, 7.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));
}

pub fn spawn_enemy(commands: &mut Commands, assets: &EnemyAssets, index: usize) {
    commands.spawn((
        Enemy(index),
        Mesh3d(assets.mesh.clone()),
        MeshMaterial3d(assets.material.clone()),
        MeshTag::new(index as u32),
        Transform::default(),
    ));
}
