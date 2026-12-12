# Adapters

An adapter is everything the conductor cannot tell the inspector.
The conductor gives roles, cells, actions and links.
It does not give the names of entry and link types, because an action carries only their indexes, and it knows nothing of how your app wants its roles labelled.
An adapter supplies those, in one object.

Without an adapter the inspector still works.
Types show by index, such as `zome_resource #2` for an entry and `zome_resource link 3` for a link, and roles show under their manifest names.

## The contract

The contract is in `src/adapter.mts` and `src/types.mts`.

```ts
type ZomeNames = (zome: string) => { entries: string[]; links: string[] } | null;

type InspectorAdapter = {
  title: string;
  /** Per role name, as the hApp manifest calls it: a label and an optional colour. */
  roles: Record<string, { label: string; colour?: string }>;
  /** The role the entry graph opens on; the first role otherwise. */
  defaultRole?: string;
  zomeNames: ZomeNames;
};
```

- **`title`** is the page's title and heading.
- **`roles`** labels and colours roles, keyed by the name the hApp manifest gives them.
  A role missing from the map shows under its manifest name, in a colour from the page's palette.
- **`defaultRole`** is the DNA the entry graph opens on.
- **`zomeNames`** is called once per integrity zome, with the zome name the DNA definition gives.
  It returns that zome's `EntryTypes` and `LinkTypes` variant names **in declaration order**, because the action carries only the index.
  `null` means unknown, and the page falls back to `zome #index` for that zome.

The server calls `zomeNames` once per role, using the first cell it finds, and keeps the result for the life of the process: the DNAs do not change while a stack runs.
The zome names and their order come from the conductor (`getDnaDefinition`); only the type names come from the adapter.

The page receives the adapter without `zomeNames`, as `InspectorConfig` from `/api/config` (`configOf`).
So an adapter can read source files on the server and never ships them to the browser.

## `genericAdapter`

```ts
export const genericAdapter: InspectorAdapter = { title: 'Conductor inspector', roles: {}, zomeNames: () => null };
```

It is the floor every hApp gets with no adapter, and what `--adapter` defaults to.

## `zomeNamesFromSource(dir)`

Reads type names from your integrity zomes' Rust source.
For a zome named `<crate>_integrity`, or just `<crate>`, it opens `<dir>/<crate>/src/lib.rs` and reads the variants of `pub enum EntryTypes` and `pub enum LinkTypes`, in declaration order.
Attribute and comment lines inside the enum are skipped.
A zome with no such file is unknown (`null`).

So with a layout like this, point it at the `integrity` directory:

```text
dnas/my_dna/zomes/integrity/offers/src/lib.rs        # zome "offers_integrity"
dnas/my_dna/zomes/integrity/requests/src/lib.rs      # zome "requests_integrity"
```

```ts
zomeNamesFromSource('./dnas/my_dna/zomes/integrity')
```

The match is by name only.
A hApp whose zome names differ from their crate directory names is not covered: see [Limits and roadmap](limits-and-roadmap.md).

## `composeZomeNames(...sources)`

Tries each name source in turn and returns the first that knows the zome.
It is how fragments and source readers combine.

## The hREA fragment

Several hApps embed the same hREA DNA, so its tables live in the package once, as a ready fragment: `holo-inspector/hrea` (`src/fragments/hrea.mts`).
It exports:

- `HREA_ZOME`, the integrity zome name, `hrea_integrity`;
- `HREA_ENTRY_TYPES` and `HREA_LINK_TYPES`, the names in declaration order;
- `hreaFragment`, the zome and its two lists;
- `hreaZomeNames`, a ready `ZomeNames` that knows that zome and no other.

The tables were taken from hREA `happ-0.5.0-beta.1`, `dnas/hrea/zomes/integrity/hrea/src/lib.rs`.
This is the one file in the package that names hREA.

## A worked example: TypeScript

`inspector.config.ts` in your hApp's repository:

```ts
import { composeZomeNames, zomeNamesFromSource, type InspectorAdapter } from 'holo-inspector';
import { hreaZomeNames } from 'holo-inspector/hrea';

const adapter: InspectorAdapter = {
  title: 'My hApp inspector',
  roles: {
    my_role: { label: 'My app', colour: '#4720b7' },
    hrea: { label: 'hREA', colour: '#0ea5e9' }
  },
  defaultRole: 'my_role',
  zomeNames: composeZomeNames(hreaZomeNames, zomeNamesFromSource('./dnas/my_dna/zomes/integrity'))
};

export default adapter;
```

```bash
node bin/holo-inspector.mts --admin 41001 --adapter ./inspector.config.ts
```

The file may export the adapter as `default`, or as a named export called `adapter`.
Node runs the file itself, so it must be plain erasable TypeScript, with no enums and no namespaces, and it needs Node 22.18 or later (or `--experimental-strip-types`).
The relative `./dnas/...` path in `zomeNamesFromSource` is resolved from the directory you start the command in.
From a checkout, import the helpers by path (`../holo-inspector/src/adapter.mts`) instead of by package name.

A function can also be written by hand when the names come from somewhere else:

```ts
zomeNames: (zome) =>
  zome === 'zome_resource' ? { entries: ['EconomicResource', 'ResourceSpecification'], links: ['AllResources'] } : null
```

## A worked example: JSON

```json
{
  "title": "My hApp inspector",
  "roles": {
    "my_role": { "label": "My app", "colour": "#4720b7" },
    "hrea": { "label": "hREA", "colour": "#0ea5e9" }
  },
  "defaultRole": "my_role"
}
```

```bash
node bin/holo-inspector.mts --admin 41001 --adapter ./inspector.config.json
```

JSON cannot carry a function, so a JSON adapter gets the generic `zomeNames`: it labels and colours roles and sets the title, and types still show by index.
Use a TypeScript or JavaScript file to name the types.

## What the loader checks

`adapterFromModule` in `src/cli.mts` refuses a file whose export has no string `title` or no `roles` object, and one whose `zomeNames` is not a function.
It stops the command with a message that names the file, and exit code 1.
