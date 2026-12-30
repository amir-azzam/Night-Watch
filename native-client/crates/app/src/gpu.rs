use crate::Args;
use bevy::{prelude::*, render::renderer::RenderAdapterInfo};
use night_watch_sim::gpu::{GpuClass, Quality, quality};
use wgpu_types::DeviceType;

#[derive(Resource)]
pub struct Gpu {
    pub summary: String,
    pub quality: Quality,
}

pub fn detect(mut commands: Commands, adapter: Res<RenderAdapterInfo>, args: Res<Args>) {
    let class = match adapter.device_type {
        DeviceType::DiscreteGpu => GpuClass::Discrete,
        DeviceType::IntegratedGpu => GpuClass::Integrated,
        DeviceType::Cpu => GpuClass::Software,
        DeviceType::VirtualGpu | DeviceType::Other => GpuClass::Unknown,
    };
    let quality = quality(class, args.0.low_spec);
    let summary = format!(
        "{} | {:?} | {class:?} | {}",
        adapter.name, adapter.backend, quality.label
    );
    info!("GPU: {summary}");
    commands.insert_resource(Gpu { summary, quality });
}
