/**
 * The conductor topology: which apps run, which roles they declare, which
 * cells those roles became (provisioned or cloned) and which DHT space each
 * cell joins. Read from `listApps` alone, plus each cell's `peer_dump` for the
 * peer count where the capture has one, so it stays cheap at hundreds of clones.
 * Pure, so it is unit-tested on captures from a real 0.7 conductor.
 *
 * A DHT is named by its DNA hash (code, network seed and properties), so a
 * space holds every cell with that hash, whichever app or conductor it comes
 * from. A role name is not a DHT: two apps may each have a role of the same
 * name with different hashes, and one role may be cloned into many hashes.
 */
import { cellKey, type InspectorCapture } from './capture.mts';
import { dnaNames, kitsuneAgent } from './graph.mts';

type Bytes = Uint8Array;
const b64 = (hash: Bytes) => `u${Buffer.from(hash).toString('base64url')}`;

export type TopologyConductor = {
  /** Its position among the admin ports the inspector was given, from 1. */
  index: number;
  apps: string[];
};

export type TopologyApp = {
  id: string;
  conductor: number;
  agentKey: string;
  status: string;
  roles: string[];
};

export type TopologyCell = {
  /** `cellKey`: `${app id}/${role}/${clone id | 'provisioned'}`, the id of the same cell in the network graph. */
  id: string;
  appId: string;
  role: string;
  kind: 'provisioned' | 'cloned';
  cloneId: string | null;
  enabled: boolean;
  /** The DHT space it joins. */
  dnaHash: string;
};

export type TopologySpace = {
  dnaHash: string;
  /** The key of this DNA's record graph, from `dnaNames`: the role, or the clone id (`group.0`). */
  name: string;
  /** The role (never a clone id) the first cell of this space was installed under. */
  role: string;
  /** The clone id when the first cell is a clone, else null. */
  cloneId: string | null;
  networkSeed: string | null;
  /** The DNA properties, base64, or null when empty. */
  properties: string | null;
  /** Ids of the local cells in this space, sorted. */
  cells: string[];
  /** Ids of the apps that have a cell here, sorted. */
  apps: string[];
  /** Agents the local cells know here that are not a local agent themselves. */
  peers: number;
};

export type Topology = {
  conductors: TopologyConductor[];
  apps: TopologyApp[];
  cells: TopologyCell[];
  spaces: TopologySpace[];
};

/** The conductor an app was read from: its `conductor` when the server set it, else the `#n` of a member id, else the first. */
function conductorOf(app: { installed_app_id: string; conductor?: number }): number {
  if (typeof app.conductor === 'number') return app.conductor;
  const n = /#(\d+)$/.exec(app.installed_app_id)?.[1];
  return n ? Number(n) : 1;
}

function propertiesOf(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  if (v instanceof Uint8Array) return v.length ? Buffer.from(v).toString('base64') : null;
  return typeof v === 'string' ? v : JSON.stringify(v);
}

type Mods = { network_seed?: string; properties?: unknown };

export function topology(capture: Pick<InspectorCapture, 'apps' | 'cells'>): Topology {
  const apps: TopologyApp[] = [];
  const cells: TopologyCell[] = [];
  const modifiers = new Map<string, { networkSeed: string | null; properties: string | null }>();
  for (const app of [...capture.apps].sort((a, b) => a.installed_app_id.localeCompare(b.installed_app_id))) {
    apps.push({
      id: app.installed_app_id,
      conductor: conductorOf(app),
      agentKey: b64(app.agent_pub_key),
      status: app.status.type,
      roles: Object.keys(app.cell_info).sort()
    });
    for (const [role, infos] of Object.entries(app.cell_info)) {
      for (const info of infos) {
        const cellId = info.value.cell_id;
        if ((info.type !== 'provisioned' && info.type !== 'cloned') || !cellId) continue;
        const dnaHash = b64(cellId[0]);
        const mods = (info.value as { dna_modifiers?: Mods }).dna_modifiers;
        if (!modifiers.has(dnaHash)) modifiers.set(dnaHash, { networkSeed: mods?.network_seed ?? null, properties: propertiesOf(mods?.properties) });
        cells.push({
          id: cellKey(app.installed_app_id, role, info),
          appId: app.installed_app_id,
          role,
          kind: info.type,
          cloneId: info.value.clone_id ?? null,
          enabled: (info.value as { enabled?: boolean }).enabled ?? true,
          dnaHash
        });
      }
    }
  }
  const conductors = [...new Set(apps.map((a) => a.conductor))]
    .sort((a, b) => a - b)
    .map((index) => ({ index, apps: apps.filter((a) => a.conductor === index).map((a) => a.id) }));

  const names = dnaNames(cells);
  const localAgents = new Set(capture.apps.map((a) => kitsuneAgent(a.agent_pub_key)));
  const spaces: TopologySpace[] = [...names].map(([dnaHash, name]) => {
    const members = cells.filter((c) => c.dnaHash === dnaHash);
    const known = new Set<string>();
    for (const c of members) {
      const dump = capture.cells[c.id] ?? (c.kind === 'provisioned' ? capture.cells[`${c.appId}/${c.role}`] : undefined);
      for (const p of (dump?.peer_dump?.peers ?? []) as Array<{ kitsune_agent: string }>) if (!localAgents.has(p.kitsune_agent)) known.add(p.kitsune_agent);
    }
    return {
      dnaHash,
      name,
      role: members[0].role,
      cloneId: members[0].cloneId,
      ...modifiers.get(dnaHash)!,
      cells: members.map((c) => c.id).sort(),
      apps: [...new Set(members.map((c) => c.appId))].sort(),
      peers: known.size
    };
  });
  return { conductors, apps, cells, spaces };
}
