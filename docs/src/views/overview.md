# The whole page

![The whole page on the first DNA, with nothing selected.](../images/overview-light.png)

*The whole page on the first DNA, nothing selected: the network and a source chain on the left, the entry graph in the middle, an empty detail panel on the right.*

## The header

- **Title.** The adapter's `title` (see [Adapters](../adapters.md)), or `Conductor inspector` without one.
- **`demo data`.** Shown only in demo mode.
- **Captured.** The time the data was read from the conductor, for the data on screen.
- **Transport.** The backend and the number of open transport connections, from the conductor's network stats.
  Members that share one conductor reach each other without a transport connection, so `0 open connections` is normal for them.
  The network panel draws what each cell holds in its peer store instead.
- **Live.** On by default.
  While it is on, and the browser tab is visible, the page reads the conductor again every 3 seconds.
- **Refresh.** Reads the conductor now, whatever Live says.
- **Theme.** Switches between light and dark.
  The choice is kept in the browser.

## Refreshes that change nothing move nothing

After each read the page compares what is on screen with the new data: the network, every record with its revisions, deletions and validation state, every edge and every chain's length.
If nothing differs, it redraws nothing, so your selection, zoom and any record you dragged stay where they are.
When a record is added, it joins the end of its type's block and the few records that have to make room animate.
New rows in a source chain flash briefly.

## The three columns

- **Left:** [Network](network.md) above, [Source chain](source-chain.md) below.
- **Middle:** the toolbar and filters ([Search, filters and focus](search-filters-focus.md)) above, the [entry graph](entry-graph.md) below.
- **Right:** [Record detail](record-detail.md).

## The DNA selector

The toolbar's DNA menu picks which role's records the entry graph shows.
The menu lists the roles that have a cell on the conductors, labelled by the adapter's role labels, and opens on the adapter's `defaultRole`, or on the first role without one.
Switching DNA clears the selection and the focus and refits the graph.

## Keyboard

The legend (bottom left of the graph) lists the keys.
They work when no input, button or menu has focus:

| Key | Does |
| --- | --- |
| `←` `→` or `↑` `↓` | step through the selected record's neighbours |
| `Enter` | focus the selected record and its neighbours |
| `Backspace` | go back one focus step |
| `Esc` | clear selection and focus, and fit |
| `F` | fit the graph and turn Auto-fit back on |
| `Z` | zoom to the selected record |
