# Source chain

![One member's source chain, with an action picked and its record selected.](../images/source-chain-light.png)

*Member B's chain on the first DNA: the picked `CreateLink` action is highlighted, the graph shows the record it belongs to, and the detail panel describes it.*

The left column's lower half lists the actions on one member's source chain, newest first.
Its heading names the member, the DNA and the number of actions: `member B · Requests & Offers · 54 actions`.

## Whose chain

The chain follows your last choice:
- clicking a cell in the [network panel](network.md) shows that cell's member and DNA;
- picking an author in the toolbar shows that member's chain;
- with neither, it shows the first member's.

## A row

Each row shows the action's sequence number, its type (`Create`, `Update`, `Delete`, `CreateLink`, `DeleteLink` and so on), the entry type for an action that writes an entry, and the time.

- **A full-strength row** belongs to a record or a link on the graph.
  Click it to select that record, and the rows that belong to the selected record are highlighted.
- **A grey row** has no node on the graph, such as a capability grant.
  It cannot be selected.
- **A flash** marks a row that appeared since the last read.

A `CreateLink` row selects the record its link starts from.

## What the chain is made from

Each member's chain is read from that member's own cell: the records whose author is the member, newest sequence number first (`chains` in `roleGraph`, `src/graph.mts`).
