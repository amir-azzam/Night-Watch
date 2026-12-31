use std::fmt::Write;

pub const BENCH_COUNTS: [usize; 4] = [400, 1000, 2000, 4000];
pub const WARMUP_SECONDS: f64 = 2.0;
pub const MEASURE_SECONDS: f64 = 5.0;
const TARGET_P99_MS: f64 = 1000.0 / 60.0;

#[derive(Debug, PartialEq)]
pub struct FrameStats {
    pub mean_fps: f64,
    pub p50_ms: f64,
    pub p95_ms: f64,
    pub p99_ms: f64,
}

impl FrameStats {
    pub fn from_frames(frames_ms: &[f64]) -> Option<Self> {
        if frames_ms.is_empty() {
            return None;
        }
        let mut sorted = frames_ms.to_vec();
        sorted.sort_by(f64::total_cmp);
        let count = sorted.len();
        let nearest_rank = |percent: usize| sorted[(count * percent).div_ceil(100) - 1];
        Some(Self {
            mean_fps: count as f64 * 1000.0 / sorted.iter().sum::<f64>(),
            p50_ms: nearest_rank(50),
            p95_ms: nearest_rank(95),
            p99_ms: nearest_rank(99),
        })
    }
}

#[derive(Debug, PartialEq)]
pub struct StageSamples {
    pub count: usize,
    pub frame_ms: Vec<f64>,
}

pub struct BenchRun {
    counts: Vec<usize>,
    stage: usize,
    warmup_seconds: f64,
    measure_seconds: f64,
    warming: bool,
    elapsed: f64,
    frame_ms: Vec<f64>,
}

impl BenchRun {
    pub fn new(counts: &[usize], warmup_seconds: f64, measure_seconds: f64) -> Self {
        Self {
            counts: counts.to_vec(),
            stage: 0,
            warmup_seconds,
            measure_seconds,
            warming: true,
            elapsed: 0.0,
            frame_ms: Vec::new(),
        }
    }

    pub fn current_count(&self) -> Option<usize> {
        self.counts.get(self.stage).copied()
    }

    pub fn record(&mut self, frame_seconds: f64) -> Option<StageSamples> {
        let count = self.current_count()?;
        self.elapsed += frame_seconds;
        if self.warming {
            if self.elapsed >= self.warmup_seconds {
                self.warming = false;
                self.elapsed = 0.0;
            }
            return None;
        }
        self.frame_ms.push(frame_seconds * 1000.0);
        if self.elapsed < self.measure_seconds {
            return None;
        }
        self.stage += 1;
        self.warming = true;
        self.elapsed = 0.0;
        Some(StageSamples {
            count,
            frame_ms: std::mem::take(&mut self.frame_ms),
        })
    }
}

pub struct StageResult {
    pub enemies: usize,
    pub stats: FrameStats,
}

pub fn table(results: &[StageResult]) -> String {
    let mut text = String::from(
        "| Enemies | FPS | p50 ms | p95 ms | p99 ms | 60 FPS |\n|---|---|---|---|---|---|\n",
    );
    for StageResult { enemies, stats } in results {
        let verdict = if stats.p99_ms <= TARGET_P99_MS {
            "PASS"
        } else {
            "FAIL"
        };
        let _ = writeln!(
            text,
            "| {enemies} | {:.1} | {:.2} | {:.2} | {:.2} | {verdict} |",
            stats.mean_fps, stats.p50_ms, stats.p95_ms, stats.p99_ms
        );
    }
    text
}
