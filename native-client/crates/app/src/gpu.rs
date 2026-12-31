use crate::Args;
use bevy::{prelude::*, render::renderer::RenderAdapterInfo};
use night_watch_sim::gpu::{GpuClass, Quality, quality};
use wgpu_types::{Backends, DeviceType};

#[derive(Resource)]
pub struct Gpu {
    pub summary: String,
    pub quality: Quality,
}

const PLATFORM_BACKENDS: Backends = if cfg!(target_os = "macos") {
    Backends::METAL
} else {
    Backends::VULKAN
};

pub fn backends(requested: Option<Backends>) -> Backends {
    requested
        .filter(|backends| !backends.is_empty())
        .unwrap_or(PLATFORM_BACKENDS)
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

#[cfg(test)]
mod tests {
    use super::*;

    const DEFAULT: Backends = if cfg!(target_os = "macos") {
        Backends::METAL
    } else {
        Backends::VULKAN
    };

    #[test]
    fn the_platform_backend_is_used_when_none_is_requested() {
        assert_eq!(backends(None), DEFAULT);
    }

    #[test]
    fn a_requested_backend_wins_over_the_platform_backend() {
        for (text, expected) in [
            ("vulkan", Backends::VULKAN),
            ("dx12", Backends::DX12),
            ("metal", Backends::METAL),
            ("gl, vk", Backends::GL | Backends::VULKAN),
        ] {
            let requested = Backends::from_comma_list(text);
            assert_eq!(backends(Some(requested)), expected, "{text}");
        }
    }

    #[test]
    fn a_request_with_no_known_backend_uses_the_platform_backend() {
        for text in ["", "nonsense"] {
            let requested = Backends::from_comma_list(text);
            assert_eq!(backends(Some(requested)), DEFAULT, "{text}");
        }
    }
}
