use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};

use bevy::{
    prelude::*,
    render::{
        Render, RenderApp, RenderSystems,
        render_resource::{CachedPipelineState, PipelineCache},
    },
    shader::ShaderCacheError,
};
use native_bench::stages::Settle;

use crate::scene::GaitShaders;

const QUIET_SECONDS: f64 = 1.0;
const GIVE_UP_SECONDS: f64 = 180.0;

#[derive(Resource, Clone, Default)]
struct Status {
    idle: Arc<AtomicBool>,
    broken: Arc<AtomicBool>,
}

#[derive(Resource)]
pub struct Ready {
    settle: Settle,
    pub after_seconds: Option<f64>,
}

pub struct ReadyPlugin;

impl Plugin for ReadyPlugin {
    fn build(&self, app: &mut App) {
        let status = Status::default();
        app.insert_resource(status.clone())
            .insert_resource(Ready {
                settle: Settle::new(QUIET_SECONDS),
                after_seconds: None,
            })
            .add_systems(PreUpdate, watch);
        app.sub_app_mut(RenderApp)
            .insert_resource(status)
            .add_systems(Render, probe.in_set(RenderSystems::Cleanup));
    }
}

fn probe(cache: Res<PipelineCache>, status: Res<Status>) {
    let quiet = cache.pipelines().next().is_some() && cache.waiting_pipelines().next().is_none();
    status.idle.store(quiet, Ordering::Relaxed);
    let broken = cache.pipelines().any(|pipeline| {
        matches!(
            pipeline.state,
            CachedPipelineState::Err(
                ShaderCacheError::ProcessShaderError(_) | ShaderCacheError::CreateShaderModule(_)
            )
        )
    });
    status.broken.store(broken, Ordering::Relaxed);
}

fn watch(
    time: Res<Time<Real>>,
    status: Res<Status>,
    server: Res<AssetServer>,
    shaders: Res<GaitShaders>,
    mut ready: ResMut<Ready>,
    mut exit: MessageWriter<AppExit>,
) {
    let missing = shaders.0.iter().any(|s| server.load_state(s).is_failed());
    let stuck = ready.after_seconds.is_none() && time.elapsed_secs_f64() > GIVE_UP_SECONDS;
    if missing || stuck || status.broken.load(Ordering::Relaxed) {
        error!("invalid run: shaders missing, broken or never ready");
        exit.write(AppExit::error());
        return;
    }
    let loaded = shaders.0.iter().all(|s| server.load_state(s).is_loaded());
    let quiet = loaded && status.idle.load(Ordering::Relaxed);
    if ready.settle.observe(quiet, time.delta_secs_f64()) && ready.after_seconds.is_none() {
        ready.after_seconds = Some(time.elapsed_secs_f64() - QUIET_SECONDS);
    }
}
