use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{self, ErrorKind, Write},
    path::{Path, PathBuf},
    process,
    sync::atomic::{AtomicU32, Ordering},
};

const FILE_NAME: &str = "night_watch_save.json";

#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct SaveData {
    pub gold: u64,
    pub best_kills: u32,
    pub best_seconds: f32,
    pub runs: u32,
}

impl SaveData {
    pub fn record(&mut self, gold: u64, kills: u32, seconds: f32) {
        self.gold = self.gold.saturating_add(gold);
        self.best_kills = self.best_kills.max(kills);
        self.best_seconds = self.best_seconds.max(seconds);
        self.runs = self.runs.saturating_add(1);
    }
}

pub fn load(path: &Path) -> io::Result<SaveData> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(SaveData::default()),
        Err(error) => return Err(error),
    };
    match serde_json::from_slice::<SaveData>(&bytes) {
        Ok(save) if save.best_seconds.is_finite() && save.best_seconds >= 0.0 => Ok(save),
        _ => {
            let kept = path.with_extension("json.bad");
            fs::rename(path, &kept)?;
            eprintln!("the save file is damaged; it is kept as {}", kept.display());
            Ok(SaveData::default())
        }
    }
}

pub fn store(path: &Path, save: &SaveData) -> io::Result<()> {
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)?;
    }
    let partial = partial_path(path);
    let written = write_synced(&partial, save).and_then(|()| fs::rename(&partial, path));
    if written.is_err() {
        let _ = fs::remove_file(&partial);
    }
    written
}

fn partial_path(path: &Path) -> PathBuf {
    static STORES: AtomicU32 = AtomicU32::new(0);
    let store = STORES.fetch_add(1, Ordering::Relaxed);
    path.with_extension(format!("json.{}.{store}.tmp", process::id()))
}

fn write_synced(path: &Path, save: &SaveData) -> io::Result<()> {
    let mut file = fs::File::create(path)?;
    file.write_all(&serde_json::to_vec_pretty(save)?)?;
    file.sync_all()
}

pub fn save_path(env: impl Fn(&str) -> Option<String>, exe_folder: &Path) -> PathBuf {
    let absolute = |name| {
        env(name)
            .map(PathBuf::from)
            .filter(|path| path.is_absolute())
    };
    absolute("APPDATA")
        .or_else(|| absolute("XDG_DATA_HOME"))
        .or_else(|| absolute("HOME").map(|home| home.join(".local").join("share")))
        .map_or_else(|| exe_folder.to_path_buf(), |base| base.join("NightWatch"))
        .join(FILE_NAME)
}
