/**
 * Everything the inspector knows about one hApp, in one place. The core
 * (server, graph, view, types and the page) reads roles, cells, actions and
 * links from the conductor and knows no app; an adapter adds what the
 * conductor cannot give: the names of entry and link types (an action carries
 * only their indexes), labels for the roles, the page's title and the role it
 * opens on. Without one, the inspector still works and shows types by index
 * (`genericAdapter`).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { enumVariants, type ZomeNames } from './types.mts';

export type { ZomeNames } from './types.mts';

export type InspectorAdapter = {
  title: string;
  /** Per role name, as the hApp manifest calls it: a label and an optional colour. */
  roles: Record<string, { label: string; colour?: string }>;
  /** The role the entry graph opens on; the first role otherwise. */
  defaultRole?: string;
  zomeNames: ZomeNames;
};

/** What the page is sent: the adapter without its functions. */
/** `demo` is set by the server, never by an adapter: the page marks itself as showing bundled data. */
export type InspectorConfig = Omit<InspectorAdapter, 'zomeNames'> & { demo?: boolean };

export const genericAdapter: InspectorAdapter = { title: 'Conductor inspector', roles: {}, zomeNames: () => null };

export function roleLabel(adapter: Pick<InspectorAdapter, 'roles'>, role: string): string {
  return adapter.roles[role]?.label ?? role;
}

export function configOf(adapter: InspectorAdapter): InspectorConfig {
  const { zomeNames: _names, ...config } = adapter;
  return config;
}

/** The first of several name sources that knows the zome, so fragments and source readers combine. */
export function composeZomeNames(...sources: ZomeNames[]): ZomeNames {
  return (zome) => {
    for (const source of sources) {
      const names = source(zome);
      if (names) return names;
    }
    return null;
  };
}

/**
 * Type names read from integrity zome source: for a zome named `<crate>_integrity`
 * or `<crate>`, the `pub enum EntryTypes` and `pub enum LinkTypes` of
 * `<dir>/<crate>/src/lib.rs`, in declaration order. A zome with no such file is
 * unknown (null), and the page shows it by index.
 */
export function zomeNamesFromSource(dir: string): ZomeNames {
  return (zome) => {
    const file = join(dir, zome.replace(/_integrity$/, ''), 'src', 'lib.rs');
    if (!existsSync(file)) return null;
    const source = readFileSync(file, 'utf8');
    return { entries: enumVariants(source, 'EntryTypes'), links: enumVariants(source, 'LinkTypes') };
  };
}
