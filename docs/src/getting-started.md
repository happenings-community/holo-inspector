# Getting started

## Try it without a conductor

The demo mode serves a capture bundled with the package, so nothing needs to be running.

```bash
git clone https://github.com/happenings-community/holo-inspector
cd holo-inspector
bun install
node bin/holo-inspector.mts --demo
```

It prints a URL such as `http://localhost:41873/` and opens it in your browser.
The header carries a `demo data` badge so a demo is never mistaken for a live conductor.
The capture is two members on two DNAs, after a completed exchange and four exchanges one member cancelled.
Its type names and role labels are in `src/demo/meta.json`.

## Install

holo-inspector is not on npm yet.
Today you run it from a checkout, as above.
Once it is published, `bunx holo-inspector ...` will run the same command without a clone.

## Requirements

- **Node.** Run the CLI under Node, never under Bun.
  `@holochain/client`'s `AdminWebsocket` handshake fails under Bun with "Expected 101", so `bun bin/holo-inspector.mts` does not work.
  The published package ships compiled JavaScript and needs Node 22 or later, the floor `@holochain/client` declares.
  From a checkout the CLI runs the TypeScript sources directly, which needs Node 22.18 or later (Node 22.18 turned type stripping on by default; older 22.x needs `--experimental-strip-types`) and Node 22.13 or later for `node:module`'s `stripTypeScriptTypes`, which serves the page's view module.
- **Bun.** Bun is fine for installing dependencies and running the tests (`bun install`, `bun test`).
- **A Holochain 0.7 conductor,** unless you use `--demo`.

## Run it against a conductor

Start your hApp's dev network the way you normally do.
Find the admin port of each conductor, from your launcher's output or options.
Then give the ports to `--admin`, comma separated:

```bash
node bin/holo-inspector.mts --admin 41001,41002
```

The inspector starts serving at once and connects to each conductor on the page's first request after it is up.
So it can start beside the conductors, in the same `concurrently` line for instance, without waiting for them.
If a conductor cannot be read, the page shows a red line, `Could not read the conductor: ...`, and keeps trying while Live is on.

One conductor per member and one conductor for every member both work.
With more than one conductor, each app id gets the conductor's number (`my_app#1`, `my_app#2`), so members that installed the same app id stay apart (`memberAppId` in `src/server.mts`).

## Make the types readable

With no adapter, entry and link types show by index, such as `zome_resource #2`, because no admin call returns their names.
Pass an adapter file to name them:

```bash
node bin/holo-inspector.mts --admin 41001 --adapter ./inspector.config.ts
```

See [Adapters](adapters.md) for what goes in that file.

## Where next

- [Command line reference](cli.md) lists every flag.
- [The views](views/index.md) explains the page.
