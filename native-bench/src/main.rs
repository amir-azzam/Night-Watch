mod pipelines;
mod scene;

use std::{process::ExitCode, time::Instant};

use bevy::{
    app::{TaskPoolOptions, TaskPoolPlugin},
    prelude::*,
    render::{
        renderer::RenderAdapterInfo,
        view::screenshot::{Screenshot, save_to_disk},
    },
    tasks::ComputeTaskPool,
    window::{PresentMode, WindowResolution},
    winit::WinitSettings,
};
use native_bench::{
    cli::{self, Options},
    crowd::Crowd,
    report::{Report, StageReport, System},
    stages::{BENCH_COUNTS, BenchRun, MEASURE_SECONDS, StageSamples, WARMUP_SECONDS},
    stats::FrameStats,
};
use pipelines::{Ready, ReadyPlugin};
use scene::{Enemy, EnemyAssets, ScenePlugin, spawn_enemy};

const SCREENSHOT_AFTER_READY_SECONDS: f32 = 2.0;
const QUIT_AFTER_SCREENSHOT_SECONDS: f32 = 2.0;

#[derive(Resource)]
struct Args(Options);

#[derive(Resource, Default)]
struct Swarm {
    crowd: Crowd,
    step_ms: f64,
}

#[derive(Resource)]
struct Bench {
    run: BenchRun,
    step_ms: Vec<f64>,
    stages: Vec<StageReport>,
}

fn main() -> ExitCode {
    let options = match cli::parse(std::env::args().skip(1)) {
        Ok(options) => options,
        Err(message) => {
            eprintln!("{message}");
            return ExitCode::from(2);
        }
    };
    let mut plugins = DefaultPlugins.set(WindowPlugin {
        primary_window: Some(Window {
            title: "Night Watch crowd benchmark".into(),
            resolution: WindowResolution::new(1920, 1080).with_scale_factor_override(1.0),
            present_mode: PresentMode::AutoNoVsync,
            ..default()
        }),
        ..default()
    });
    if let Some(threads) = options.threads {
        plugins = plugins.set(TaskPoolPlugin {
            task_pool_options: TaskPoolOptions::with_num_threads(threads),
        });
    }
    let mut app = App::new();
    app.add_plugins((
        plugins,
        ScenePlugin {
            shadows: options.shadows,
        },
        ReadyPlugin,
    ))
    .insert_resource(WinitSettings::continuous())
    .init_resource::<Swarm>()
    .add_systems(Startup, populate)
    .add_systems(Update, (walk, place).chain());
    if options.auto_bench {
        app.insert_resource(Bench {
            run: BenchRun::new(&BENCH_COUNTS, WARMUP_SECONDS, MEASURE_SECONDS),
            step_ms: Vec::new(),
            stages: Vec::new(),
        })
        .add_systems(Update, measure.before(walk));
    } else {
        app.add_systems(Update, show_fps);
    }
    if options.screenshot.is_some() {
        app.add_systems(Update, capture);
    }
    app.insert_resource(Args(options));
    match app.run() {
        AppExit::Success => ExitCode::SUCCESS,
        AppExit::Error(code) => ExitCode::from(code.get()),
    }
}

fn populate(
    mut commands: Commands,
    args: Res<Args>,
    bench: Option<Res<Bench>>,
    assets: Res<EnemyAssets>,
    mut swarm: ResMut<Swarm>,
) {
    let count = bench
        .and_then(|bench| bench.run.current_count())
        .unwrap_or(args.0.count);
    swarm.crowd.resize(count);
    for index in 0..count {
        spawn_enemy(&mut commands, &assets, index);
    }
}

fn walk(time: Res<Time>, mut swarm: ResMut<Swarm>) {
    let started = Instant::now();
    swarm.crowd.step(time.delta_secs());
    swarm.step_ms = started.elapsed().as_secs_f64() * 1000.0;
}

fn place(swarm: Res<Swarm>, mut enemies: Query<(&Enemy, &mut Transform)>) {
    for (enemy, mut transform) in &mut enemies {
        let (Some(at), Some(heading)) = (
            swarm.crowd.positions.get(enemy.0),
            swarm.crowd.headings.get(enemy.0),
        ) else {
            continue;
        };
        transform.translation = Vec3::new(at.x, 0.0, at.y);
        transform.rotation = Quat::from_rotation_y(heading.x.atan2(heading.y));
    }
}

#[allow(clippy::too_many_arguments)]
fn measure(
    mut commands: Commands,
    time: Res<Time<Real>>,
    args: Res<Args>,
    adapter: Res<RenderAdapterInfo>,
    ready: Res<Ready>,
    window: Single<&Window>,
    assets: Res<EnemyAssets>,
    enemies: Query<(Entity, &ViewVisibility), With<Enemy>>,
    mut swarm: ResMut<Swarm>,
    mut bench: ResMut<Bench>,
    mut exit: MessageWriter<AppExit>,
) {
    let frame = time.delta_secs_f64();
    let Some(ready_after) = ready.after_seconds else {
        return;
    };
    if frame == 0.0 {
        return;
    }
    if bench.run.is_measuring() {
        bench.step_ms.push(swarm.step_ms);
    }
    let Some(StageSamples { count, frame_ms }) = bench.run.record(frame) else {
        return;
    };
    let Some(frame) = FrameStats::from_frames(&frame_ms) else {
        return;
    };
    let step_ms = std::mem::take(&mut bench.step_ms);
    bench.stages.push(StageReport {
        enemies: count,
        visible: enemies.iter().filter(|(_, seen)| seen.get()).count(),
        crowd_step_ms: step_ms.iter().sum::<f64>() / step_ms.len().max(1) as f64,
        frame,
    });
    eprintln!("stage {count} done");

    if let Some(next) = bench.run.current_count() {
        for (entity, _) in &enemies {
            commands.entity(entity).despawn();
        }
        swarm.crowd = Crowd::default();
        swarm.crowd.resize(next);
        for index in 0..next {
            spawn_enemy(&mut commands, &assets, index);
        }
        return;
    }

    let report = Report {
        system: System {
            adapter: adapter.name.clone(),
            backend: format!("{:?}", adapter.backend),
            device_type: format!("{:?}", adapter.device_type),
            driver: format!("{} {}", adapter.driver, adapter.driver_info),
            resolution: [window.physical_width(), window.physical_height()],
            present_mode: format!("{:?}", window.present_mode),
            cpu_threads: std::thread::available_parallelism().map_or(0, usize::from),
            task_threads: ComputeTaskPool::get().thread_num(),
            shadows: args.0.shadows,
            enemy_triangles: assets.triangles,
            shaders_ready_seconds: ready_after,
        },
        stages: std::mem::take(&mut bench.stages),
    };
    println!("\n{}\nJSON:\n{}", report.table(), report.json());
    exit.write(AppExit::Success);
}

fn show_fps(
    time: Res<Time<Real>>,
    adapter: Res<RenderAdapterInfo>,
    swarm: Res<Swarm>,
    mut window: Single<&mut Window>,
    mut tally: Local<(f32, u32)>,
) {
    tally.0 += time.delta_secs();
    tally.1 += 1;
    if tally.0 >= 0.5 {
        window.title = format!(
            "{} enemies | {:.0} FPS | {} | {:?}",
            swarm.crowd.positions.len(),
            tally.1 as f32 / tally.0,
            adapter.name,
            adapter.backend,
        );
        *tally = (0.0, 0);
    }
}

fn capture(
    mut commands: Commands,
    time: Res<Time<Real>>,
    args: Res<Args>,
    ready: Res<Ready>,
    mut since_ready: Local<f32>,
    mut taken: Local<bool>,
    mut exit: MessageWriter<AppExit>,
) {
    if ready.after_seconds.is_none() {
        return;
    }
    *since_ready += time.delta_secs();
    if !*taken && *since_ready >= SCREENSHOT_AFTER_READY_SECONDS {
        *taken = true;
        *since_ready = 0.0;
        if let Some(path) = &args.0.screenshot {
            commands
                .spawn(Screenshot::primary_window())
                .observe(save_to_disk(path.clone()));
        }
    } else if *taken && *since_ready >= QUIT_AFTER_SCREENSHOT_SECONDS && !args.0.auto_bench {
        exit.write(AppExit::Success);
    }
}
