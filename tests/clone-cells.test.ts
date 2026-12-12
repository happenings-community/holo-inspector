import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cellKey, inspectorView, type InspectorCapture } from '../src/capture.mts';
import { demoCapture } from '../src/demo.mts';
import { dnaNames, networkGraph } from '../src/graph.mts';
import { graphFromCapture } from '../src/server.mts';

// A capture from a real 0.7 conductor, Nondominium: `group` and `ndo` each have a provisioned cell and clones.
const fixture = JSON.parse(readFileSync(join(import.meta.dir, 'fixtures', 'inspector-nondominium.json'), 'utf8'), (_k, v) =>
  v && typeof v === 'object' && typeof v.$bytes === 'string' ? new Uint8Array(Buffer.from(v.$bytes, 'base64')) : v
) as Omit<InspectorCapture, 'takenAt'>;
const capture: InspectorCapture = { ...fixture, takenAt: 0 };
const graph = await graphFromCapture(capture, async () => []);

describe('clone cells in the Nondominium capture', () => {
  it('lists every cell of the app: provisioned ones and clones', () => {
    const cells = inspectorView(capture).members[0].cells;
    expect(cells.length).toBe(8);
    expect(cells.filter((c) => c.cloneId).map((c) => c.cloneId).sort()).toEqual(['group.0', 'group.1', 'ndo.0']);
    expect(new Set(cells.map((c) => c.dnaHash)).size).toBe(8);
  });

  it('keys a cell by app, role and clone id, or provisioned', () => {
    const infos = Object.values(capture.apps[0].cell_info).flat();
    const keys = infos.map((i) => cellKey('nondominium', 'x', i));
    expect(keys.filter((k) => k.endsWith('/provisioned')).length).toBe(5);
    expect(keys).toContain('nondominium/x/group.1');
  });

  it('draws one record graph per DNA, clones apart', () => {
    expect(Object.keys(graph.roles).sort()).toEqual(['group', 'group.0', 'group.1', 'hrea', 'lobby', 'ndo', 'ndo.0', 'nondominium']);
    expect(graph.roles['group.0'].baseRole).toBe('group');
    expect(graph.roles['group.0'].cloneId).toBe('group.0');
    expect(graph.roles.group.cloneId).toBeNull();
  });

  it('draws a node per cell and never links cells of different DNA hashes', () => {
    expect(graph.network.nodes.length).toBe(8);
    expect(new Set(graph.network.nodes.map((n) => n.id)).size).toBe(8);
    const hashOf = new Map(graph.network.nodes.map((n) => [n.id, n.dnaHash]));
    for (const e of graph.network.edges) expect(hashOf.get(e.source)).toBe(hashOf.get(e.target));
  });
});

describe('peers match within one DHT', () => {
  const dump = (peer: string) => ({ source_chain_dump: { records: [], published_ops_count: 0 }, integration_dump: { validation_limbo: [], integration_limbo: [], integrated: [] }, peer_dump: { peers: [{ kitsune_agent: peer }] } });
  it('does not join two clones of a role even when the agent is the same', () => {
    const agent = new Uint8Array(39).fill(7);
    const kit = networkGraph([{ appId: 'a', role: 'g', dnaHash: 'h1', agentKey: agent, dump: dump('x') }]).nodes.length;
    expect(kit).toBe(1);
    const mk = (cloneId: string | null, dnaHash: string, peer: string) => ({ appId: 'a', role: 'g', cloneId, dnaHash, agentKey: agent, dump: dump(peer) });
    const probe = networkGraph([mk(null, 'h1', 'x')]);
    expect(probe.edges).toEqual([]);
    expect(dnaNames([mk('g.0', 'h1', 'x'), mk('g.0', 'h2', 'x')]).size).toBe(2);
    expect([...dnaNames([mk('g.0', 'h1', 'x'), mk('g.0', 'h2', 'x')]).values()].every((n) => n.startsWith('g.0'))).toBe(true);
  });
});

describe('an old capture, keyed `${appId}/${role}`', () => {
  it('reads each as the provisioned cell: same cell count as before', async () => {
    const demo = demoCapture();
    expect(Object.keys(demo.cells).every((k) => k.split('/').length === 2)).toBe(true);
    expect(inspectorView(demo).members.map((m) => m.cells.length)).toEqual([2, 2]);
    const g = await graphFromCapture(demo, async () => []);
    expect(g.network.nodes.length).toBe(4);
    expect(Object.keys(g.roles).sort()).toEqual(['hrea', 'requests_and_offers']);
  });
});
