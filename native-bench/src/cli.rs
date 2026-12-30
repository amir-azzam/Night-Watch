pub const DEFAULT_COUNT: usize = 1_000;
pub const MAX_COUNT: usize = 100_000;
const MAX_THREADS: usize = 256;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Options {
    pub auto_bench: bool,
    pub count: usize,
    pub shadows: bool,
    pub threads: Option<usize>,
    pub screenshot: Option<String>,
}

pub fn parse(args: impl IntoIterator<Item = String>) -> Result<Options, String> {
    let mut options = Options {
        auto_bench: false,
        count: DEFAULT_COUNT,
        shadows: true,
        threads: None,
        screenshot: None,
    };
    let mut args = args.into_iter();
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--auto-bench" => options.auto_bench = true,
            "--no-shadows" => options.shadows = false,
            "--count" => options.count = number(&arg, args.next(), MAX_COUNT)?,
            "--threads" => options.threads = Some(number(&arg, args.next(), MAX_THREADS)?),
            "--screenshot" => {
                options.screenshot = Some(args.next().ok_or("--screenshot needs a file path")?);
            }
            other => {
                return Err(format!(
                    "unknown argument {other}; use --auto-bench, --count <N>, --no-shadows, \
                     --threads <N>, --screenshot <FILE>"
                ));
            }
        }
    }
    Ok(options)
}

fn number(flag: &str, value: Option<String>, max: usize) -> Result<usize, String> {
    value
        .and_then(|value| value.parse().ok())
        .filter(|number| (1..=max).contains(number))
        .ok_or(format!("{flag} needs a number from 1 to {max}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(args: &[&str]) -> Result<Options, String> {
        parse(args.iter().map(|a| a.to_string()))
    }

    #[test]
    fn defaults_are_interactive_with_shadows() {
        assert_eq!(
            run(&[]),
            Ok(Options {
                auto_bench: false,
                count: DEFAULT_COUNT,
                shadows: true,
                threads: None,
                screenshot: None
            })
        );
    }

    #[test]
    fn flags_are_read() {
        let o = run(&["--auto-bench", "--count", "2500", "--no-shadows"]).unwrap();
        assert_eq!((o.auto_bench, o.count, o.shadows), (true, 2500, false));
    }

    #[test]
    fn bad_input_is_rejected() {
        for args in [
            &["--count"][..],
            &["--count", "x"],
            &["--count", "0"],
            &["--count", "100001"],
            &["--bogus"],
        ] {
            assert!(run(args).is_err(), "{args:?}");
        }
    }

    #[test]
    fn threads_and_screenshot_are_read() {
        let o = run(&["--threads", "4", "--screenshot", "shot.png"]).unwrap();
        assert_eq!(o.threads, Some(4));
        assert_eq!(o.screenshot.as_deref(), Some("shot.png"));
    }

    #[test]
    fn threads_and_screenshot_need_values() {
        for args in [&["--threads", "0"][..], &["--threads"], &["--screenshot"]] {
            assert!(run(args).is_err(), "{args:?}");
        }
    }
}
