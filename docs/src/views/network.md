# Network

![The network panel: cells by role, peer edges, one cell selected, and the start of its chain.](../images/network-light.png)

*The network panel with member A's cell on the hREA DNA selected (gold ring), and the first rows of its source chain below.*

The panel at the top left draws the cells the conductors hold, one node per cell, labelled by member and DNA (`member A · hREA`), coloured by role.
An arrow from one cell to another means the first cell knows the second member's cell of the same role as a peer, read from its peer store (`networkGraph` in `src/graph.mts`).

Under the drawing, one line summarises the network: `2 members · 4 peer edges · 0 ops in limbo`.

## What it tells you

- **Who has found whom.** Two members on a healthy network end up with an arrow each way.
  A cell with no arrows has not discovered a peer yet.
- **Whether validation is keeping up.** The count of ops in limbo comes from each cell's integration dump.
- **Which cell the rest of the page follows.** Click a cell to select it.
  The DNA menu switches to its role and the source chain shows that member's actions.

## Peer edges and transport

The peer edges come from each cell's peer store, which is what the cell knows, not what it is connected to this second.
The header's transport figure counts open transport connections from the conductor's network stats.
Cells on one conductor reach each other without one, which is why a single-conductor network reads `0 open connections` with all its peer edges present.

## Several conductors

With more than one admin port, the cells of every conductor are drawn together.
Each member's app id carries its conductor's number (`app#1`, `app#2`), so members on different conductors stay apart.
