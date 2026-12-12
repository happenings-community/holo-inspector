/**
 * Demo mode: the inspector over a capture bundled in the package (src/demo),
 * with no conductor and no admin port. The capture is a real one, taken from a
 * Holochain 0.7 sandbox after a completed exchange and four cancelled ones, two
 * members on two DNAs; src/demo/meta.json holds the type names and role labels
 * a live run would get from an adapter. The page marks itself "demo data".
 * The capture's CapGrant secrets are replaced by zeros of the same length, so the
 * package ships no working capability secret. Private entries are hidden by
 * default here as in a live run (`/api/graph?private=1` shows them).
 */
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configOf, type InspectorAdapter, type InspectorConfig } from './adapter.mts';
import type { InspectorCapture } from './capture.mts';
import { graphFromCapture, serveGraph, type GraphState } from './server.mts';
import type { GraphOptions } from './graph.mts';
import type { ZomeTypes } from './types.mts';

const DEMO_DIR = join(dirname(fileURLToPath(import.meta.url)), 'demo');

/** When the bundled capture was taken (ms since the epoch), so the page shows it as it was. */
export const DEMO_TAKEN_AT = Date.UTC(2026, 10, 2, 12, 0);

type DemoMeta = { adapter: Omit<InspectorConfig, 'demo'>; zomes: Record<string, ZomeTypes> };

/** JSON with byte arrays stored as `{"$bytes": base64}`, read back as `Uint8Array`. */
export function parseWithBytes(raw: string): unknown {
  return JSON.parse(raw, (_key, value) =>
    value && typeof value === 'object' && typeof value.$bytes === 'string' ? new Uint8Array(Buffer.from(value.$bytes, 'base64')) : value
  );
}

export function demoCapture(): InspectorCapture {
  const { apps, cells, network } = parseWithBytes(readFileSync(join(DEMO_DIR, 'capture.json'), 'utf8')) as Omit<InspectorCapture, 'takenAt'>;
  return { apps, cells, network, takenAt: DEMO_TAKEN_AT };
}

function demoMeta(): DemoMeta {
  return JSON.parse(readFileSync(join(DEMO_DIR, 'meta.json'), 'utf8')) as DemoMeta;
}

/** The demo's adapter: title, role labels and colours. Its type names are in the bundled meta. */
export function demoAdapter(): InspectorAdapter {
  return { ...demoMeta().adapter, zomeNames: () => null };
}

/** What `/api/graph` answers in demo mode; private entries come without their content unless asked for. */
export function demoGraph(options: GraphOptions = {}): Promise<GraphState> {
  const { zomes } = demoMeta();
  return graphFromCapture(demoCapture(), async (role) => zomes[role] ?? [], options);
}

/** The inspector page on 127.0.0.1 over the bundled capture, marked as demo data. */
export function serveDemo(port: number): Server {
  return serveGraph(demoGraph, port, { ...configOf(demoAdapter()), demo: true });
}
