# holo-inspector

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/src/images/record-detail-dark.png">
  <img alt="holo-inspector on a two-member network: the entry graph of one DNA, the network panel, a source chain and the detail of a selected record." src="docs/src/images/record-detail-light.png">
</picture>

A browser inspector for a running Holochain 0.7 conductor.
It shows each member's cells, the records and links on every DNA as a graph, how far each action has got through validation, and the peers each cell knows.
It is read-only: it never grants, installs or changes anything.

## Why

`hc playground` cannot read a 0.7 conductor, because its only build speaks the 0.5 admin protocol.
holo-inspector reads a 0.7 conductor through its admin websocket instead, for any hApp, with no change to the hApp.

## Install

It is not on npm yet, so run it from a checkout.
The CLI runs under Node (22.18 or later from a checkout), not Bun: `@holochain/client`'s admin websocket handshake fails under Bun.

```bash
git clone https://github.com/happenings-community/holo-inspector
cd holo-inspector
bun install
```

### Install with Nix

From the v0.1.0 release on, the repository is a Nix flake and runs without a checkout:

```bash
nix run github:happenings-community/holo-inspector -- --demo
```

`nix build github:happenings-community/holo-inspector` puts the command at `result/bin/holo-inspector`, and `nix develop` opens a shell with Node and Bun.

## Use

```bash
node bin/holo-inspector.mts --demo                                       # bundled data, no conductor needed
node bin/holo-inspector.mts --admin 41001,41002                          # one or more conductors, by admin port
node bin/holo-inspector.mts --admin 41001 --adapter ./inspector.config.ts  # with type names and role labels
```

It serves the page on `127.0.0.1`, prints the URL, and opens it unless you pass `--no-open`.
An action carries only the indexes of its entry and link types, so without an adapter the page shows `zome_resource #2` rather than a name; the adapter supplies the names.

## Gallery

| | |
| --- | --- |
| ![The entry graph, clustered by type.](docs/src/images/entry-graph-light.png) | ![A search: matches stay lit and the rest fades.](docs/src/images/search-light.png) |
| *The entry graph of one DNA, one frame per entry type.* | *A text search across hashes, labels and entry content.* |
| ![A record and its neighbours in focus.](docs/src/images/focus-light.png) | ![One member's source chain.](docs/src/images/source-chain-light.png) |
| *Focus on a record and its neighbours.* | *A member's source chain, with an action picked.* |

Every image is generated from the bundled demo data by `scripts/screenshots.mts`, in a light and a dark theme.

## Documentation

The book covers the views, the CLI, adapters, the architecture and the known limits:
<https://happenings-community.github.io/holo-inspector/>

## Development

```bash
bun test          # the test suite
bun run build     # compile to dist/, which is what gets published
```

See the book's "Contributing and development" chapter for screenshots, the book build and the pack-and-install check.

## Licence

CAL-1.0, see `LICENSE.md`.
