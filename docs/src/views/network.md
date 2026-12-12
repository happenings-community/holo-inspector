# Network

The Network has two drawings of the same cells.
The small panel at the top left shows who has found whom.
The full-size Network view shows which DHTs the cells share.
Open it with the **Network** tab in the header, the **Full-size view** button of the panel, or the `N` key.
`Esc`, the **← Back to records** button or the **Records** tab brings the records back.

## The full-size Network view

![The full-size Network view on the demo: one box per DHT space, each holding the cells of both members.](../images/network-spaces-light.png)

*The demo has two members that share two DHTs, so it draws two boxes, each with one cell from each app.*

A DHT is named by its DNA hash: the code, the network seed and the properties together.
Cells with the same hash are on the same network, whichever app or conductor they come from.
The view draws exactly that.

- **A box is one DHT space,** one DNA hash.
  Its title is the DNA's name, then the start and end of the hash, then how many remote peers the local cells know there.
  Remote agents are counted, never drawn: the inspector sees only the conductors it reads.
- **A cell inside a box joins that DHT.**
  Its first line, in brackets, is the app it belongs to: the badge.
  Its second line is the member (`member A`) and, for a clone, its clone id (`group.0`).
  A dashed border is a disabled clone.
- **A box with several cells is a shared DHT.**
  In a hApp whose roles are all different, every box holds one cell, and nothing is shared.
  Nondominium's capture is that case: eight boxes, one cell each, because every clone has its own hash.
- **A colour is a DNA hash.**
  The hue comes from the role, so the clones of one role are shades of one colour, and each clone's own hash adds a few degrees.
  The colour is computed from the hash and the role, so it is the same on every refresh and on every machine.

### Moving around

- **Hover a cell** to light it, its box and every cell of that box, and to dim the rest.
  A gold arrow goes from the cell to each cell it holds as a peer.
  A tooltip names the app, the DNA hash and how many other local cells share the DHT.
- **Hover a box** to light the box and its cells.
- **Click a cell** to open its record graph and source chain.
  **Click a box** to open the record graph of that DNA.
- **Find** (the field in the toolbar) lights the cells whose app, role, clone id or hash contains the text, and dims the others.
  `Esc` in the field clears it.
- **Wheel or pinch** zooms at the cursor, **drag** pans, **Fit** (or `F`) fits every box to the pane again.
  The boxes are packed for the shape of the pane, so a wide window gets a wide picture, and they are laid out again, and fitted, when the window changes size, until you zoom or pan by hand.
- The legend under the canvas repeats this; it opens and closes with a click and remembers its state.

The view is built from the apps and cells the conductors list, not from their dumps, so it stays cheap with hundreds of clones.
The peer count is the only figure that reads a cell's peer store.
The model behind it is `topology()` in `src/topology.mts`, and the same data is in the `topology` field of `/api/graph`.

## The small panel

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
