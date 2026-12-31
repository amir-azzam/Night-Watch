use crate::{hero::PLAYABLE, map::MAP_IDS};

pub const USAGE: &str = "\
Usage: night-watch-app [flags]
  --hero <name>                       start a run with this hero: pella, dorrum, torven,
                                      zesty, sivra, brontel, ombru, veskir, nacreth, tullo
  --map <city|camp|farm>              use this map (the default is city)
  --low-spec                          use the low VRAM preset on any GPU
  --smoke                             show every screen for 3 seconds, then exit
  --bench                             measure 400 to 4000 enemies on the map, then exit
  --no-vsync                          turn off vsync (only with --bench)
  --screenshots <folder>              save pictures of the screens (only with --smoke)";

#[derive(Debug, Default, PartialEq)]
pub struct Options {
    pub smoke: bool,
    pub bench: bool,
    pub no_vsync: bool,
    pub low_spec: bool,
    pub hero: Option<String>,
    pub map: Option<String>,
    pub screenshots: Option<String>,
}

impl Options {
    pub fn automated(&self) -> bool {
        self.smoke || self.bench
    }
}

pub fn parse(args: impl IntoIterator<Item = String>) -> Result<Options, String> {
    let mut options = Options::default();
    let mut args = args.into_iter();
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--smoke" => options.smoke = true,
            "--bench" => options.bench = true,
            "--no-vsync" => options.no_vsync = true,
            "--low-spec" => options.low_spec = true,
            "--hero" => options.hero = Some(hero_id(args.next())?),
            "--map" => options.map = Some(map_id(args.next())?),
            "--screenshots" => {
                options.screenshots = Some(args.next().ok_or("--screenshots needs a folder")?);
            }
            other => return Err(format!("unknown flag {other}\n{USAGE}")),
        }
    }
    if options.smoke && options.bench {
        return Err("use --smoke or --bench, not both".into());
    }
    if options.no_vsync && !options.bench {
        return Err("--no-vsync works only with --bench".into());
    }
    if options.screenshots.is_some() && !options.smoke {
        return Err("--screenshots works only with --smoke".into());
    }
    Ok(options)
}

fn map_id(name: Option<String>) -> Result<String, String> {
    let name = name.ok_or("--map needs a name")?.to_lowercase();
    if MAP_IDS.contains(&name.as_str()) {
        Ok(name)
    } else {
        Err(format!("unknown map {name}\n{USAGE}"))
    }
}

fn hero_id(name: Option<String>) -> Result<String, String> {
    let name = name.ok_or("--hero needs a name")?.to_lowercase();
    let id = if name == "zesty" { "kestil" } else { &name };
    if PLAYABLE.contains(&id) {
        Ok(id.to_string())
    } else {
        Err(format!("unknown hero {name}\n{USAGE}"))
    }
}
