use crate::{Args, gpu::Gpu, view::FocusPoint};
use bevy::{
    prelude::*,
    window::{CursorOptions, PrimaryWindow},
};
use night_watch_sim::{
    combat::{AimMode, ground_point},
    gpu::{Limits, next_stress},
    hero::{Hero, load_roster},
    map::{GameMap, load_maps},
    math::Vec2 as Flat,
    run::{Input, Run},
    save::{self, SaveData},
};
use std::{
    path::{Path, PathBuf},
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

const BENCH_SEED: u64 = 1;
const PATROL_TURN: f32 = 0.35;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Phase {
    Menu,
    Playing,
    Paused,
    Over,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Action {
    PickHero(usize),
    PickMap(usize),
    NextMap,
    Play,
    ChooseCard(usize),
    TogglePause,
    ToMenu,
    ToggleAim,
    ToggleStress,
}

#[derive(Resource)]
pub struct Session {
    pub phase: Phase,
    pub roster: Vec<Hero>,
    pub picked: usize,
    pub maps: Vec<Arc<GameMap>>,
    pub picked_map: usize,
    pub run: Run,
    pub records: SaveData,
    pub cursor: Option<Flat>,
    limits: Limits,
    save_path: PathBuf,
    keeps_records: bool,
    recorded: bool,
}

impl Session {
    pub fn allows(&self, action: Action) -> bool {
        let fighting = self.phase == Phase::Playing;
        let choosing = self.run.offer.is_some();
        match action {
            Action::PickHero(index) => self.phase == Phase::Menu && index < self.roster.len(),
            Action::PickMap(index) => self.phase == Phase::Menu && index < self.maps.len(),
            Action::NextMap => self.phase == Phase::Menu,
            Action::Play => matches!(self.phase, Phase::Menu | Phase::Over),
            Action::ChooseCard(_) => fighting && choosing,
            Action::TogglePause => matches!(self.phase, Phase::Playing | Phase::Paused),
            Action::ToMenu => matches!(self.phase, Phase::Paused | Phase::Over),
            Action::ToggleAim | Action::ToggleStress => fighting && !choosing,
        }
    }

    pub fn apply(&mut self, action: Action) {
        if !self.allows(action) {
            return;
        }
        match action {
            Action::PickHero(index) => {
                self.picked = index;
                self.reset_run();
            }
            Action::PickMap(index) => {
                self.picked_map = index;
                self.reset_run();
            }
            Action::NextMap => {
                self.picked_map = (self.picked_map + 1) % self.maps.len();
                self.reset_run();
            }
            Action::Play => {
                self.reset_run();
                self.phase = Phase::Playing;
            }
            Action::ChooseCard(index) => {
                self.run.choose(index);
            }
            Action::TogglePause => {
                self.phase = if self.phase == Phase::Paused {
                    Phase::Playing
                } else {
                    Phase::Paused
                };
            }
            Action::ToMenu => {
                self.record_run();
                self.reset_run();
                self.phase = Phase::Menu;
            }
            Action::ToggleAim => self.run.aim_mode = self.run.aim_mode.toggled(),
            Action::ToggleStress => {
                let next = next_stress(self.run.stress(), &self.limits);
                self.run.set_stress(next);
            }
        }
    }

    pub fn start_bench_stage(&mut self, count: usize) {
        self.run.start_stage(count, BENCH_SEED);
        self.phase = Phase::Playing;
        self.recorded = false;
    }

    fn reset_run(&mut self) {
        let aim_mode = self.run.aim_mode;
        let hero = self.roster[self.picked].clone();
        let map = self.maps[self.picked_map].clone();
        self.run = Run::on_map(hero, self.limits, seed(), map);
        self.run.aim_mode = aim_mode;
        self.recorded = false;
    }

    fn record_run(&mut self) {
        let run = &self.run;
        if !self.keeps_records || self.recorded || run.seconds == 0.0 || !run.counts_for_records() {
            return;
        }
        self.recorded = true;
        self.records.record(run.gold, run.kills, run.seconds);
        if let Err(error) = save::store(&self.save_path, &self.records) {
            warn!(
                "the save file {} was not written: {error}",
                self.save_path.display()
            );
        }
    }
}

fn seed() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(1, |elapsed| elapsed.as_nanos() as u64)
}

fn exe_folder() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(PathBuf::from))
        .unwrap_or_default()
}

fn data_paths(folder: &Path, file: &str) -> Vec<PathBuf> {
    let exe_folder = exe_folder();
    let mut paths = vec![exe_folder.join(file)];
    let working_folder = std::env::current_dir().unwrap_or_default();
    for start in [&working_folder, &exe_folder] {
        paths.extend(
            start
                .ancestors()
                .map(|parent| parent.join(folder).join(file)),
        );
    }
    paths
}

pub fn start(mut commands: Commands, args: Res<Args>, gpu: Res<Gpu>) {
    let (roster, source) = load_roster(&data_paths(Path::new("characters"), "heroes.json"));
    info!("heroes: {source:?}");
    let map_folder = Path::new("game").join("shared").join("data");
    let (maps, source) = load_maps(&data_paths(&map_folder, "maps.json"));
    info!("maps: {source:?}");
    let maps: Vec<Arc<GameMap>> = maps.into_iter().map(Arc::new).collect();
    let picked_map = args
        .0
        .map
        .as_ref()
        .and_then(|id| maps.iter().position(|map| &map.id == id))
        .unwrap_or(0);
    let picked = args
        .0
        .hero
        .as_ref()
        .and_then(|id| roster.iter().position(|hero| &hero.id == id))
        .unwrap_or(0);
    let automated = args.0.automated();
    let save_path = save::save_path(|name| std::env::var(name).ok(), &exe_folder());
    let limits = gpu.quality.limits;
    let (records, keeps_records) = if automated {
        (SaveData::default(), false)
    } else {
        match save::load(&save_path) {
            Ok(records) => (records, true),
            Err(error) => {
                warn!(
                    "the save file {} was not read, so this session does not save records: {error}",
                    save_path.display()
                );
                (SaveData::default(), false)
            }
        }
    };
    let mut session = Session {
        phase: Phase::Menu,
        run: Run::on_map(
            roster[picked].clone(),
            limits,
            seed(),
            maps[picked_map].clone(),
        ),
        roster,
        picked,
        maps,
        picked_map,
        records,
        cursor: None,
        limits,
        save_path,
        keeps_records,
        recorded: false,
    };
    if args.0.hero.is_some() && !automated {
        session.apply(Action::Play);
    }
    commands.insert_resource(session);
}

pub fn control(
    keys: Res<ButtonInput<KeyCode>>,
    mouse: Res<ButtonInput<MouseButton>>,
    window: Single<&Window, With<PrimaryWindow>>,
    buttons: Query<(&crate::ui::Press, &ComputedNode, &UiGlobalTransform)>,
    mut session: ResMut<Session>,
) {
    let digit = [
        KeyCode::Digit1,
        KeyCode::Digit2,
        KeyCode::Digit3,
        KeyCode::Digit4,
        KeyCode::Digit5,
        KeyCode::Digit6,
        KeyCode::Digit7,
        KeyCode::Digit8,
        KeyCode::Digit9,
        KeyCode::Digit0,
    ]
    .into_iter()
    .position(|key| keys.just_pressed(key));
    if let Some(index) = digit {
        let pick = if session.phase == Phase::Menu {
            Action::PickHero(index)
        } else {
            Action::ChooseCard(index)
        };
        if session.allows(pick) {
            session.apply(pick);
            return;
        }
    }
    for (key, action) in [
        (KeyCode::Tab, Action::NextMap),
        (KeyCode::Enter, Action::Play),
        (KeyCode::Escape, Action::TogglePause),
        (KeyCode::KeyM, Action::ToMenu),
        (KeyCode::KeyC, Action::ToggleAim),
        (KeyCode::F2, Action::ToggleStress),
    ] {
        if keys.just_pressed(key) {
            session.apply(action);
        }
    }
    if !mouse.just_pressed(MouseButton::Left) {
        return;
    }
    let clicked = window.physical_cursor_position().and_then(|cursor| {
        buttons
            .iter()
            .find(|(press, node, place)| {
                session.allows(press.0) && node.contains_point(**place, cursor)
            })
            .map(|(press, ..)| press.0)
    });
    if let Some(action) = clicked {
        session.apply(action);
    }
}

fn held(keys: &ButtonInput<KeyCode>, either: [KeyCode; 2]) -> f32 {
    f32::from(u8::from(keys.any_pressed(either)))
}

pub fn simulate(
    time: Res<Time>,
    args: Res<Args>,
    keys: Res<ButtonInput<KeyCode>>,
    focus: Res<FocusPoint>,
    window: Single<(&Window, &mut CursorOptions), With<PrimaryWindow>>,
    camera: Single<(&Camera, &GlobalTransform)>,
    mut session: ResMut<Session>,
) {
    let (window, mut cursor_options) = window.into_inner();
    let (camera, camera_place) = *camera;
    let live = !args.0.automated();
    let aim_offset = window
        .cursor_position()
        .filter(|_| live)
        .and_then(|cursor| camera.viewport_to_world(camera_place, cursor).ok())
        .and_then(|ray| ground_point(ray.origin.to_array(), ray.direction.to_array()))
        .map(|point| point - focus.0);

    if session.phase == Phase::Playing {
        let controls = Input {
            movement: Flat::new(
                held(&keys, [KeyCode::KeyD, KeyCode::ArrowRight])
                    - held(&keys, [KeyCode::KeyA, KeyCode::ArrowLeft]),
                held(&keys, [KeyCode::KeyS, KeyCode::ArrowDown])
                    - held(&keys, [KeyCode::KeyW, KeyCode::ArrowUp]),
            ),
            dash: keys.just_pressed(KeyCode::Space),
            aim_offset,
        };
        let input = if live {
            controls
        } else if args.0.bench {
            Input {
                movement: Flat::from_angle(session.run.seconds * PATROL_TURN),
                ..Input::default()
            }
        } else {
            Input::default()
        };
        session.run.step(time.delta_secs(), &input);
        if session.run.is_over() {
            session.record_run();
            session.phase = Phase::Over;
        }
    }
    session.cursor = aim_offset.map(|offset| session.run.player + offset);

    let reticle_replaces_cursor = session.phase == Phase::Playing
        && session.run.offer.is_none()
        && session.run.aim_mode == AimMode::Cursor;
    if cursor_options.visible == reticle_replaces_cursor {
        cursor_options.visible = !reticle_replaces_cursor;
    }
}

pub fn save_on_exit(mut exits: MessageReader<AppExit>, mut session: ResMut<Session>) {
    if exits.read().next().is_some() {
        session.record_run();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use night_watch_sim::{
        gpu::{GpuClass, quality},
        hero::{EMBEDDED, parse_roster},
        map::{EMBEDDED_MAPS, parse_maps},
    };

    #[test]
    fn a_bench_stage_restarts_the_run_that_is_already_playing() {
        let roster = parse_roster(EMBEDDED).unwrap();
        let limits = quality(GpuClass::Integrated, false).limits;
        let maps = parse_maps(EMBEDDED_MAPS).unwrap();
        let maps: Vec<Arc<GameMap>> = maps.into_iter().map(Arc::new).collect();
        let mut session = Session {
            phase: Phase::Menu,
            run: Run::on_map(roster[0].clone(), limits, 1, maps[0].clone()),
            roster,
            picked: 0,
            maps,
            picked_map: 0,
            records: SaveData::default(),
            cursor: None,
            limits,
            save_path: PathBuf::new(),
            keeps_records: false,
            recorded: false,
        };
        for count in [400, 1000] {
            session.start_bench_stage(count);
            assert_eq!(session.phase, Phase::Playing);
            assert_eq!(session.run.seconds, 0.0);
            assert_eq!(session.run.stress(), Some(count));
            assert_eq!(session.run.crowd.enemies.len(), count);
            assert_eq!(session.run.ground.map.id, "city");
            session.run.seconds = 31.0;
        }
    }
}
