# holo-inspector

A browser inspector for a running Holochain 0.7 conductor.
It shows each member's cells, the records and links on every DNA as a graph, how far each action has got through validation, and the network of peers.
It is read-only: it never grants, installs or changes anything.

## Why

`hc playground` cannot read a 0.7 conductor, because its only build speaks the 0.5 admin protocol.
holo-inspector reads the conductor through its admin websocket instead, for any hApp, with no change to the hApp.

An action carries only the indexes of its entry and link types, and no admin call returns their names.
So the inspector shows `zome_resource #2` until an adapter tells it the names (below).

## Use

```bash
holo-inspector --admin 41001,41002                          # one or more conductors, by admin port
holo-inspector --admin 41001 --adapter ./inspector.config.ts
holo-inspector --admin 41001 --port 8765 --no-open
```

| Flag | Meaning |
| --- | --- |
| `--admin <ports>` | Admin ports of the conductors to read, comma separated. Required. |
| `--adapter <file>` | A TypeScript or JSON module exporting an `InspectorAdapter`. Default: `genericAdapter`. |
| `--port <n>` | Port for the page. Default: a free port. |
| `--no-open` | Print the URL and do not open the browser. |
| `--help` | Print the usage. |

It serves the page on `127.0.0.1`, prints the URL, and opens it unless `--no-open` (or `WEB_OPEN=0`) says not to.
Each conductor is connected on the page's first request after it is up, so the inspector can start beside the conductors, in the same `concurrently` line for instance.

From a checkout, without a build: `node bin/holo-inspector.mts --admin 41001`.

## Node, not Bun

The CLI must run under Node.
`@holochain/client`'s `AdminWebsocket` handshake fails under Bun ("Expected 101"), so `bun bin/holo-inspector.mts` does not work.
Bun is fine for installing dependencies and for the tests (`bun install`, `bun test`).

## Build

The published package ships plain JavaScript in `dist/`: `bun run build` compiles `src/` and `bin/` with `tsc` (types stripped, no bundling, relative imports rewritten to `.mjs`) and copies the page.
`prepack` runs it, so `bun pm pack` and `bun publish` always ship a fresh build.
Node refuses to strip types from files under `node_modules`, which is why the installed package cannot ship TypeScript sources.

The Node floor is 22.0, the one `@holochain/client` declares; the compiled output needs nothing newer.
Running the TypeScript sources from a checkout (`node bin/holo-inspector.mts`) needs Node 22.13 or later, where `node:module` can strip types for the page's view module.

## The adapter contract

An adapter is everything the conductor cannot tell the inspector.

```ts
type ZomeNames = (zome: string) => { entries: string[]; links: string[] } | null;

type InspectorAdapter = {
  title: string;
  /** Per role name, as the hApp manifest calls it: a label and an optional colour. */
  roles: Record<string, { label: string; colour?: string }>;
  /** The role the entry graph opens on; the first role otherwise. */
  defaultRole?: string;
  zomeNames: ZomeNames;
};
```

- `zomeNames` is called once per integrity zome, by the zome name the DNA definition gives.
  It returns that zome's `EntryTypes` and `LinkTypes` variants in declaration order, because an action carries only their indexes.
  `null` means unknown, and the page falls back to `zome #index`.
- `roles` and `defaultRole` only label and colour. A role missing from the map shows under its manifest name.
- The page receives the adapter without `zomeNames`: names are resolved on the server, so an adapter can read source files and never ships them to the browser.
- `genericAdapter` is the floor every hApp gets with no adapter at all.

An adapter file exports the adapter as its default export (or as a named `adapter`):

```ts
// inspector.config.ts
import { composeZomeNames, zomeNamesFromSource, type InspectorAdapter } from 'holo-inspector';
import { hreaZomeNames } from 'holo-inspector/hrea';

const adapter: InspectorAdapter = {
  title: 'My hApp inspector',
  roles: { my_role: { label: 'My app', colour: '#4720b7' }, hrea: { label: 'hREA', colour: '#0ea5e9' } },
  defaultRole: 'my_role',
  zomeNames: composeZomeNames(hreaZomeNames, zomeNamesFromSource('./dnas/my_dna/zomes/integrity'))
};
export default adapter;
```

A JSON adapter file carries `title`, `roles` and `defaultRole` only, since JSON has no functions.

### Helpers

- `zomeNamesFromSource(dir)` reads `pub enum EntryTypes` and `pub enum LinkTypes` from `<dir>/<crate>/src/lib.rs`, where the crate is the zome name without its `_integrity` suffix.
  That is the layout `<dna>/zomes/integrity/<crate>/src/lib.rs`, with `dir` the `integrity` directory.
- `composeZomeNames(...sources)` tries each source in turn and returns the first that knows the zome.
- `holo-inspector/hrea` exports hREA's entry and link tables (`HREA_ENTRY_TYPES`, `HREA_LINK_TYPES`) and `hreaZomeNames`, the ready fragment for the `hrea_integrity` zome, because several hApps embed the same hREA DNA.

### Not covered yet

`zomeNamesFromSource` finds a zome's source by its name, so it needs a zome whose crate directory is named like the zome (with or without `_integrity`).
A hApp whose zome names differ from their crate directories (Nondominium's, for instance) is not mapped: that needs the zome-to-crate mapping read from the DNA manifest, which this package does not do.
Until then, such a hApp writes its own `zomeNames` function in its adapter file.

## Tests

```bash
bun install
bun test
```

The fixtures are captures from real 0.7 conductors (`tests/fixtures/inspector-dump.json`, `inspector-exchange.json`, byte arrays stored as `{"$bytes": base64}`) and the type enums of a real hApp's integrity zomes (`tests/fixtures/zomes`).
One test fails if an app name appears in a core file; `src/fragments/hrea.mts` is the only file allowed to name hREA.

## Licence

CAL-1.0, see `LICENSE.md`.
The code was written inside Requests and Offers, which carries that licence; whether this tool keeps it is still to be decided.
