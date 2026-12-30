use night_watch_sim::gpu::{GpuClass, next_stress, quality};

#[test]
fn only_a_discrete_gpu_gets_shadows_and_msaa() {
    let full = quality(GpuClass::Discrete, false);
    assert!(full.shadows && full.msaa);
    for class in [GpuClass::Integrated, GpuClass::Software, GpuClass::Unknown] {
        let low = quality(class, false);
        assert!(!low.shadows && !low.msaa, "{class:?}");
    }
}

#[test]
fn the_low_preset_has_smaller_budgets_and_can_be_forced() {
    let full = quality(GpuClass::Discrete, false).limits;
    let low = quality(GpuClass::Discrete, true);
    assert_eq!(low, quality(GpuClass::Integrated, false));
    assert!(low.limits.orbs < full.orbs);
    assert!(low.limits.shots < full.shots);
    assert!(low.limits.effects < full.effects);
}

#[test]
fn the_stress_toggle_climbs_to_the_enemy_budget_then_turns_off() {
    let steps = |limits| {
        let mut seen = Vec::new();
        let mut now = next_stress(None, &limits);
        while let Some(count) = now {
            seen.push(count);
            now = next_stress(now, &limits);
        }
        seen
    };
    let full = quality(GpuClass::Discrete, false).limits;
    let low = quality(GpuClass::Integrated, false).limits;
    assert_eq!(steps(full), [400, 1000, 2000, 4000]);
    assert_eq!(steps(low), [400, 1000, 2000]);
}
