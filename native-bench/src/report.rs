use serde::Serialize;

use crate::stats::FrameStats;

#[derive(Debug, Clone, Default, Serialize)]
pub struct System {
    pub adapter: String,
    pub backend: String,
    pub device_type: String,
    pub driver: String,
    pub resolution: [u32; 2],
    pub present_mode: String,
    pub cpu_threads: usize,
    pub task_threads: usize,
    pub enemy_triangles: usize,
    pub shaders_ready_seconds: f64,
    pub shadows: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct StageReport {
    pub enemies: usize,
    pub visible: usize,
    pub crowd_step_ms: f64,
    #[serde(flatten)]
    pub frame: FrameStats,
}

#[derive(Debug, Serialize)]
pub struct Report {
    pub system: System,
    pub stages: Vec<StageReport>,
}

impl Report {
    pub fn table(&self) -> String {
        let s = &self.system;
        let mut out = format!(
            "GPU: {} | backend: {} | type: {} | driver: {}\n\
             window: {}x{} | present: {} | CPU threads: {} | task threads: {} | shadows: {} | triangles per enemy: {} | shaders ready after: {:.1} s\n\n\
             | enemies | visible | frames | mean FPS | p50 ms | p95 ms | p99 ms | crowd ms | 60 FPS |\n\
             |---|---|---|---|---|---|---|---|---|\n",
            s.adapter,
            s.backend,
            s.device_type,
            s.driver,
            s.resolution[0],
            s.resolution[1],
            s.present_mode,
            s.cpu_threads,
            s.task_threads,
            if s.shadows { "on" } else { "off" },
            s.enemy_triangles,
            s.shaders_ready_seconds,
        );
        for stage in &self.stages {
            let f = &stage.frame;
            out += &format!(
                "| {} | {} | {} | {:.1} | {:.2} | {:.2} | {:.2} | {:.2} | {} |\n",
                stage.enemies,
                stage.visible,
                f.frames,
                f.mean_fps,
                f.p50_ms,
                f.p95_ms,
                f.p99_ms,
                stage.crowd_step_ms,
                if f.within_budget() { "PASS" } else { "FAIL" },
            );
        }
        out
    }

    pub fn json(&self) -> String {
        serde_json::to_string_pretty(self).expect("report holds only plain numbers and strings")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Report {
        Report {
            system: System {
                adapter: "Test GPU".into(),
                backend: "Vulkan".into(),
                task_threads: 4,
                enemy_triangles: 612,
                ..System::default()
            },
            stages: vec![StageReport {
                enemies: 4000,
                visible: 4000,
                crowd_step_ms: 0.75,
                frame: FrameStats::from_frames(&[10.0, 10.0]).unwrap(),
            }],
        }
    }

    #[test]
    fn table_names_the_adapter_and_has_one_row_per_stage() {
        let table = sample().table();
        assert!(table.contains("Test GPU") && table.contains("Vulkan"));
        assert!(table.contains("task threads: 4") && table.contains("triangles per enemy: 612"));
        let row = table.lines().find(|l| l.contains("| 4000 ")).unwrap();
        for cell in ["100.0", "10.00", "0.75", "PASS"] {
            assert!(row.contains(cell), "{cell} missing from {row}");
        }
    }

    #[test]
    fn json_is_flat_per_stage() {
        let value: serde_json::Value = serde_json::from_str(&sample().json()).unwrap();
        assert_eq!(value["system"]["adapter"], "Test GPU");
        assert_eq!(value["stages"][0]["enemies"], 4000);
        assert_eq!(value["stages"][0]["p99_ms"], 10.0);
    }
}
