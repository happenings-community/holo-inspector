# Record detail

![A record selected: its detail panel with revisions, fields and neighbours.](../images/record-detail-light.png)

*A commitment selected: the detail panel gives its identity, the action that created it, its two revisions, what it points at and what points at it, and its entry.*

Click a record, an agent or an edge, a row in the source chain, or a link in the panel itself, and the right column shows it.
The graph keeps the selection highlighted.

## A record

- **Type, with a `deleted` badge** when the record was deleted.
- **Label, Hash and Author.** The hash and the author each have a `copy` button.
  The author reads `member A` or `member B` when the key is one of the conductor's members.
- **Created.** The time of the `Create` action, in your locale.
- **Validation.** A badge for the record's latest revision: `integrated`, `validation limbo`, `integration limbo` or `not seen`.
  The page takes the furthest state any cell shows for the action's op (`validationIndex` in `src/graph.mts`).
  `not seen` means no cell lists an op for that action, as integrated or in a limbo.
- **Action header (Create).** The action's type, its sequence number in its author's chain and its timestamp.
- **Revisions, oldest first.** The `Create` and every `Update`, each with its hash, author, time and validation badge.
- **Points at** and **Pointed at by.** The edges that leave and enter the record, each naming the field or link type, with a `deleted` badge on a deleted link.
  A name is a link: click it to select and centre that record.
- **Entry, latest revision.** The entry as JSON, with keys, strings, numbers and Holochain hashes (`uhC...`) coloured apart and a `copy` button for the whole entry.

## An edge

A selected edge shows whether it is a link (with its link type) or an entry field (with the field name), its two ends as links, and its state: `live` or `deleted`.

## An agent

An agent shows the same identity block and its own action header.
It has no entry to show.

## A group

Clicking a counted group opens it: its records join the graph.
It is not selected, so it has no detail of its own.

## Reading validation on a live conductor

The inspector asks for the conductor's full state dump.
A freshly written action sits in a limbo until its op is validated and integrated, so you can watch a record go from `validation limbo` to `integrated` with Live on.
The `0 ops in limbo` line in the [network panel](network.md) sums the limbo counts across the cells.
