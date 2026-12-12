# Architecture

holo-inspector has three layers, and only one of them knows a hApp.

| Layer | Files | Knows |
| --- | --- | --- |
| **Core** | `src/server.mts`, `src/capture.mts`, `src/graph.mts`, `src/view.mts`, `src/types.mts`, `src/page/inspector.html` | Holochain 0.7 only: admin API calls, actions, entries, links, ops, peers |
| **Adapter** | `src/adapter.mts`, `src/fragments/hrea.mts`, and the file you pass to `--adapter` | One hApp: type names, role labels and colours, the title, the role to open on |
| **Launch** | `bin/holo-inspector.mts`, `src/cli.mts` | How to start: ports, the adapter file, the browser |

A test, `tests/adapter.test.ts`, fails if an app or hREA name appears in a core or launch file.
The hREA fragment and the demo capture (`src/demo/`, real data from a real hApp) are the two exceptions.

## The pipeline

```mermaid
flowchart LR
  subgraph conductors["Conductors (Holochain 0.7)"]
    admin["admin websocket"]
  end

  launch["bin/holo-inspector.mts<br/>src/cli.mts"] --> srv

  subgraph core["Core"]
    srv["server.mts<br/>HTTP and capture"]
    cap["capture.mts<br/>summary view"]
    gr["graph.mts<br/>role and network graphs"]
    ty["types.mts<br/>type names by index"]
    pg["page/inspector.html"]
    vw["view.mts<br/>pure view logic"]
  end

  adp["adapter file<br/>src/adapter.mts<br/>fragments/hrea.mts"]

  admin -->|"listApps, dumpFullState,<br/>dumpNetworkStats, getDnaDefinition"| srv
  srv --> cap
  srv --> gr
  adp -->|"zomeNames"| ty
  ty --> gr
  srv -->|"/api/graph, JSON"| pg
  srv -->|"/inspector-view.js"| pg
  vw --> pg
  adp -->|"/api/config, no functions"| pg
```

Reading the diagram from the left:

1. The command line (`parseCommand`) decides what to run, loads the adapter file if given, and starts the server.
2. On each `/api/graph` request the server reads every conductor through its admin websocket.
3. `capture.mts` turns the raw capture into the summary the page's header uses; `graph.mts` turns each cell's dump into a graph per role and a graph of the network.
   `types.mts` is how `graph.mts` names an entry or link type from its indexes, using the adapter's `zomeNames`.
4. The page fetches `/api/graph` and `/api/config`, loads `view.mts` as a module, and draws with Cytoscape.

## What each module does

| Module | Role |
| --- | --- |
| `src/server.mts` | The HTTP server and the admin connections. `serveInspector` opens websockets to admin ports on demand and again after a drop. `capture` reads every app and cell. `graphFromCapture` builds the page's data from a capture. `serveGraph` is the HTTP side alone. `memberAppId` and `mergeNetworks` combine several conductors into one view. |
| `src/capture.mts` | The pure view model of a capture: `inspectorView` gives each member's cells, latest actions, op counts and peers. Also `urlsToOpen` for the browser. |
| `src/graph.mts` | The graph model. `roleGraph` builds one DNA's nodes, edges and each member's chain; `networkGraph` builds the cell network; `validationIndex` finds how far each action has got. Decodes entries with `@msgpack/msgpack`. |
| `src/types.mts` | `enumVariants` reads variant names from Rust source; `zomeTypes`, `entryTypeName` and `linkTypeName` turn indexes into names, or `zome #index` when unknown. |
| `src/view.mts` | What the entry graph puts on screen: collapsed groups, filters, the focus set, the clustered layout, fit and wheel zoom, and the auto-fit rules. Pure and dependency-free. The server serves it to the page. |
| `src/page/inspector.html` | The page: HTML, CSS and a module script that draws with Cytoscape and calls `view.mts`. |
| `src/adapter.mts` | The adapter contract and helpers. |
| `src/fragments/hrea.mts` | hREA's type tables. |
| `src/demo.mts`, `src/demo/` | Demo mode: a bundled capture and its type names. |
| `src/cli.mts`, `bin/holo-inspector.mts` | Argument parsing as pure functions, and the thin shell that starts everything. |

## One request, in order

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as server.mts
  participant C as Conductor
  B->>S: GET /api/graph
  S->>C: listApps
  loop each provisioned or cloned cell
    S->>C: dumpFullState
  end
  S->>C: dumpNetworkStats
  S->>C: getDnaDefinition (once per role)
  S-->>B: summary, network graph, one graph per role
```

If a conductor cannot be read, the server answers `502` with the error text, and the page shows it in a red line.

## Endpoints

The server listens on `127.0.0.1` only.
Every `200` response carries `cache-control: no-store`, and the page and the view module are read on every request, so an edit shows on reload.

| Path | Answers |
| --- | --- |
| `/` and `/index.html` | the page, `src/page/inspector.html` |
| `/api/config` | the adapter without `zomeNames`, as JSON, plus `demo: true` in demo mode |
| `/api/graph` | the summary, the network graph and one record graph per role, as JSON; `502` with a message when a conductor cannot be read |
| `/inspector-view.js` | the view module: `view.mjs` as it is when built, or `view.mts` with its types stripped by `node:module` from a checkout |
| `/vendor/cytoscape.min.js` | the pinned graph library, resolved through Node, so the page runs offline |
| anything else | `404` |

## Where files are found

The server finds the page, the view module and the demo data relative to its own module file, never to the working directory, so it runs the same from a checkout and from an installed package.
Cytoscape is resolved with `createRequire`, which finds it wherever the package manager put it.

## Build output

`bun run build` compiles `src/` and `bin/` with `tsc` into `dist/`: unbundled ES modules, types stripped, relative imports rewritten to `.mjs`.
`scripts/postbuild.mts` copies the page and the demo data beside them, gives the built command a plain `#!/usr/bin/env node` line and makes it executable.
The reason for a build is that Node refuses to strip types from files under `node_modules`, so an installed copy cannot run TypeScript sources.
