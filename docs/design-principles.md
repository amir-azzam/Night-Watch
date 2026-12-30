# Design Principles

Durable rules used to make decisions in this project. Every rule stays short. Delete any written rule once the compiler or linter enforces it.

1. **The codebase is the single source of truth.** Documentation explains why a decision exists, never what the code already shows. When docs and code disagree, fix the mismatch immediately.
2. **Prove big choices empirically.** Never choose an engine, graphics API, or optimization from opinion. Run a small benchmark on real hardware first and record the numbers.
3. **Test on weak hardware too.** Always measure performance under both full hardware and a constrained low spec profile (limited CPU cores and integrated GPU) so other players do not suffer hidden drops.
4. **Fix mistakes at the highest level possible.** When a bug or agent error repeats, climb this order:
   1. Will not compile (use Rust types, strict flags, and module visibility to make bad states impossible).
   2. Will not lint (add a lint check whose error names the exact fix).
   3. Will not hold (add a property test or formal invariant check).
   4. Will not repeat (add a single regression test only as a last resort).
5. **Write tests first (TDD).** For every ticket, write a failing test first, verify it fails for the right reason, then write code until it passes.
6. **Ban useless comments.** Delete obvious or stale comments. Delete excuse comments and file an issue to fix the hack. Move real non obvious decisions into short ADRs under `docs/adr/`.
7. **Keep work small, parallel, and safe.** Never commit to `main`. Work on feature branches off `dev`, track small tickets as GitHub Issues, and open focused pull requests.
8. **Run human led retros and regular gardening.** Retro is a human process done together after each milestone. Prune dead code, stale docs, duplicates, and unenforced rules regularly so context stays lean.
9. **Cap independent code reviews.** Run 1 review round for normal changes, or 2 rounds maximum for high risk changes. Never loop endlessly.
10. **Stay cross platform from day one.** New native PC code must target Windows and Linux from one shared codebase so both developers can build and verify on their own machines.
11. **Work cleanly while the owner is away.** Most development will run asynchronously while Ahmed is asleep or at work (managed from phone). Keep progress self contained, never block on trivial choices, and bundle clear plain English summaries for review.
12. **Shareable workflow.** Keep project rules, ADRs, and scripts self contained inside this repo so Amir and any future contributor can run the exact same workflow.
