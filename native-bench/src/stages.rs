pub const BENCH_COUNTS: [usize; 4] = [400, 1_000, 2_000, 4_000];
pub const WARMUP_SECONDS: f64 = 2.0;
pub const MEASURE_SECONDS: f64 = 5.0;

#[derive(Debug, Clone, PartialEq)]
pub struct StageSamples {
    pub count: usize,
    pub frame_ms: Vec<f64>,
}

pub struct BenchRun {
    counts: Vec<usize>,
    warmup_seconds: f64,
    measure_seconds: f64,
    stage: usize,
    warmed: f64,
    measured: f64,
    frame_ms: Vec<f64>,
}

impl BenchRun {
    pub fn new(counts: &[usize], warmup_seconds: f64, measure_seconds: f64) -> Self {
        Self {
            counts: counts.to_vec(),
            warmup_seconds,
            measure_seconds,
            stage: 0,
            warmed: 0.0,
            measured: 0.0,
            frame_ms: Vec::new(),
        }
    }

    pub fn current_count(&self) -> Option<usize> {
        self.counts.get(self.stage).copied()
    }

    pub fn is_measuring(&self) -> bool {
        self.current_count().is_some() && self.warmed >= self.warmup_seconds
    }

    pub fn record(&mut self, frame_seconds: f64) -> Option<StageSamples> {
        let count = self.current_count()?;
        if !self.is_measuring() {
            self.warmed += frame_seconds;
            return None;
        }
        self.measured += frame_seconds;
        self.frame_ms.push(frame_seconds * 1000.0);
        if self.measured < self.measure_seconds {
            return None;
        }
        self.stage += 1;
        self.warmed = 0.0;
        self.measured = 0.0;
        Some(StageSamples {
            count,
            frame_ms: std::mem::take(&mut self.frame_ms),
        })
    }
}

pub struct Settle {
    quiet_seconds: f64,
    idle_for: f64,
}

impl Settle {
    pub fn new(quiet_seconds: f64) -> Self {
        Self {
            quiet_seconds,
            idle_for: 0.0,
        }
    }

    pub fn observe(&mut self, idle: bool, frame_seconds: f64) -> bool {
        if self.idle_for < self.quiet_seconds {
            self.idle_for = if idle {
                self.idle_for + frame_seconds
            } else {
                0.0
            };
        }
        self.idle_for >= self.quiet_seconds
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn warmup_frames_are_not_measured() {
        let mut run = BenchRun::new(&[10], 1.0, 1.0);
        for _ in 0..2 {
            assert_eq!(run.record(0.5), None);
        }
        assert!(run.is_measuring());
        assert_eq!(run.record(0.5), None);
        let done = run.record(0.5).unwrap();
        assert_eq!(done.frame_ms, vec![500.0, 500.0]);
    }

    #[test]
    fn stages_advance_in_order_and_restart_warmup() {
        let mut run = BenchRun::new(&[10, 20], 1.0, 1.0);
        assert_eq!(run.current_count(), Some(10));
        run.record(1.0);
        assert_eq!(run.record(1.0).unwrap().count, 10);
        assert_eq!(run.current_count(), Some(20));
        assert!(!run.is_measuring());
        assert_eq!(run.record(1.0), None);
        assert_eq!(run.record(1.0).unwrap().count, 20);
        assert_eq!(run.current_count(), None);
    }

    #[test]
    fn a_finished_run_records_nothing() {
        let mut run = BenchRun::new(&[], 1.0, 1.0);
        assert_eq!(run.current_count(), None);
        assert_eq!(run.record(9.0), None);
        assert!(!run.is_measuring());
    }

    #[test]
    fn settles_only_after_an_unbroken_idle_stretch() {
        let mut settle = Settle::new(1.0);
        assert!(!settle.observe(true, 0.6));
        assert!(!settle.observe(false, 0.6));
        assert!(!settle.observe(true, 0.6));
        assert!(settle.observe(true, 0.6));
    }

    #[test]
    fn stays_settled_once_reached() {
        let mut settle = Settle::new(1.0);
        assert!(settle.observe(true, 1.0));
        assert!(settle.observe(false, 0.1));
    }
}
