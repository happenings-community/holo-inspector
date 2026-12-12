# Search, filters and focus

## Search

![A text search: the matches stay lit and everything else fades.](../images/search-light.png)

*Searching for `Rust`: the seven matching records stay lit with a halo, the others fade, and the view refits on the matches.*

The search box takes a hash or any text.
It is case-insensitive and matches a record's hash, its entry type, its label, the hash of any of its revisions, and the text of its entry (its fields as JSON).
The toolbar counts the matches (`7 match`).
With Auto-fit on, the view fits the matches, and everything again when the box is cleared.
`Enter` in the box selects the first match and centres on it.

## Filters

The toolbar and the chips below it narrow what the graph shows.

- **DNA** picks the role whose records are drawn.
- **Author** fades every record that the chosen member neither created nor updated.
  It also sets which member's chain the left column shows.
  The menu lists each member as `member A (app id)`, in the order of the app ids.
- **Type chips.** One chip per entry type on screen, in the type's colour, with its count.
  Click a chip to take that type off the graph; it reads struck through while off.
- **Group large types** and **Hide unlinked** are described in [The entry graph](entry-graph.md).
- **Show private entries** is off by default.
  A private record then shows as a node marked with a lock, with its type, hash, author and time but no content, and search finds it by those only.
  Turning it on reloads the graph with the content (see [Limits and roadmap](../limits-and-roadmap.md)).

![Filters in use: one type taken off, an author chosen, grouping and Hide unlinked off.](../images/filters-light.png)

*Filters in use: `ServiceType` is struck through and off the graph, the author is member A, and grouping and Hide unlinked are off.*

## Focus

Focus shows one record and its neighbours, and fades everything else.

- **Enter it** by double-clicking a record, or by selecting one and pressing `Enter`.
  The neighbours are the records one edge away, read both ways (`focusSet` in `src/view.mts`).
- **A breadcrumb** appears above the graph: `All records › Commitment: ...`.
  Each step is a button.
  Focusing again from inside a focus adds a step, and clicking a step goes back to it.
- **Walk the neighbours** with the arrow keys.
  They step in a fixed order, by label and then by id, so the order never shifts between refreshes (`neighbourOrder`).
- **Leave it** with `Backspace` (one step back) or `Esc` (clear and fit).

![A record and its neighbours in focus, with the breadcrumb above the graph.](../images/focus-light.png)

*A commitment in focus: its neighbours stay at full strength, the rest of the graph fades, and the breadcrumb names the step.*

Groups are not focused: a double-click on a counted group does nothing.
Click it to open it first.
