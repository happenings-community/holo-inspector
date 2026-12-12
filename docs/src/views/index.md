# The views

The page is one screen with three columns: the network and one member's source chain on the left, the entry graph in the middle, and the detail of whatever you selected on the right.
The pages of this chapter take them one at a time.

| Page | What it covers |
| --- | --- |
| [The whole page](overview.md) | the header, the three columns, Live, themes |
| [The entry graph](entry-graph.md) | nodes, edges, the clustered layout, groups, auto-fit and zoom |
| [Search, filters and focus](search-filters-focus.md) | finding a record, narrowing the graph, walking neighbours |
| [Record detail](record-detail.md) | the panel on the right |
| [Source chain](source-chain.md) | one member's actions, newest first |
| [Network](network.md) | cells by role and the peers each holds |

## About the screenshots

Every shot was taken by `scripts/screenshots.mts` from the demo data, at 1440 by 900 pixels.
The data is two members, called member A and member B on the page, on two DNAs.
Each screenshot also exists in a dark theme, next to the light one, as `docs/src/images/<name>-dark.png`.

The page marks demo data with a `demo data` badge beside its title.
In the demo the validation badges read `not seen` for most actions, because the bundled capture keeps only the first 30 integrated ops of each cell.
A live conductor shows the real state (see [Record detail](record-detail.md)).
