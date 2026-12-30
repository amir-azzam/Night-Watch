use night_watch_sim::save::{SaveData, load, save_path, store};
use std::path::{Path, PathBuf};

#[test]
fn a_run_adds_gold_and_keeps_the_best_results() {
    let mut save = SaveData::default();
    save.record(10, 100, 90.0);
    save.record(5, 40, 200.0);
    assert_eq!(
        (save.gold, save.best_kills, save.best_seconds, save.runs),
        (15, 100, 200.0, 2)
    );
}

#[test]
fn a_save_survives_a_restart() {
    let dir = std::env::temp_dir().join("night_watch_save_test");
    let path = dir.join("night_watch_save.json");
    let mut save = SaveData::default();
    save.record(7, 3, 12.0);
    store(&path, &save).unwrap();
    assert_eq!(load(&path).unwrap(), save);
    save.record(1, 9, 20.0);
    store(&path, &save).unwrap();
    assert_eq!(load(&path).unwrap(), save);
    let files = std::fs::read_dir(&dir).unwrap().count();
    assert_eq!(files, 1);
}

#[test]
fn a_damaged_save_is_kept_aside_and_not_lost() {
    let dir = std::env::temp_dir().join("night_watch_damaged_test");
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("night_watch_save.json");
    std::fs::write(&path, "{oops").unwrap();
    assert_eq!(load(&path).unwrap(), SaveData::default());
    let kept = std::fs::read_to_string(path.with_extension("json.bad")).unwrap();
    assert_eq!(kept, "{oops");
}

#[test]
fn the_save_lives_in_the_os_data_dir_or_next_to_the_exe() {
    let exe = Path::new("bin");
    let base = std::env::temp_dir();
    let text = base.to_str().unwrap();
    let env = |key: &'static str| move |name: &str| (name == key).then(|| text.to_string());
    let file = "night_watch_save.json";
    let direct = base.join("NightWatch").join(file);
    assert_eq!(save_path(env("APPDATA"), exe), direct);
    assert_eq!(save_path(env("XDG_DATA_HOME"), exe), direct);
    let home = base.join(".local").join("share").join("NightWatch");
    assert_eq!(save_path(env("HOME"), exe), home.join(file));
    assert_eq!(save_path(|_| None, exe), exe.join(file));
}

#[test]
fn empty_and_relative_data_folders_are_skipped() {
    let exe = Path::new("bin");
    let file = "night_watch_save.json";
    let base = std::env::temp_dir();
    for bad in ["", "saves", "../saves"] {
        assert_eq!(save_path(|_| Some(bad.to_string()), exe), exe.join(file));
        let env = |name: &str| match name {
            "HOME" => Some(base.to_str().unwrap().to_string()),
            _ => Some(bad.to_string()),
        };
        let home = base.join(".local").join("share").join("NightWatch");
        assert_eq!(save_path(env, exe), home.join(file), "{bad:?}");
    }
}

fn empty_folder(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(name);
    if dir.exists() {
        std::fs::remove_dir_all(&dir).unwrap();
    }
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

#[test]
fn a_save_that_exists_but_cannot_be_read_is_an_error_and_stays_in_place() {
    let path = empty_folder("night_watch_unreadable_test").join("night_watch_save.json");
    std::fs::create_dir_all(&path).unwrap();
    assert!(load(&path).is_err());
    assert!(path.is_dir());
    assert!(!path.with_extension("json.bad").exists());
}

#[test]
fn a_damaged_save_that_cannot_be_set_aside_is_an_error() {
    let path = empty_folder("night_watch_stuck_test").join("night_watch_save.json");
    std::fs::write(&path, "{oops").unwrap();
    std::fs::create_dir_all(path.with_extension("json.bad").join("full")).unwrap();
    assert!(load(&path).is_err());
    assert_eq!(std::fs::read_to_string(&path).unwrap(), "{oops");
}

#[test]
fn another_instance_holding_the_plain_temp_name_does_not_block_a_save() {
    let path = empty_folder("night_watch_temp_name_test").join("night_watch_save.json");
    std::fs::create_dir_all(path.with_extension("json.tmp")).unwrap();
    store(&path, &SaveData::default()).unwrap();
    assert_eq!(load(&path).unwrap(), SaveData::default());
}

#[test]
fn a_failed_save_leaves_no_temp_file_behind() {
    let dir = empty_folder("night_watch_leftover_test");
    let path = dir.join("night_watch_save.json");
    std::fs::create_dir_all(path.join("full")).unwrap();
    assert!(store(&path, &SaveData::default()).is_err());
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
}

#[test]
fn a_missing_save_is_a_fresh_start() {
    let missing = Path::new("no/such/save.json");
    assert_eq!(load(missing).unwrap(), SaveData::default());
}

#[test]
fn a_save_that_cannot_be_written_is_an_error_not_a_crash() {
    let file = std::env::temp_dir().join("night_watch_not_a_folder");
    std::fs::write(&file, "x").unwrap();
    assert!(store(&file.join("save.json"), &SaveData::default()).is_err());
}

#[test]
fn nonsense_numbers_in_a_save_are_treated_as_damage() {
    let dir = std::env::temp_dir().join("night_watch_nonsense_test");
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("night_watch_save.json");
    let text = r#"{"gold":1,"best_kills":2,"best_seconds":-5.0,"runs":1}"#;
    std::fs::write(&path, text).unwrap();
    assert_eq!(load(&path).unwrap(), SaveData::default());
}
