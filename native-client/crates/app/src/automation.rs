use crate::{
    Args,
    game::{Action, Phase, Session},
    gpu::Gpu,
};
use bevy::{
    prelude::*,
    render::view::screenshot::{Screenshot, save_to_disk},
};
use night_watch_sim::{
    arsenal::Slot,
    bench::{
        BENCH_COUNTS, BenchRun, FrameStats, MEASURE_SECONDS, StageResult, WARMUP_SECONDS, table,
    },
    combat::AimMode,
    crowd::{Enemy, EnemyKind},
    math::Vec2 as Flat,
    progression::Upgrade,
    run::OfferSource,
};
use std::{fmt::Write, path::Path};

const SMOKE_SECONDS: f32 = 3.0;
const BEFORE_FIRST_EVENT: f32 = 44.96;
const BEHIND_THE_FLATS: Flat = Flat::new(-13.8, -17.3);
const LONGEST_COUNTED_FRAME: f32 = 0.05;
const SMOKE_ENEMIES: usize = 400;

enum Step {
    Do(Action),
    Crowd(Option<usize>),
    LevelUp,
    AccessCard,
    SkipToEvent,
    HideHeroNearElite,
    Die,
    Screen(&'static str, fn(&Session) -> bool),
}

const TOUR: [(f32, Step); 26] = [
    (0.40, Step::Screen("menu", menu_is_open)),
    (0.50, Step::Do(Action::Play)),
    (0.55, Step::Crowd(Some(SMOKE_ENEMIES))),
    (0.95, Step::Screen("fight", crowd_is_fighting)),
    (1.05, Step::Crowd(None)),
    (1.10, Step::Do(Action::ToggleAim)),
    (1.15, Step::LevelUp),
    (1.35, Step::Screen("cards", cards_are_offered)),
    (1.45, Step::Do(Action::ChooseCard(0))),
    (1.50, Step::Do(Action::TogglePause)),
    (
        1.60,
        Step::Screen("paused", card_was_taken_and_run_is_paused),
    ),
    (1.65, Step::Do(Action::TogglePause)),
    (1.70, Step::Screen("resumed", run_is_resumed)),
    (1.75, Step::SkipToEvent),
    (1.95, Step::Screen("event", event_is_marked)),
    (2.00, Step::HideHeroNearElite),
    (
        2.15,
        Step::Screen("hidden", hero_is_hidden_and_the_slam_is_marked),
    ),
    (2.20, Step::AccessCard),
    (2.35, Step::Screen("evolution", evolution_is_offered)),
    (2.40, Step::Do(Action::ChooseCard(0))),
    (2.45, Step::Die),
    (2.60, Step::Screen("over", run_is_over)),
    (2.65, Step::Do(Action::ToMenu)),
    (2.68, Step::Do(Action::NextMap)),
    (2.70, Step::Do(Action::Play)),
    (2.90, Step::Screen("camp", camp_is_open)),
];

fn menu_is_open(session: &Session) -> bool {
    session.phase == Phase::Menu
}

fn crowd_is_fighting(session: &Session) -> bool {
    let run = &session.run;
    session.phase == Phase::Playing && run.seconds > 0.0 && run.crowd.enemies.len() == SMOKE_ENEMIES
}

fn cards_are_offered(session: &Session) -> bool {
    let run = &session.run;
    session.phase == Phase::Playing
        && run.stress().is_none()
        && run.aim_mode == AimMode::Cursor
        && run.level == 2
        && run.cards().is_some()
}

fn card_was_taken_and_run_is_paused(session: &Session) -> bool {
    session.phase == Phase::Paused && session.run.level == 2 && session.run.offer.is_none()
}

fn run_is_resumed(session: &Session) -> bool {
    session.phase == Phase::Playing
}

fn event_is_marked(session: &Session) -> bool {
    session.run.event().is_some()
}

fn hero_is_hidden_and_the_slam_is_marked(session: &Session) -> bool {
    crate::view::hero_is_hidden(&session.run) && !session.run.slams.is_empty()
}

fn evolution_is_offered(session: &Session) -> bool {
    let offered = session.run.offer.map(|cards| cards[0]);
    session.run.offer_source == OfferSource::Access
        && offered == Some(Upgrade::Evolve(Slot::Signature))
}

fn camp_is_open(session: &Session) -> bool {
    session.phase == Phase::Playing && session.run.ground.map.id == "camp"
}

fn run_is_over(session: &Session) -> bool {
    session.phase == Phase::Over && session.run.is_over()
}

#[derive(Default)]
pub struct Tour {
    seconds: f32,
    frames: u32,
    next: usize,
    missed: Vec<&'static str>,
}

pub struct Bench {
    run: BenchRun,
    results: Vec<StageResult>,
    field_builds: Vec<u32>,
}

impl Default for Bench {
    fn default() -> Self {
        Self {
            run: BenchRun::new(&BENCH_COUNTS, WARMUP_SECONDS, MEASURE_SECONDS),
            results: Vec::new(),
            field_builds: Vec::new(),
        }
    }
}

pub fn smoke(
    mut commands: Commands,
    time: Res<Time<Real>>,
    args: Res<Args>,
    gpu: Res<Gpu>,
    mut session: ResMut<Session>,
    mut exit: MessageWriter<AppExit>,
    mut tour: Local<Tour>,
) {
    let pictures = args.0.screenshots.as_deref();
    if !tour.advance(time.delta_secs(), &mut session, &mut commands, pictures) {
        return;
    }
    let report = format!(
        "{} | {} frames in {:.2} s",
        gpu.summary, tour.frames, tour.seconds
    );
    if tour.missed.is_empty() {
        println!("smoke: OK | {report}");
        exit.write(AppExit::Success);
    } else {
        eprintln!("smoke: FAILED at {} | {report}", tour.missed.join(", "));
        exit.write(AppExit::error());
    }
}

pub fn bench(
    time: Res<Time<Real>>,
    gpu: Res<Gpu>,
    mut session: ResMut<Session>,
    mut exit: MessageWriter<AppExit>,
    mut bench: Local<Bench>,
) {
    if bench.advance(time.delta_secs_f64(), &mut session) {
        let map = &session.run.ground.map;
        let mut report = format!(
            "bench: {}\nmap: {} | {} solid props | the hero walks the whole time\n",
            gpu.summary,
            map.name,
            map.solids().count()
        );
        let _ = writeln!(
            report,
            "flowfield rebuilds per stage: {:?}\n",
            bench.field_builds
        );
        println!("{report}{}", table(&bench.results));
        exit.write(AppExit::Success);
    }
}

impl Tour {
    fn advance(
        &mut self,
        dt: f32,
        session: &mut Session,
        commands: &mut Commands,
        pictures: Option<&str>,
    ) -> bool {
        self.seconds += dt.min(LONGEST_COUNTED_FRAME);
        self.frames += 1;
        while let Some((_, step)) = TOUR.get(self.next).filter(|(at, _)| *at <= self.seconds) {
            self.next += 1;
            match step {
                Step::Do(action) => session.apply(*action),
                Step::Crowd(count) => session.run.set_stress(*count),
                Step::LevelUp => {
                    let at = session.run.player;
                    session.run.drop_orb(at, 5);
                }
                Step::AccessCard => {
                    let run = &mut session.run;
                    while !run
                        .build
                        .ready_evolutions(&run.hero)
                        .contains(&Slot::Signature)
                    {
                        run.build.apply(Upgrade::Weapon);
                        run.build.apply(Upgrade::Area);
                    }
                    let at = run.player;
                    run.access_cards.push(at);
                }
                Step::SkipToEvent => session.run.seconds = BEFORE_FIRST_EVENT,
                Step::HideHeroNearElite => {
                    let run = &mut session.run;
                    run.player = BEHIND_THE_FLATS;
                    let beside = run.player + Flat::X * 1.7;
                    run.crowd
                        .enemies
                        .push(Enemy::new(EnemyKind::Elite, beside, 1.0));
                }
                Step::Die => session.run.hp = 0.0,
                Step::Screen(name, reached) => {
                    if !reached(session) {
                        self.missed.push(name);
                    }
                    if let Some(folder) = pictures {
                        if let Err(error) = std::fs::create_dir_all(folder) {
                            warn!("the folder {folder} was not made: {error}");
                        }
                        commands
                            .spawn(Screenshot::primary_window())
                            .observe(save_to_disk(Path::new(folder).join(format!("{name}.png"))));
                    }
                }
            }
        }
        self.seconds >= SMOKE_SECONDS && self.next == TOUR.len()
    }
}

impl Bench {
    fn advance(&mut self, frame_seconds: f64, session: &mut Session) -> bool {
        if let Some(samples) = self.run.record(frame_seconds)
            && let Some(stats) = FrameStats::from_frames(&samples.frame_ms)
        {
            self.field_builds.push(session.run.ground.builds());
            self.results.push(StageResult {
                enemies: samples.count,
                stats,
            });
        }
        let wanted = self.run.current_count();
        if let Some(count) = wanted
            && session.run.stress() != wanted
        {
            session.start_bench_stage(count);
        }
        wanted.is_none()
    }
}
