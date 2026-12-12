# Contributing and development

## Run from a checkout

```bash
git clone https://github.com/happenings-community/holo-inspector
cd holo-inspector
bun install
node bin/holo-inspector.mts --demo
```

Use `bun` to install and to run tests, and Node to run the CLI (see [Getting started](getting-started.md) for why).
The sources are TypeScript (`.mts`) and run directly under Node 22.18 or later, with no build.

## Tests

```bash
bun test
```

The tests use `bun:test`.

| File | Covers |
| --- | --- |
| `tests/adapter.test.ts` | the adapter helpers, the hREA fragment, and the rule that no app name appears in a core file |
| `tests/capture.test.ts` | the view model, against a capture from a real 0.7 conductor |
| `tests/graph.test.ts` | the graph model, against a real two-member capture |
| `tests/view.test.ts` | collapsing, filters, focus, the layout, fit, zoom and the auto-fit rules |
| `tests/cli.test.ts` | argument parsing, port lists, the opener, adapter loading |
| `tests/demo.test.ts` | the demo capture, its graph and its server |
| `tests/private-entries.test.ts` | private entries hidden by default, shown on request |

The fixtures are real captures (`tests/fixtures/inspector-dump.json` and `inspector-exchange.json`, byte arrays stored as `{"$bytes": base64}`) and the type enums of a real hApp's integrity zomes (`tests/fixtures/zomes`).
`src/demo/capture.json` is a copy of the exchange capture, and a test fails if the two drift apart.
Both have their `CapGrant` secrets replaced by zeros of the same length, so the package ships no capability secret.
`tests/private-entries.test.ts` checks that private content stays out of the graph and of `/api/graph` by default.

Under Bun, `node:module`'s `stripTypeScriptTypes` does not exist, so the view module's route is not asserted in the unit tests.
The pack-and-install smoke in CI covers it under Node.

## Build

```bash
bun run build
```

This compiles `src/` and `bin/` into `dist/` and copies the page and the demo data (see [Architecture](architecture.md)).
`dist/` is gitignored, and `prepack` runs the build, so a packed or published package always carries a fresh one.

To check what an installed copy does, pack it and install the tarball somewhere outside the repository:

```bash
bun pm pack --destination /tmp/pack
mkdir /tmp/consumer && cd /tmp/consumer
echo '{"name":"c","private":true}' > package.json
bun add /tmp/pack/holo-inspector-*.tgz
node node_modules/.bin/holo-inspector --help
```

## Screenshots

The images in this book are generated, not drawn:

```bash
bunx playwright install chromium   # once
bun run screenshots
```

`scripts/screenshots.mts` starts the inspector in demo mode, opens it in headless Chromium at 1440 by 900 pixels with the time zone fixed to UTC, and writes every view in the light and the dark theme to `docs/src/images/`.
It empties the folder first, so what is committed is exactly what the script makes.
Playwright is a development dependency of the screenshot script only, and the package does not use it.
`--out <dir>` writes somewhere else, for a trial run.

When the page changes, run the script and look at each image before committing: a shot taken mid-animation or cropped is a bug in the script's waits.

## This book

The book is built with [mdBook](https://rust-lang.github.io/mdBook/) and `mdbook-mermaid` for the diagrams.

```bash
mdbook build        # writes book/, which is gitignored
mdbook serve --open
```

`mermaid.min.js` and `mermaid-init.js` at the repository root come from `mdbook-mermaid install .` and are committed.
The pages are in `docs/src`, listed in `docs/src/SUMMARY.md`.
`.github/workflows/docs.yml` builds the book on pull requests that touch it, and publishes it to GitHub Pages from `main`.

Prose in the book follows a few rules: one sentence per line, no em-dashes, no double hyphens as punctuation, type names in backticks, and every option or behaviour described read from the code, with the file named.

## Continuous integration

`.github/workflows/ci.yml` runs on pull requests and on pushes to `main`: install, `bun test`, `bun run build`, and a smoke that packs the package, installs the tarball into a temporary consumer and runs its `--help`.

## Commits

Commits use conventional commit messages (`feat:`, `fix:`, `docs:`, `build:`, `chore:`).

## Releases

There is no release process yet, and nothing has been published.
The package version is `0.1.0-dev.0`.
Releases are being prepared, and v0.1 ships as a Nix package.
Until a release exists, run the inspector from a checkout.
