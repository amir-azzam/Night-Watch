use night_watch_sim::{
    bench::{BENCH_COUNTS, BenchRun, FrameStats, StageResult, table},
    cli::{Options, parse},
};

#[test]
fn stages_are_400_1000_2000_4000() {
    assert_eq!(BENCH_COUNTS, [400, 1000, 2000, 4000]);
}

#[test]
fn percentiles_use_nearest_rank_and_fps_is_frames_over_time() {
    let frames: Vec<f64> = (1..=100).rev().map(f64::from).collect();
    let s = FrameStats::from_frames(&frames).unwrap();
    assert_eq!((s.p50_ms, s.p95_ms, s.p99_ms), (50.0, 95.0, 99.0));
    let two = FrameStats::from_frames(&[10.0, 30.0]).unwrap();
    assert!((two.mean_fps - 50.0).abs() < 1e-9);
    assert_eq!(FrameStats::from_frames(&[]), None);
}

#[test]
fn warmup_is_skipped_and_stages_advance() {
    let mut run = BenchRun::new(&[10, 20], 1.0, 1.0);
    assert_eq!(run.record(1.0), None);
    let first = run.record(1.0).unwrap();
    assert_eq!((first.count, first.frame_ms), (10, vec![1000.0]));
    assert_eq!(run.current_count(), Some(20));
    run.record(1.0);
    assert_eq!(run.record(1.0).unwrap().count, 20);
    assert_eq!(run.current_count(), None);
}

#[test]
fn the_table_has_one_row_per_stage_with_a_verdict() {
    let rows = [StageResult {
        enemies: 4000,
        stats: FrameStats::from_frames(&[10.0]).unwrap(),
    }];
    let text = table(&rows);
    let row = text.lines().find(|l| l.contains("4000")).unwrap();
    assert!(row.contains("100.0") && row.contains("10.00") && row.contains("PASS"));
    let slow = [StageResult {
        enemies: 400,
        stats: FrameStats::from_frames(&[20.0]).unwrap(),
    }];
    assert!(table(&slow).contains("FAIL"));
}

fn args(list: &[&str]) -> Result<Options, String> {
    parse(list.iter().map(|a| a.to_string()))
}

#[test]
fn command_line_flags_are_read() {
    assert_eq!(args(&[]).unwrap(), Options::default());
    let o = args(&["--bench", "--no-vsync", "--low-spec", "--hero", "torven"]).unwrap();
    assert!(o.automated() && !Options::default().automated());
    assert!(o.bench && o.no_vsync && o.low_spec && !o.smoke);
    assert_eq!(o.hero.as_deref(), Some("torven"));
    let o = args(&["--smoke", "--screenshots", "shots"]).unwrap();
    assert!(o.smoke && o.automated());
    assert_eq!(o.screenshots.as_deref(), Some("shots"));
}

#[test]
fn a_map_and_any_hero_can_be_picked() {
    let o = args(&["--map", "Camp", "--hero", "veskir"]).unwrap();
    assert_eq!(
        (o.map.as_deref(), o.hero.as_deref()),
        (Some("camp"), Some("veskir"))
    );
    assert!(args(&["--map"]).is_err());
    assert!(args(&["--map", "moon"]).is_err());
}

#[test]
fn bad_flags_are_rejected() {
    for bad in [
        &["--nope"][..],
        &["--hero"],
        &["--hero", "nobody"],
        &["--smoke", "--screenshots"],
        &["--screenshots", "shots"],
        &["--smoke", "--bench"],
    ] {
        assert!(args(bad).is_err(), "{bad:?}");
    }
}

#[test]
fn vsync_can_only_be_turned_off_for_a_benchmark() {
    assert!(args(&["--no-vsync"]).is_err());
    assert!(args(&["--no-vsync", "--bench"]).is_ok());
}
