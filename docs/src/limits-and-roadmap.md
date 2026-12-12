# Limits and roadmap

## Limits today

### How clones show

The inspector keys each cell by `<app id>/<role>/<clone id>`, or `<app id>/<role>/provisioned` for a provisioned cell, so a role's provisioned cell and each of its clones are separate cells.
In the network view each is its own node, and an edge links two cells only when they share a DNA hash, so cells of different DHTs never connect.
The DNA selector lists one record graph per DNA hash: the role for a provisioned cell, the clone id (`group.0`, `group.1`) for a clone, shown as `<role label> · <clone id>`.
Two DNAs that would get the same name, clones of equal id in different networks, also get the start of their hash.
A capture taken before this change, with `<app id>/<role>` keys, is read as the provisioned cell.

### Type names need source access or an adapter

No admin call returns entry or link type names, only their indexes.
Every hApp needs either its source or an adapter to see names.
`zomeNamesFromSource` finds a zome's source by matching the zome name to a crate directory name, with or without `_integrity`.
A hApp whose zome names differ from their crate directories is not covered, and needs its own `zomeNames` function until the mapping is read from the DNA manifests.
Exposing type names in the DNA definition would be a change in Holochain itself.

### Private entries are unchecked

Whether `dumpFullState` returns a member's private entries has not been checked.
If it does, the page shows them to whoever runs the inspector, and a screenshot carries them.
Until that is settled, treat a screenshot of a live network as private, and share the demo's instead.
The likely fix is to mark private entries and offer to hide them.

### Scale

The page reads every record on every refresh, every 3 seconds with Live on, through `dumpFullState` for each cell.
That is fine for a dev network of a few hundred records.
A long-running network needs paging of the dump, or a diff since the last capture.

### Bun

The CLI runs under Node.
`@holochain/client`'s `AdminWebsocket` handshake fails under Bun with "Expected 101", so the command cannot run under Bun until that is fixed upstream.
Bun is fine for installing and for the tests.

### Types are read once per DNA

The type names of a DNA are read from its first cell and kept for the life of the process, because the DNAs do not change while a stack runs.
Restart the inspector after changing a DNA.

### Not published yet

No release exists yet, and the package is not on npm.
Releases are being prepared, and v0.1 ships as a Nix package.
Installing it from GitHub does not work today, because the compiled `dist/` is built on `prepack` and is not in the repository.
Run it from a checkout.

## Roadmap

These are directions, not promises.
Only what is listed under Limits above is known to be missing.

- **Clone cells,** as above, then a trial against a hApp that uses them.
- **The Nondominium adapter,** mapping zome names to crates through the DNA manifests, with the hREA fragment for the `hrea` role.
- **Reading ports from a launcher.** Two ways were considered: a flag that reads the ports a sandbox recorded, and a flag that reads a connection file a launcher writes.
  Neither exists yet.
- **Private entries,** once the question above is answered.
- **A first release,** as a Nix package for v0.1.
  Whether npm also ships is still open.
- **An MCP server for agents.** A planned direction, not built: expose what the inspector reads, such as records, links, validation state and peers, as tools an agent can call, so an agent can check a running network the way a person checks the page.
  Nothing of it exists in this repository yet.
