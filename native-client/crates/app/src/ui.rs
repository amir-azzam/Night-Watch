use crate::{
    game::{Action, Phase, Session},
    gpu::Gpu,
    view::hero_color,
};
use bevy::prelude::*;
use night_watch_sim::{
    events::{EventKind, HOLD_SECONDS, HUNT_LIMIT},
    gear::{ItemSet, SET_NEED},
    hero::Hero,
    map::GameMap,
    progression::xp_to_next,
    run::{OfferSource, Run},
};

const INK: Color = Color::srgb(0.93, 0.95, 0.98);
const SOFT: Color = Color::srgb(0.62, 0.68, 0.78);
const PANEL: Color = Color::srgba(0.03, 0.04, 0.07, 0.88);
const RAISED: Color = Color::srgb(0.09, 0.11, 0.16);
const LINE: Color = Color::srgb(0.22, 0.27, 0.36);
const HEALTH: Color = Color::srgb(0.30, 0.85, 0.45);
const XP: Color = Color::srgb(0.15, 0.95, 0.75);
const ACCENT: Color = Color::srgb(1.0, 0.88, 0.35);
const EVENT: Color = Color::srgb(1.0, 0.85, 0.25);
const EVOLVE: Color = Color::srgb(1.0, 0.55, 0.9);
const HERO_COLUMNS: usize = 5;
const DESIGN_SIZE: Vec2 = Vec2::new(1280.0, 720.0);
const METER_SECONDS: f32 = 0.5;

#[derive(SystemSet, Debug, Clone, PartialEq, Eq, Hash)]
pub struct UiSystems;

#[derive(Component)]
pub struct Press(pub Action);

#[derive(Component, Clone, Copy, PartialEq)]
enum Panel {
    Menu,
    Hud,
    Cards,
    Paused,
    Over,
}

#[derive(Component, Clone, Copy)]
enum Field {
    Records,
    Health,
    Level,
    Clock,
    Tally,
    Aim,
    Frames,
    CardTag(usize),
    CardLine(usize),
    CardChange(usize),
    CardSets(usize),
    BadgeIcon(usize),
    BadgeText(usize),
    OfferTitle,
    Event,
    Loadout,
    Result,
}

#[derive(Component, Clone, Copy)]
enum Bar {
    Health,
    Xp,
    Dash,
    Event,
}

#[derive(Component)]
struct EventPanel;

#[derive(Component)]
struct BadgeRow(usize);

#[derive(Component)]
struct BadgeTile(usize);

#[derive(Component)]
struct SetPip(ItemSet, usize);

#[derive(Component)]
struct SetName(ItemSet);

#[derive(Component)]
struct HurtEdge;

#[derive(Resource, Default)]
struct Meter {
    seconds: f32,
    frames: u32,
    text: String,
}

pub fn add_systems(app: &mut App) {
    app.init_resource::<Meter>().add_systems(
        Update,
        (
            fit_to_window,
            measure_frames,
            show_panels,
            write_fields,
            fill_bars,
            tint_buttons,
            show_event,
            light_set_rail,
            show_badges,
            flash_hurt_edge,
        )
            .chain()
            .in_set(UiSystems),
    );
}

fn label(text: impl Into<String>, size: f32, color: Color) -> impl Bundle {
    (
        Text::new(text),
        TextFont::from_font_size(size),
        TextColor(color),
    )
}

fn column(gap: f32) -> Node {
    Node {
        flex_direction: FlexDirection::Column,
        row_gap: px(gap),
        ..default()
    }
}

fn overlay(panel: Panel, shade: Color) -> impl Bundle {
    (
        panel,
        Node {
            position_type: PositionType::Absolute,
            width: percent(100),
            height: percent(100),
            flex_direction: FlexDirection::Column,
            align_items: AlignItems::Center,
            justify_content: JustifyContent::Center,
            row_gap: px(18),
            display: Display::None,
            ..default()
        },
        BackgroundColor(shade),
    )
}

fn button(action: Action, text: &str) -> impl Bundle {
    (
        Press(action),
        Node {
            padding: UiRect::axes(px(34), px(12)),
            border: UiRect::all(px(2)),
            ..default()
        },
        BackgroundColor(RAISED),
        BorderColor::all(LINE),
        children![label(text, 22.0, INK)],
    )
}

fn card(action: Action, width: f32) -> impl Bundle {
    (
        Press(action),
        Node {
            width: px(width),
            padding: UiRect::all(px(14)),
            border: UiRect::all(px(2)),
            ..column(7.0)
        },
        BackgroundColor(RAISED),
        BorderColor::all(LINE),
    )
}

fn bar(kind: Bar, height: f32, color: Color) -> impl Bundle {
    (
        Node {
            width: px(260),
            height: px(height),
            ..default()
        },
        BackgroundColor(RAISED),
        children![(
            kind,
            Node {
                width: percent(100),
                height: percent(100),
                ..default()
            },
            BackgroundColor(color),
        )],
    )
}

fn corner(node: Node) -> impl Bundle {
    (
        Node {
            position_type: PositionType::Absolute,
            padding: UiRect::all(px(12)),
            ..node
        },
        BackgroundColor(PANEL),
    )
}

fn map_button(index: usize, map: &GameMap) -> impl Bundle {
    (
        Press(Action::PickMap(index)),
        Node {
            padding: UiRect::axes(px(20), px(7)),
            border: UiRect::all(px(2)),
            ..default()
        },
        BackgroundColor(RAISED),
        BorderColor::all(LINE),
        children![label(map.name.clone(), 16.0, INK)],
    )
}

fn hero_card(index: usize, hero: &Hero) -> impl Bundle {
    let level = hero.levels[0];
    let stats = format!(
        "HP {:.0}   Armor {:.0}\nSpeed {:.2} m/s",
        hero.max_hp, hero.armor, hero.move_speed
    );
    let weapon = format!(
        "{}\n{} x {:.0} every {:.2}s",
        hero.weapon_name, level.count, level.damage, level.cooldown
    );
    (
        card(Action::PickHero(index), 236.0),
        Children::spawn((
            Spawn(label(
                format!("{}  {}", (index + 1) % 10, hero.name),
                21.0,
                hero_color(&hero.id),
            )),
            Spawn(label(hero.tagline.clone(), 12.0, SOFT)),
            Spawn(label(stats, 13.0, INK)),
            Spawn(label(weapon, 12.0, ACCENT)),
        )),
    )
}

pub fn setup(mut commands: Commands, session: Res<Session>, gpu: Res<Gpu>) {
    commands.spawn((
        HurtEdge,
        Node {
            position_type: PositionType::Absolute,
            width: percent(100),
            height: percent(100),
            border: UiRect::all(px(14)),
            ..default()
        },
        BorderColor::all(Color::NONE),
    ));
    spawn_hud(&mut commands, &gpu);

    commands
        .spawn(overlay(Panel::Menu, Color::srgba(0.01, 0.015, 0.03, 0.82)))
        .with_children(|menu| {
            menu.spawn(label("NIGHT WATCH", 40.0, INK));
            menu.spawn(label("Pick a hero and a map", 17.0, SOFT));
            for (row, heroes) in session.roster.chunks(HERO_COLUMNS).enumerate() {
                menu.spawn(Node {
                    column_gap: px(10),
                    ..default()
                })
                .with_children(|cards| {
                    for (column, hero) in heroes.iter().enumerate() {
                        cards.spawn(hero_card(row * HERO_COLUMNS + column, hero));
                    }
                });
            }
            menu.spawn(Node {
                column_gap: px(12),
                ..default()
            })
            .with_children(|row| {
                for (index, map) in session.maps.iter().enumerate() {
                    row.spawn(map_button(index, map));
                }
            });
            menu.spawn(button(Action::Play, "PLAY  (Enter)"));
            menu.spawn((Field::Records, label("", 16.0, ACCENT)));
            menu.spawn(label(
                "WASD move   Space dash   C aim mode   Tab next map   Esc pause   F2 stress test",
                15.0,
                SOFT,
            ));
        });

    commands
        .spawn(overlay(Panel::Cards, Color::srgba(0.01, 0.015, 0.03, 0.80)))
        .with_children(|cards| {
            cards.spawn((Field::OfferTitle, label("", 40.0, XP)));
            cards.spawn(label("Press 1, 2 or 3, or click a card", 17.0, SOFT));
            cards
                .spawn(Node {
                    column_gap: px(18),
                    ..default()
                })
                .with_children(|row| {
                    for index in 0..3 {
                        row.spawn(card(Action::ChooseCard(index), 340.0))
                            .with_children(|text| {
                                text.spawn(label((index + 1).to_string(), 18.0, SOFT));
                                text.spawn((Field::CardTag(index), label("", 24.0, XP)));
                                text.spawn((Field::CardLine(index), label("", 16.0, INK)));
                                text.spawn((Field::CardChange(index), label("", 16.0, ACCENT)));
                                text.spawn((Field::CardSets(index), label("", 14.0, HEALTH)));
                                text.spawn((
                                    BadgeRow(index),
                                    Node {
                                        column_gap: px(8),
                                        align_items: AlignItems::Center,
                                        ..default()
                                    },
                                ))
                                .with_children(|badge| {
                                    badge
                                        .spawn((
                                            BadgeTile(index),
                                            Node {
                                                min_width: px(42),
                                                height: px(30),
                                                justify_content: JustifyContent::Center,
                                                align_items: AlignItems::Center,
                                                border: UiRect::all(px(2)),
                                                ..default()
                                            },
                                            BackgroundColor(RAISED),
                                            BorderColor::all(EVOLVE),
                                        ))
                                        .with_children(|tile| {
                                            tile.spawn((
                                                Field::BadgeIcon(index),
                                                label("", 14.0, INK),
                                            ));
                                        });
                                    badge.spawn((
                                        Field::BadgeText(index),
                                        label("", 13.0, EVOLVE),
                                        Node {
                                            max_width: px(240),
                                            ..default()
                                        },
                                    ));
                                });
                            });
                    }
                });
        });

    commands
        .spawn(overlay(
            Panel::Paused,
            Color::srgba(0.01, 0.015, 0.03, 0.80),
        ))
        .with_children(|pause| {
            pause.spawn(label("PAUSED", 44.0, INK));
            pause.spawn(button(Action::TogglePause, "RESUME  (Esc)"));
            pause.spawn(button(Action::ToMenu, "END RUN  (M)"));
        });

    commands
        .spawn(overlay(Panel::Over, Color::srgba(0.01, 0.015, 0.03, 0.82)))
        .with_children(|over| {
            over.spawn(label("THE NIGHT WON", 44.0, INK));
            over.spawn((Field::Result, label("", 20.0, ACCENT)));
            over.spawn(button(Action::Play, "PLAY AGAIN  (Enter)"));
            over.spawn(button(Action::ToMenu, "PICK A HERO  (M)"));
        });
}

fn spawn_hud(commands: &mut Commands, gpu: &Gpu) {
    commands
        .spawn((
            Panel::Hud,
            Node {
                position_type: PositionType::Absolute,
                width: percent(100),
                height: percent(100),
                display: Display::None,
                ..default()
            },
        ))
        .with_children(|hud| {
            hud.spawn(corner(Node {
                left: px(14),
                top: px(14),
                ..column(6.0)
            }))
            .with_children(|vitals| {
                vitals.spawn((Field::Health, label("", 16.0, INK)));
                vitals.spawn(bar(Bar::Health, 16.0, HEALTH));
                vitals.spawn((Field::Level, label("", 14.0, SOFT)));
                vitals.spawn(bar(Bar::Xp, 8.0, XP));
                vitals.spawn(label("Dash", 14.0, SOFT));
                vitals.spawn(bar(Bar::Dash, 6.0, ACCENT));
            });
            hud.spawn(Node {
                position_type: PositionType::Absolute,
                width: percent(100),
                top: px(14),
                align_items: AlignItems::Center,
                ..column(6.0)
            })
            .with_children(|top| {
                top.spawn((Field::Clock, label("", 34.0, INK)));
                top.spawn((
                    EventPanel,
                    Node {
                        padding: UiRect::axes(px(14), px(8)),
                        align_items: AlignItems::Center,
                        display: Display::None,
                        ..column(6.0)
                    },
                    BackgroundColor(PANEL),
                ))
                .with_children(|event| {
                    event.spawn((Field::Event, label("", 18.0, EVENT)));
                    event.spawn(bar(Bar::Event, 8.0, EVENT));
                });
            });
            spawn_set_rail(hud);
            hud.spawn(corner(Node {
                right: px(14),
                bottom: px(14),
                ..column(4.0)
            }))
            .with_children(|loadout| {
                loadout.spawn((Field::Loadout, label("", 14.0, INK)));
            });
            hud.spawn(corner(Node {
                right: px(14),
                top: px(14),
                ..column(6.0)
            }))
            .with_children(|tally| {
                tally.spawn((Field::Tally, label("", 16.0, INK)));
                tally.spawn((Field::Aim, label("", 16.0, ACCENT)));
            });
            hud.spawn(corner(Node {
                left: px(14),
                bottom: px(14),
                ..column(4.0)
            }))
            .with_children(|machine| {
                machine.spawn((Field::Frames, label("", 14.0, INK)));
                machine.spawn(label(gpu.summary.clone(), 13.0, SOFT));
            });
        });
}

fn spawn_set_rail(hud: &mut ChildSpawnerCommands) {
    hud.spawn(corner(Node {
        left: px(14),
        top: px(190),
        ..column(8.0)
    }))
    .with_children(|rail| {
        for set in ItemSet::ALL {
            rail.spawn(column(3.0)).with_children(|row| {
                row.spawn((SetName(set), label(set.name(), 12.0, SOFT)));
                row.spawn(Node {
                    column_gap: px(4),
                    ..default()
                })
                .with_children(|pips| {
                    for pip in 0..SET_NEED {
                        pips.spawn((
                            SetPip(set, pip),
                            Node {
                                width: px(20),
                                height: px(8),
                                border: UiRect::all(px(1)),
                                ..default()
                            },
                            BackgroundColor(RAISED),
                            BorderColor::all(LINE),
                        ));
                    }
                });
            });
        }
    });
}

fn light_set_rail(
    session: Res<Session>,
    mut pips: Query<(&SetPip, &mut BackgroundColor)>,
    mut names: Query<(&SetName, &mut TextColor)>,
) {
    let build = &session.run.build;
    let lit = |set| if build.has_set(set) { ACCENT } else { XP };
    for (SetPip(set, pip), mut color) in &mut pips {
        let wanted = if *pip < build.set_progress(*set) {
            lit(*set)
        } else {
            RAISED
        };
        color.set_if_neq(BackgroundColor(wanted));
    }
    for (SetName(set), mut color) in &mut names {
        let wanted = if build.set_progress(*set) > 0 {
            lit(*set)
        } else {
            SOFT
        };
        color.set_if_neq(TextColor(wanted));
    }
}

fn show_event(session: Res<Session>, panel: Single<&mut Node, With<EventPanel>>) {
    let visible = !event_text(&session.run).is_empty();
    let display = if visible {
        Display::Flex
    } else {
        Display::None
    };
    let mut node = panel.into_inner();
    if node.display != display {
        node.display = display;
    }
}

fn show_badges(
    session: Res<Session>,
    mut rows: Query<(&BadgeRow, &mut Node)>,
    mut tiles: Query<(&BadgeTile, &mut BackgroundColor)>,
) {
    let cards = session.run.cards();
    let badge = |index: usize| cards.as_ref().and_then(|cards| cards[index].badge.as_ref());
    for (row, mut node) in &mut rows {
        let display = if badge(row.0).is_some() {
            Display::Flex
        } else {
            Display::None
        };
        if node.display != display {
            node.display = display;
        }
    }
    for (tile, mut color) in &mut tiles {
        let owned = badge(tile.0).is_some_and(|badge| badge.owned);
        color.set_if_neq(BackgroundColor(if owned {
            Color::srgb(0.45, 0.12, 0.36)
        } else {
            RAISED
        }));
    }
}

fn event_text(run: &Run) -> String {
    let Some(event) = run.event() else {
        return run.notice().unwrap_or_default().to_string();
    };
    let distance = event.at.distance(run.player);
    match event.kind {
        EventKind::Hold => format!(
            "HOLD THE ZONE   {:.1} / {HOLD_SECONDS:.0} s   {:.0} s left   {distance:.0} m",
            event.held, event.left
        ),
        EventKind::Hunt => format!(
            "KILL THE MARKED ELITE   {:.0} s left   {distance:.0} m",
            event.left
        ),
    }
}

fn event_share(run: &Run) -> f32 {
    run.event().map_or(1.0, |event| match event.kind {
        EventKind::Hold => event.held / HOLD_SECONDS,
        EventKind::Hunt => event.left / HUNT_LIMIT,
    })
}

fn fit_to_window(window: Single<&Window>, mut scale: ResMut<UiScale>) {
    let fit = (window.width() / DESIGN_SIZE.x).min(window.height() / DESIGN_SIZE.y);
    let fit = fit.clamp(0.4, 2.0);
    if scale.0 != fit {
        scale.0 = fit;
    }
}

fn measure_frames(time: Res<Time<Real>>, mut meter: ResMut<Meter>) {
    meter.seconds += time.delta_secs();
    meter.frames += 1;
    if meter.seconds >= METER_SECONDS {
        let fps = meter.frames as f32 / meter.seconds;
        meter.text = format!("{fps:.0} FPS   {:.1} ms", 1000.0 / fps);
        meter.seconds = 0.0;
        meter.frames = 0;
    }
}

fn show_panels(session: Res<Session>, mut panels: Query<(&Panel, &mut Node)>) {
    for (panel, mut node) in &mut panels {
        let choosing = session.run.offer.is_some();
        let visible = match panel {
            Panel::Menu => session.phase == Phase::Menu,
            Panel::Hud => session.phase != Phase::Menu,
            Panel::Cards => session.phase == Phase::Playing && choosing,
            Panel::Paused => session.phase == Phase::Paused,
            Panel::Over => session.phase == Phase::Over,
        };
        let display = if visible {
            Display::Flex
        } else {
            Display::None
        };
        if node.display != display {
            node.display = display;
        }
    }
}

fn clock(seconds: f32) -> String {
    let whole = seconds as u32;
    format!("{:02}:{:02}", whole / 60, whole % 60)
}

fn write_fields(session: Res<Session>, meter: Res<Meter>, mut fields: Query<(&Field, &mut Text)>) {
    let run = &session.run;
    let records = &session.records;
    let cards = run.cards();
    for (field, mut text) in &mut fields {
        let offered = |index: usize| cards.as_ref().map(|cards| &cards[index]);
        let wanted = match *field {
            Field::Records => format!(
                "Gold {}   Best kills {}   Best time {}",
                records.gold,
                records.best_kills,
                clock(records.best_seconds)
            ),
            Field::Health => format!("{}   {:.0} / {:.0} HP", run.hero.name, run.hp, run.max_hp()),
            Field::Level => format!(
                "Level {}   {} / {} XP",
                run.level,
                run.xp,
                xp_to_next(run.level)
            ),
            Field::Clock => clock(run.seconds),
            Field::Tally => format!(
                "Kills    {}\nEnemies  {}\nGold     {}",
                run.kills,
                run.crowd.enemies.len(),
                run.gold
            ),
            Field::Aim => match run.stress() {
                Some(count) => format!("Aim {}\nSTRESS {count}", run.aim_mode.label()),
                None => format!("Aim {}", run.aim_mode.label()),
            },
            Field::Frames => meter.text.clone(),
            Field::CardTag(index) => {
                offered(index).map_or(String::new(), |card| card.tag.to_string())
            }
            Field::CardLine(index) => {
                offered(index).map_or(String::new(), |card| card.line.clone())
            }
            Field::CardChange(index) => {
                offered(index).map_or(String::new(), |card| card.change.replace(" -> ", "\n-> "))
            }
            Field::CardSets(index) => {
                offered(index).map_or(String::new(), |card| card.sets.join("\n"))
            }
            Field::BadgeIcon(index) => offered(index)
                .and_then(|card| card.badge.as_ref())
                .map_or(String::new(), |badge| badge.icon.to_string()),
            Field::BadgeText(index) => offered(index)
                .and_then(|card| card.badge.as_ref())
                .map_or(String::new(), |badge| badge.text.clone()),
            Field::OfferTitle => match run.offer_source {
                OfferSource::Level => "LEVEL UP".into(),
                OfferSource::Access => "ACCESS CARD".into(),
            },
            Field::Event => event_text(run),
            Field::Loadout => run.build.loadout(&run.hero).join("\n"),
            Field::Result => format!(
                "{} survived {} with {} kills and {} gold\nBest: {} and {} kills",
                run.hero.name,
                clock(run.seconds),
                run.kills,
                run.gold,
                clock(records.best_seconds),
                records.best_kills
            ),
        };
        if text.0 != wanted {
            text.0 = wanted;
        }
    }
}

fn fill_bars(session: Res<Session>, mut bars: Query<(&Bar, &mut Node)>) {
    let run = &session.run;
    for (bar, mut node) in &mut bars {
        let share = match bar {
            Bar::Health => run.hp / run.max_hp(),
            Bar::Xp => run.xp as f32 / xp_to_next(run.level) as f32,
            Bar::Dash => run.dash_ready(),
            Bar::Event => event_share(run),
        };
        let width = percent((share.clamp(0.0, 1.0) * 200.0).round() / 2.0);
        if node.width != width {
            node.width = width;
        }
    }
}

fn tint_buttons(
    session: Res<Session>,
    window: Single<&Window>,
    mut buttons: Query<(&Press, &ComputedNode, &UiGlobalTransform, &mut BorderColor)>,
) {
    let cursor = window.physical_cursor_position();
    for (press, node, place, mut border) in &mut buttons {
        let hovered = session.allows(press.0)
            && cursor.is_some_and(|cursor| node.contains_point(*place, cursor));
        let picked = [
            Action::PickHero(session.picked),
            Action::PickMap(session.picked_map),
        ];
        let color = if picked.contains(&press.0) {
            ACCENT
        } else if hovered {
            INK
        } else {
            LINE
        };
        border.set_if_neq(BorderColor::all(color));
    }
}

fn flash_hurt_edge(session: Res<Session>, edge: Single<&mut BorderColor, With<HurtEdge>>) {
    let strength = if session.phase == Phase::Playing {
        session.run.hurt_fraction() * 0.7
    } else {
        0.0
    };
    edge.into_inner()
        .set_if_neq(BorderColor::all(Color::srgba(0.95, 0.08, 0.06, strength)));
}
