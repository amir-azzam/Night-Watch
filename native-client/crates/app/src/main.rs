mod automation;
mod city;
mod game;
mod gpu;
mod markers;
mod ui;
mod view;

use bevy::{
    prelude::*,
    render::{
        RenderPlugin,
        settings::{Backends, MemoryHints, PowerPreference, WgpuSettings},
    },
    window::{PresentMode, WindowResolution},
    winit::WinitSettings,
};
use night_watch_sim::cli::{self, Options};
use std::{
    num::NonZero,
    panic::{AssertUnwindSafe, catch_unwind},
    process::ExitCode,
};

const NO_GPU_HELP: &str = "\
Night Watch stopped because of an error.
If the text above says that no GPU was found, install the newest driver for your GPU.
The game needs a driver with Vulkan support.
If the game stopped in a run, try again with the flag --low-spec.";

#[derive(Resource)]
struct Args(Options);

fn main() -> ExitCode {
    let options = match cli::parse(std::env::args().skip(1)) {
        Ok(options) => options,
        Err(message) => {
            eprintln!("{message}");
            return ExitCode::from(2);
        }
    };
    match catch_unwind(AssertUnwindSafe(|| build_app(options).run())) {
        Ok(AppExit::Success) => ExitCode::SUCCESS,
        Ok(AppExit::Error(_)) | Err(_) => {
            eprintln!("{NO_GPU_HELP}");
            ExitCode::FAILURE
        }
    }
}

fn build_app(options: Options) -> App {
    let window = Window {
        title: "Night Watch".into(),
        resolution: WindowResolution::new(1280, 720),
        present_mode: if options.no_vsync {
            PresentMode::AutoNoVsync
        } else {
            PresentMode::AutoVsync
        },
        desired_maximum_frame_latency: NonZero::new(1),
        ..default()
    };
    let automated = options.automated();
    let mut app = App::new();
    app.add_plugins(
        DefaultPlugins
            .set(WindowPlugin {
                primary_window: Some(window),
                close_when_requested: !options.smoke,
                ..default()
            })
            .set(RenderPlugin {
                render_creation: WgpuSettings {
                    backends: Some(gpu::backends(Backends::from_env())),
                    power_preference: PowerPreference::HighPerformance,
                    memory_hints: MemoryHints::MemoryUsage,
                    ..default()
                }
                .into(),
                synchronous_pipeline_compilation: automated,
                ..default()
            }),
    )
    .insert_resource(if automated {
        WinitSettings::continuous()
    } else {
        WinitSettings::game()
    })
    .insert_resource(Args(options))
    .add_systems(
        Startup,
        (
            gpu::detect,
            game::start,
            view::setup,
            markers::setup,
            ui::setup,
        )
            .chain(),
    )
    .add_systems(
        Update,
        (
            (
                automation::smoke.run_if(|args: Res<Args>| args.0.smoke),
                automation::bench.run_if(|args: Res<Args>| args.0.bench),
            ),
            game::control.run_if(|args: Res<Args>| !args.0.automated()),
            game::simulate,
        )
            .chain()
            .before(view::ViewSystems)
            .before(ui::UiSystems),
    )
    .add_systems(Last, game::save_on_exit);
    view::add_systems(&mut app);
    ui::add_systems(&mut app);
    app
}
