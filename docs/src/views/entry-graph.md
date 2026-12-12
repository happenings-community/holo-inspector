# The entry graph

![The second DNA's entry graph, clustered by type.](../images/entry-graph-light.png)

*The entry graph of the hREA DNA, clustered by entry type: five commitments, four agents, five agreements, two intents and the rest, each type in its own labelled frame.*

The graph shows one DNA at a time, built from every local member's cell of that role (`roleGraph` in `src/graph.mts`).
The members share one network, so together their cells hold every record the inspector can show.

## What a node is

- **A record.** One node for each entry a `Create` action made.
  Its label comes from the first non-empty string among the fields `title`, `name`, `nickname`, `note`, `description`, `label` and `action`, shortened to 40 characters (`labelOf` in `src/graph.mts`).
- **An agent.** One node for each agent key, drawn as a circle with a gold ring.
- **An update.** Updates do not add nodes.
  They join their original as a chain of revisions, and the node reads `vN` when it has more than one.
- **A delete.** A deleted record stays on the graph, greyed out with a dashed red outline.
- **A system entry** such as a capability grant is not part of the app's data and has no node.

## What an edge is

- **An entry field** (a solid line): a hash inside an entry that points at another record, named by the field, such as `clause_of` or `fulfills`.
  An entry that stores its own hash in `id` is not drawn pointing at itself.
- **A link** (a dashed line): a `CreateLink` action, named by its link type.
  A deleted link is greyed.
- **Anchors and paths are not drawn.**
  A link whose base or target is not a record the inspector knows, and a link from a record to its own revision, have no edge.

Edge labels show on the selected record's edges, the focused record's and the hovered element's.
The `All edge labels` button shows every label.

![The same graph with every edge label on.](../images/edge-labels-light.png)

*All edge labels on: every field and link is named, which is useful for a small graph and noisy for a large one.*

## The clustered layout

The layout is computed in `src/view.mts` (`clusteredLayout`), not by a Cytoscape force layout, so it needs no extension and is unit-tested like the rest of the view logic.

- **One block per entry type.** Each type gets a frame labelled with the type and its count.
  A block of one node, such as a collapsed group, has no frame.
- **Records sit on a grid** inside their block, in creation order, one cell each.
  A cell is 150 by 58 model pixels, wider than the longest label the page draws (110 pixels, then an ellipsis), so labels never touch and types never mix.
- **Blocks that point at each other sit together.**
  `typeOrder` lays first the type with the most edges to other types, then always the type most connected to those already laid.
  The blocks are packed into rows, trying every row width the blocks allow and keeping the packing closest to a 1.6 aspect ratio, the graph pane's usual shape.
- **The layout is deterministic.** The positions are a pure function of what is on screen: the same records give the same positions in any order.
  A record you drag keeps its place until you press Re-layout.

## Groups

![A graph with grouping and Hide unlinked off.](../images/filters-light.png)

*Group large types and Hide unlinked both switched off: every record is on the graph and every type is laid out in its own frame.*

- **Group large types** is on by default.
  A type with more than 6 records shows as one counted node (`ServiceType ×13`), with a dashed frame.
  Click it to open the group and show each record; edges to its records go to the group, merged per source, target and label.
- **Hide unlinked** is on by default.
  Records nothing links to or from leave the graph and appear in a strip above it, such as `Unlinked (13)`.
  A strip button stands for one record, or for a whole type when more than three of that type are unlinked.
  Click a button to select that record; click again to step to the next one it stands for.

## Auto-fit and zoom

- **Auto-fit** is on by default, and the button beside Fit shows `Auto-fit` or `Auto-fit off`.
  While it is on, the view refits after anything that changes what is on the graph or the room it has: a DNA switch, a type chip, Hide unlinked, Group large types, the author filter, Re-layout, a refresh that adds or removes records, a group opened or closed, and a resize of the window.
  A search fits the matches, and everything again once it is cleared.
- **Any pan or zoom by hand turns it off,** and so does focusing or centring on a record, so the view never moves under you.
  `F`, the Fit button and `Esc` fit and turn it back on.
- **The fit** keeps 36 screen pixels clear around the graph and never zooms past 1.25, so a graph of three records does not fill the pane (`fitView` in `src/view.mts`).
- **The wheel** is handled by the page, before Cytoscape's own handler (`wheelZoom`).
  The zoom changes by `exp(-0.002 × deltaY)` per event, centred on the cursor, so a trackpad's small events glide and a mouse notch steps about 18 percent.
  A trackpad pinch, which arrives as a wheel event with `ctrlKey`, gets a gain of 0.01.
  Line-mode wheels count 16 pixels per line.
  One event never more than doubles or halves the zoom, and the zoom stays between 0.1 and 3.
  A sideways swipe pans.
- **Zoom to selection** (`Z`) centres the selected record at a zoom of at least 1.4.

## The legend

![The legend open over the graph, in the dark theme.](../images/legend-dark.png)

*The legend, opened at the bottom left of the graph in the dark theme: what a record, an agent, a group, a frame, an update, a deleted record and each kind of line looks like, and the keys.*

The legend remembers in the browser whether it was open.
