# Introduction

holo-inspector is a browser inspector for a running Holochain 0.7 conductor.
It shows what each member's cells hold: the records and links on every DNA drawn as a graph, each member's source chain, how far every action has got through validation, and which peers each cell knows.

![The inspector on a two-member network: the entry graph of one DNA, the network panel, a source chain and a selected record's detail.](images/record-detail-light.png)

Every screenshot in this book comes from the inspector's own demo mode.
It serves a capture bundled with the package, taken from a real Holochain 0.7 sandbox, so you can try it with no conductor at all (`holo-inspector --demo`, see [Getting started](getting-started.md)).

## Why it exists

`hc playground` cannot read a Holochain 0.7 conductor.
Its only build speaks the 0.5 admin protocol.
holo-inspector reads a 0.7 conductor through its admin websocket instead, for any hApp, with no change to the hApp.

It began inside Requests and Offers, a Holochain hApp, as a replacement for the playground there.
It was then lifted out so that any 0.7 hApp can use it.

## What it is

- A development tool you point at the admin ports of conductors you run yourself.
- A local web page, served on `127.0.0.1`, that refreshes every three seconds while Live is on.
- A graph of records, not a database browser: each record is a node, and an edge is either a link or a hash held in an entry's field.

## What it is not

- **Not a writer.** It is read-only.
  It lists apps, dumps each cell's state, dumps network stats and reads DNA definitions, and it never grants, installs or changes anything (`src/server.mts`).
- **Not a production monitor.** It reads every record on every refresh, which is fine for a dev network of a few hundred records.
  See [Limits and roadmap](limits-and-roadmap.md).
- **Not for other Holochain lines.** It is tested against captures from Holochain 0.7 and tracks that line.
- **Not a place to share screenshots of private data.** The page shows what the conductor's state dump returns.
  That includes private entries, which are hidden by default and shown only when you turn on **Show private entries** (see [Limits and roadmap](limits-and-roadmap.md)).

## Where to go next

- [Getting started](getting-started.md) to run it, with or without a conductor.
- [The views](views/index.md) to learn to read each part of the page.
- [Adapters](adapters.md) to make entry and link types show by name.
- [Architecture](architecture.md) if you want to change it.
