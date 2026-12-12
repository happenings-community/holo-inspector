/**
 * The command line of `holo-inspector`, as pure functions: arguments in, a
 * decision out. bin/holo-inspector.mts is the thin shell that reads files,
 * starts the server and opens the browser.
 */
import { parseArgs as nodeParseArgs } from 'node:util';
import { genericAdapter, type InspectorAdapter } from './adapter.mts';

export const HELP = `holo-inspector: inspect a running Holochain 0.7 conductor in the browser.

Usage:
  holo-inspector --admin <ports> [--adapter <file>] [--port <n>] [--no-open]
  holo-inspector --demo [--port <n>] [--no-open]

Options:
  --admin <ports>    Admin ports of the conductors to read, comma separated (required, unless --demo).
  --adapter <file>   A TypeScript or JSON module exporting an InspectorAdapter
                     (title, roles, defaultRole, zomeNames). Default: the generic adapter.
  --port <n>         Port to serve the page on. Default: a free port.
  --demo             Serve a capture bundled with the package, no conductor needed.
                     The page is marked "demo data". Cannot be combined with --admin or --adapter.
  --no-open          Print the URL, do not open the browser.
  --help             Show this help.

Needs Node 22 or later. Read-only: it never grants, installs or changes anything.
`;

export type Command =
  | { kind: 'help' }
  | { kind: 'error'; message: string }
  | { kind: 'run'; admin: number[]; adapter: string | null; port: number | null; open: boolean; demo: boolean };

/** "41001,41002" as ports, in order; anything else throws. */
export function parsePortList(raw: string | undefined): number[] {
  if (!raw || !raw.trim()) return [];
  return raw.split(',').map((part) => {
    const n = Number(part.trim());
    if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`--admin must list port numbers, got "${raw}"`);
    return n;
  });
}

/** The command that opens a URL in the default browser, with the URL appended; null where the platform has none. */
export function openCommand(platform: string): string[] | null {
  if (platform === 'linux') return ['xdg-open'];
  if (platform === 'darwin') return ['open'];
  if (platform === 'win32') return ['cmd', '/c', 'start', ''];
  return null;
}

/** The command line (without `node` and the script) as a decision. */
export function parseCommand(argv: string[]): Command {
  let values;
  try {
    ({ values } = nodeParseArgs({
      args: argv,
      options: {
        admin: { type: 'string' },
        adapter: { type: 'string' },
        port: { type: 'string' },
        demo: { type: 'boolean' },
        'no-open': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' }
      },
      allowPositionals: false
    }));
  } catch (e) {
    return { kind: 'error', message: e instanceof Error ? e.message : String(e) };
  }
  if (values.help) return { kind: 'help' };
  try {
    const port = values.port === undefined ? null : Number(values.port);
    if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) {
      return { kind: 'error', message: `--port must be a port number, got "${values.port}"` };
    }
    if (values.demo) {
      if (values.admin !== undefined || values.adapter !== undefined) {
        return { kind: 'error', message: '--demo serves bundled data and cannot be combined with --admin or --adapter' };
      }
      return { kind: 'run', admin: [], adapter: null, port, open: !values['no-open'], demo: true };
    }
    const admin = parsePortList(values.admin);
    if (admin.length === 0) return { kind: 'error', message: '--admin is required: the admin ports of the conductors, e.g. --admin 41001,41002 (or --demo)' };
    return { kind: 'run', admin, adapter: values.adapter ?? null, port, open: !values['no-open'], demo: false };
  } catch (e) {
    return { kind: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * An adapter from what an adapter file exports: the default export, or a named
 * `adapter`. A JSON file cannot carry `zomeNames`, so it gets the generic one.
 */
export function adapterFromModule(mod: unknown, source: string): InspectorAdapter {
  const record = (mod ?? {}) as Record<string, unknown>;
  const candidate = (record.default ?? record.adapter ?? mod) as Partial<InspectorAdapter> | null;
  if (!candidate || typeof candidate !== 'object' || typeof candidate.title !== 'string' || typeof candidate.roles !== 'object' || candidate.roles === null) {
    throw new Error(`${source} must export an InspectorAdapter: { title: string, roles: {...}, defaultRole?, zomeNames? }`);
  }
  if (candidate.zomeNames !== undefined && typeof candidate.zomeNames !== 'function') {
    throw new Error(`${source}: zomeNames must be a function, (zome) => { entries, links } | null`);
  }
  return { ...(candidate as InspectorAdapter), zomeNames: candidate.zomeNames ?? genericAdapter.zomeNames };
}
