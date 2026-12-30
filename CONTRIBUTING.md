# Contributor guide

This guide is for people and coding agents. Start with the [README](README.md).

## Branches

* `main` is production. A push to `main` deploys to Railway.
* Never push to `main` for normal work.
* Branch off `dev`. Open a small pull request back to `dev`.
* Track small tasks as GitHub Issues.

## Ship gate

Run this before you merge:

```sh
cd game
npm run typecheck && npm test && npm run build
```

Then start the server and check that `/healthz` answers.

Before you merge `dev` into `main`, follow [AGENTS.md](AGENTS.md). Check the production `/healthz` and confirm `"players": 0`. This protects active runs.

## How we work

* Write the test first. Watch it fail for the right reason. Then write the code.
* Record each choice that is not obvious in a short ADR in `docs/adr/`.
* Do not write useless comments. Delete stale ones. For a hack, file an issue.
* Get 1 independent review round. Use 2 at most, for high risk changes.
* People lead the retro after each milestone.
* Clean up often. Remove dead code, stale docs and unused rules.

The full list is in [design principles](docs/design-principles.md).

## Windows and Linux

The web game runs on both. The `--browser` mode of `perf` and the `screenshot` script expect Chrome at `/usr/bin/google-chrome`, so run them on Linux.

The native client must build on both systems from one codebase. Test these backends when the Rust code is on your branch:

| System | Backend | Command in the Rust folder |
| --- | --- | --- |
| Windows (PowerShell) | DirectX 12 | `$env:WGPU_BACKEND="dx12"; cargo run --release -- --auto-bench` |
| Windows (PowerShell) | Vulkan | `$env:WGPU_BACKEND="vulkan"; cargo run --release -- --auto-bench` |
| Linux | Vulkan | `WGPU_BACKEND=vulkan cargo run --release -- --auto-bench` |

The benchmark folder is `native-bench/`. Record your hardware and frame times with each result.
