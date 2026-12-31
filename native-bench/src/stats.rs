use serde::Serialize;

pub const FRAME_BUDGET_MS: f64 = 16.67;

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct FrameStats {
    pub frames: usize,
    pub mean_fps: f64,
    pub p50_ms: f64,
    pub p95_ms: f64,
    pub p99_ms: f64,
}

impl FrameStats {
    pub fn from_frames(frame_ms: &[f64]) -> Option<Self> {
        if frame_ms.is_empty() {
            return None;
        }
        let mut sorted = frame_ms.to_vec();
        sorted.sort_by(f64::total_cmp);
        let rank = |percent: usize| sorted[(percent * sorted.len()).div_ceil(100) - 1];
        Some(Self {
            frames: sorted.len(),
            mean_fps: sorted.len() as f64 * 1000.0 / sorted.iter().sum::<f64>(),
            p50_ms: rank(50),
            p95_ms: rank(95),
            p99_ms: rank(99),
        })
    }

    pub fn within_budget(&self) -> bool {
        self.p99_ms <= FRAME_BUDGET_MS
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_input_has_no_stats() {
        assert_eq!(FrameStats::from_frames(&[]), None);
    }

    #[test]
    fn percentiles_use_nearest_rank_on_unsorted_input() {
        let frames: Vec<f64> = (1..=100).rev().map(f64::from).collect();
        let s = FrameStats::from_frames(&frames).unwrap();
        assert_eq!(
            (s.frames, s.p50_ms, s.p95_ms, s.p99_ms),
            (100, 50.0, 95.0, 99.0)
        );
    }

    #[test]
    fn mean_fps_is_frames_over_elapsed_time() {
        let s = FrameStats::from_frames(&[10.0, 30.0]).unwrap();
        assert!((s.mean_fps - 50.0).abs() < 1e-9);
    }

    #[test]
    fn a_single_frame_is_every_percentile() {
        let s = FrameStats::from_frames(&[8.0]).unwrap();
        assert_eq!((s.p50_ms, s.p99_ms), (8.0, 8.0));
    }

    #[test]
    fn budget_is_judged_on_p99() {
        let mut frames = vec![5.0; 98];
        frames.extend([20.0, 20.0]);
        assert!(!FrameStats::from_frames(&frames).unwrap().within_budget());
        assert!(FrameStats::from_frames(&[16.67]).unwrap().within_budget());
    }
}
