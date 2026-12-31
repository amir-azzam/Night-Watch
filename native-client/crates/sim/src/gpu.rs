use crate::bench::BENCH_COUNTS;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum GpuClass {
    Discrete,
    Integrated,
    Software,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Limits {
    pub enemies: usize,
    pub orbs: usize,
    pub shots: usize,
    pub effects: usize,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Quality {
    pub label: &'static str,
    pub shadows: bool,
    pub msaa: bool,
    pub limits: Limits,
}

const FULL: Quality = Quality {
    label: "FULL",
    shadows: true,
    msaa: true,
    limits: Limits {
        enemies: 4000,
        orbs: 400,
        shots: 256,
        effects: 96,
    },
};

const LOW: Quality = Quality {
    label: "LOW SPEC",
    shadows: false,
    msaa: false,
    limits: Limits {
        enemies: 2000,
        orbs: 150,
        shots: 128,
        effects: 32,
    },
};

pub fn quality(gpu: GpuClass, force_low: bool) -> Quality {
    if gpu == GpuClass::Discrete && !force_low {
        FULL
    } else {
        LOW
    }
}

pub fn next_stress(now: Option<usize>, limits: &Limits) -> Option<usize> {
    BENCH_COUNTS
        .into_iter()
        .find(|&count| count > now.unwrap_or(0) && count <= limits.enemies)
}
