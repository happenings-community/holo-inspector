/**
 * The inspector's HTTP server. It reads each conductor (one per member, or one
 * for every member) through its admin websocket and serves the graph page.
 * Read-only: it never grants, installs or changes anything.
 *
 * Runs under Node, not Bun: @holochain/client's AdminWebsocket handshake fails
 * under Bun ("Expected 101").
 */
import { AdminWebsocket, encodeHashToBase64 } from '@holochain/client';
import { existsSync, readFileSync } from 'node:fs';
import { createServer as createHttpServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import * as nodeModule from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cellKey, dumpOf, inspectorView, type InspectorCapture } from './capture.mts';
import { dnaNames, networkGraph, roleGraph, type CellDump, type GraphOptions } from './graph.mts';
import { topology } from './topology.mts';
import { zomeTypes, type ZomeTypes } from './types.mts';
import { configOf, genericAdapter, type InspectorAdapter, type InspectorConfig } from './adapter.mts';

// Files are found relative to this module, never to the working directory, so the
// server runs the same from a checkout and from an installed package.
const HERE = dirname(fileURLToPath(import.meta.url));
const CYTOSCAPE = nodeModule.createRequire(import.meta.url).resolve('cytoscape/dist/cytoscape.min');
// The conductor checks the Origin header and Node's ws client sends none.
const ORIGIN = 'http://localhost';

/** The names the server answers to: the loopback address it binds, written the three usual ways. */
const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '[::1]'];

/**
 * Whether a `Host` header names this server: a loopback host on the port it listens on, and nothing else.
 * Refusing every other host is what stops DNS rebinding, where a page on another site resolves its own
 * name to 127.0.0.1 and then reads this server as if it were same-origin.
 */
export function isAllowedHost(host: string | undefined, port: number): boolean {
  if (host === undefined) return false;
  const h = host.toLowerCase();
  return LOOPBACK_HOSTS.some((name) => h === `${name}:${port}`);
}

/**
 * Whether an `Origin` header is this server's own page. Absent is allowed (browsers send none on a
 * same-origin GET, nor do curl or the MCP clients); present must be http:// plus an allowed host.
 */
export function isAllowedOrigin(origin: string | undefined, port: number): boolean {
  if (origin === undefined) return true;
  return LOOPBACK_HOSTS.some((name) => origin.toLowerCase() === `http://${name}:${port}`);
}

/** A conductor the inspector reads: an open admin websocket, or a port to connect to on demand. */
export type ConductorSource = AdminWebsocket | number;

type Network = InspectorCapture['network'];

/**
 * The app ids the page shows. One conductor keeps each app's own id; with one
 * conductor per member (hc-spin installs the same app id in each), the ids get
 * the conductor's number so the members stay apart.
 */
export function memberAppId(appId: string, conductor: number, conductors: number): string {
  return conductors > 1 ? `${appId}#${conductor + 1}` : appId;
}

/** Several conductors' network stats as one: their connections and relay URLs together. */
export function mergeNetworks(networks: Network[]): Network {
  const stats = networks.map((n) => n.transport_stats);
  return {
    transport_stats: {
      backend: [...new Set(stats.map((s) => s.backend))].join(', '),
      peer_urls: [...new Set(stats.flatMap((s) => s.peer_urls))],
      connections: stats.flatMap((s) => s.connections)
    }
  };
}

/** Everything the inspector shows, read through each admin API. */
async function capture(admins: AdminWebsocket[]): Promise<InspectorCapture> {
  const apps: InspectorCapture['apps'] = [];
  const cells: InspectorCapture['cells'] = {};
  const networks: Network[] = [];
  for (const [i, admin] of admins.entries()) {
    for (const app of await admin.listApps({})) {
      const appId = memberAppId(app.installed_app_id, i, admins.length);
      apps.push({ ...(app as unknown as InspectorCapture['apps'][number]), installed_app_id: appId, conductor: i + 1 });
      for (const [role, infos] of Object.entries(app.cell_info)) {
        for (const info of infos) {
          if (info.type !== 'provisioned' && info.type !== 'cloned') continue;
          cells[cellKey(appId, role, info)] = (await admin.dumpFullState({
            cell_id: info.value.cell_id
          })) as unknown as InspectorCapture['cells'][string];
        }
      }
    }
    networks.push((await admin.dumpNetworkStats()) as unknown as Network);
  }
  return { apps, cells, network: mergeNetworks(networks), takenAt: Date.now() };
}

/** Per DNA hash, its integrity zomes' type names, read once: the DNAs do not change while the stack runs. Clones of a role each have their own hash. */
const typesByDna = new Map<string, ZomeTypes>();
async function typesFor(admin: AdminWebsocket, dnaHash: string, cellId: unknown, adapter: InspectorAdapter): Promise<ZomeTypes> {
  const known = typesByDna.get(dnaHash);
  if (known) return known;
  // The zome names and their order come from the conductor; only their type names come from the adapter.
  const def = (await admin.getDnaDefinition(cellId as never)) as unknown as { integrity_zomes: Array<[string, unknown]> };
  const types = zomeTypes(def.integrity_zomes.map(([name]) => name), adapter.zomeNames);
  typesByDna.set(dnaHash, types);
  return types;
}

/** What `/api/graph` answers: the summary, the network of cells and one record graph per DNA. */
export type GraphState = {
  summary: ReturnType<typeof inspectorView>;
  network: ReturnType<typeof networkGraph>;
  /** Conductors, apps, cells and DHT spaces, from the apps alone. */
  topology: ReturnType<typeof topology>;
  roles: Record<string, ReturnType<typeof roleGraph>>;
  /** Whether private entries' content is in `roles`. False unless the request asked for it (`/api/graph?private=1`). */
  showPrivate: boolean;
};

/**
 * The graph page's data from a capture: the network of cells, then one record
 * graph per DNA (per DHT), named by role or, for a clone, by clone id
 * (`dnaNames`). `typesOf` reads a DNA's zome types from one of its cells.
 * Private entries come without their content unless `options.showPrivate`.
 */
export async function graphFromCapture(
  c: InspectorCapture,
  typesOf: (role: string, cellId: unknown, dnaHash: string) => Promise<ZomeTypes>,
  options: GraphOptions = {}
): Promise<GraphState> {
  const cells = c.apps.flatMap((app) =>
    Object.entries(app.cell_info).flatMap(([role, infos]) =>
      infos.flatMap((i) => {
        const dump = dumpOf(c, app.installed_app_id, role, i);
        if (!i.value.cell_id || !dump) return [];
        return [
          {
            appId: app.installed_app_id,
            role,
            cloneId: i.value.clone_id ?? null,
            dnaHash: encodeHashToBase64(i.value.cell_id[0]),
            cellId: i.value.cell_id,
            agentKey: app.agent_pub_key,
            dump: dump as unknown as CellDump
          }
        ];
      })
    )
  );
  const names = dnaNames(cells);
  const roles: GraphState['roles'] = {};
  for (const [dnaHash, name] of names) {
    const ofDna = cells.filter((x) => x.dnaHash === dnaHash);
    const { role, cloneId } = ofDna[0];
    roles[name] = roleGraph(name, ofDna, await typesOf(role, ofDna[0].cellId, dnaHash), { baseRole: role, cloneId }, options);
  }
  return { summary: inspectorView(c), network: networkGraph(cells), topology: topology(c), roles, showPrivate: options.showPrivate === true };
}

/** The graph page's data, read from the conductors. */
async function graphState(admins: AdminWebsocket[], adapter: InspectorAdapter, options: GraphOptions): Promise<GraphState> {
  const c = await capture(admins);
  return graphFromCapture(c, (_role, cellId, dnaHash) => typesFor(admins[0], dnaHash, cellId, adapter), options);
}

/**
 * The inspector page on 127.0.0.1 only: `/` is the page, `/api/graph` its
 * data, `/vendor/cytoscape.min.js` the pinned graph library, so it runs offline.
 * A conductor given by port is connected on the first request that needs it,
 * and again after it drops, so the server can start before the conductors do.
 */
export function serveInspector(sources: ConductorSource[], port: number, adapter: InspectorAdapter = genericAdapter): Server {
  const open = new Map<number, AdminWebsocket>();
  const admins = () =>
    Promise.all(
      sources.map(async (s, i) => {
        if (typeof s !== 'number') return s;
        const known = open.get(i);
        if (known) return known;
        const ws = await AdminWebsocket.connect({ url: new URL(`ws://localhost:${s}`), wsClientOptions: { origin: ORIGIN } });
        ws.client.socket.addEventListener('close', () => open.delete(i));
        open.set(i, ws);
        return ws;
      })
    );
  return serveGraph((options) => admins().then((a) => graphState(a, adapter, options)), port, configOf(adapter));
}

/**
 * The HTTP side alone: serves the page, the view module and the graph library,
 * and answers `/api/graph` with whatever `readGraph` returns. Live mode reads
 * conductors; demo mode (demo.mts) returns a bundled capture.
 * `/api/graph` leaves private entries' content out; `/api/graph?private=1` asks for it.
 */
export function serveGraph(readGraph: (options: GraphOptions) => Promise<GraphState>, port: number, config: InspectorConfig): Server {
  // The page's pure view logic. Built (dist), it is plain JavaScript next to this module and is served as it is;
  // from a checkout it is TypeScript, served with its types stripped by Node itself (node:module, Node 22.13+).
  const viewModule = () => {
    const built = join(HERE, 'view.mjs');
    if (existsSync(built)) return readFileSync(built, 'utf8');
    return (nodeModule as unknown as { stripTypeScriptTypes: (src: string) => string }).stripTypeScriptTypes(
      readFileSync(join(HERE, 'view.mts'), 'utf8')
    );
  };
  // Read on every request, so an edit to the page shows on reload without restarting the conductor.
  const page = () => readFileSync(join(HERE, 'page', 'inspector.html'));
  const send = (res: ServerResponse, type: string, body: string | Buffer) =>
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
  const server = createHttpServer((req, res) => {
    const { port: listening } = server.address() as AddressInfo;
    const refuse = (why: string) => res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end(`403 ${why}\n`);
    if (!isAllowedHost(req.headers.host, listening)) return refuse('Host not allowed: this server answers on 127.0.0.1, localhost and [::1] only');
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;
    if (path.startsWith('/api/') && !isAllowedOrigin(req.headers.origin, listening)) return refuse('cross-site Origin not allowed');
    if (path === '/' || path === '/index.html') return send(res, 'text/html; charset=utf-8', page());
    if (path === '/vendor/cytoscape.min.js') return send(res, 'text/javascript', readFileSync(CYTOSCAPE));
    if (path === '/inspector-view.js') return send(res, 'text/javascript', viewModule());
    if (path === '/api/config') return send(res, 'application/json', JSON.stringify(config));
    if (path === '/api/graph') {
      readGraph({ showPrivate: url.searchParams.get('private') === '1' })
        .then((g) => send(res, 'application/json', JSON.stringify(g)))
        .catch((e) => res.writeHead(502).end(e instanceof Error ? e.message : String(e)));
      return;
    }
    res.writeHead(404).end();
  });
  server.listen(port, '127.0.0.1');
  return server;
}
