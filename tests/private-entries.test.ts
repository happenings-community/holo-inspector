import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type InspectorCapture } from '../src/capture.mts';
import { demoCapture, demoGraph } from '../src/demo.mts';
import { isPrivateEntryType } from '../src/graph.mts';
import { graphFromCapture, serveGraph, type GraphState } from '../src/server.mts';
import type { AddressInfo } from 'node:net';

// A capture from a real 0.7 conductor: Nondominium, whose person's private data is an app entry
// of a type declared visibility = "private". dumpFullState returns it to its author's cell, content and all.
const fixture = JSON.parse(readFileSync(join(import.meta.dir, 'fixtures', 'inspector-nondominium.json'), 'utf8'), (_k, v) =>
  v && typeof v === 'object' && typeof v.$bytes === 'string' ? new Uint8Array(Buffer.from(v.$bytes, 'base64')) : v
) as Omit<InspectorCapture, 'takenAt'>;
const capture: InspectorCapture = { ...fixture, takenAt: 0 };

const SECRETS = ['ALICE-SECRET-LEGAL-NAME', 'alice-secret@example.org', '555-0100-SECRET'];
const nodesOf = (g: GraphState) => Object.values(g.roles).flatMap((r) => r.nodes);

describe('isPrivateEntryType', () => {
  it('is true for a private app entry, a CapGrant and a CapClaim, false for a public app entry and agent keys', () => {
    expect(isPrivateEntryType({ App: { zome_index: 0, entry_index: 1, visibility: 'Private' } })).toBe(true);
    expect(isPrivateEntryType('CapGrant')).toBe(true);
    expect(isPrivateEntryType('CapClaim')).toBe(true);
    expect(isPrivateEntryType({ App: { zome_index: 0, entry_index: 0, visibility: 'Public' } })).toBe(false);
    expect(isPrivateEntryType({ App: { zome_index: 0, entry_index: 0 } })).toBe(false);
    expect(isPrivateEntryType('AgentPubKey')).toBe(false);
    expect(isPrivateEntryType(undefined)).toBe(false);
  });
});

describe('private entries in the Nondominium graph', () => {
  it('holds none of the private content with the defaults, in the whole serialized graph', async () => {
    const json = JSON.stringify(await graphFromCapture(capture, async () => []));
    for (const secret of SECRETS) expect(json).not.toContain(secret);
    expect(json).not.toContain('legal_name');
  });

  it('holds no CapGrant secret with the defaults or with private shown (a grant is not a node)', async () => {
    const secrets = new Set<string>();
    for (const dump of Object.values(fixture.cells)) {
      for (const r of dump.source_chain_dump.records as unknown as Array<{ entry?: { entry_type: string; entry: { constraint?: { value?: { secret?: Record<string, number> } } } } }>) {
        const s = r.entry?.entry_type === 'CapGrant' ? r.entry.entry.constraint?.value?.secret : undefined;
        if (s) secrets.add(Buffer.from(Object.values(s)).toString('base64'));
      }
    }
    expect(secrets.size).toBeGreaterThan(0);
    for (const showPrivate of [false, true]) {
      const json = JSON.stringify(await graphFromCapture(capture, async () => [], { showPrivate }));
      for (const s of secrets) expect(json).not.toContain(s);
    }
  });

  it('keeps the private record as a node marked private, with its type, hash, author and time, and no content', async () => {
    const g = await graphFromCapture(capture, async () => []);
    expect(g.showPrivate).toBe(false);
    const hidden = nodesOf(g).filter((n) => n.private);
    expect(hidden.length).toBe(1);
    const [n] = hidden;
    expect(n.kind).toBe('entry');
    expect(n.entryType).toBeTruthy();
    expect(n.id).toMatch(/^uhCkk/);
    expect(n.author).toMatch(/^uhCAk/);
    expect(n.createdAt).toMatch(/^\d{4}-/);
    expect(n.entry).toBeNull();
    expect(n.label).toBe('');
    expect(nodesOf(g).filter((x) => !x.private).every((x) => x.private === false)).toBe(true);
  });

  it('draws no edge out of a hidden private node, and marks its chain row private', async () => {
    const g = await graphFromCapture(capture, async () => []);
    for (const graph of Object.values(g.roles)) {
      const hidden = new Set(graph.nodes.filter((n) => n.private).map((n) => n.id));
      for (const e of graph.edges.filter((x) => x.via === 'field')) expect(hidden.has(e.source)).toBe(false);
      const rows = Object.values(graph.chains).flat().filter((a) => a.private);
      for (const row of rows) expect(JSON.stringify(row)).not.toContain('SECRET');
    }
    const chainRows = Object.values(g.roles).flatMap((r) => Object.values(r.chains).flat());
    expect(chainRows.some((a) => a.private && a.entryType === 'CapGrant')).toBe(true);
  });

  it('shows the content when private entries are asked for', async () => {
    const g = await graphFromCapture(capture, async () => [], { showPrivate: true });
    expect(g.showPrivate).toBe(true);
    const json = JSON.stringify(g);
    for (const secret of SECRETS) expect(json).toContain(secret);
    const n = nodesOf(g).find((x) => x.private)!;
    expect(n.entry).toMatchObject({ legal_name: 'ALICE-SECRET-LEGAL-NAME', email: 'alice-secret@example.org' });
  });

  it('hides the fields of the other, public records as before', async () => {
    const hidden = nodesOf(await graphFromCapture(capture, async () => []));
    const shown = nodesOf(await graphFromCapture(capture, async () => [], { showPrivate: true }));
    expect(hidden.length).toBe(shown.length);
    const publicOf = (ns: typeof hidden) => JSON.stringify(ns.filter((n) => !n.private));
    expect(publicOf(hidden)).toBe(publicOf(shown));
  });
});

describe('private entries in the demo', () => {
  it('ships no CapGrant secret: every secret byte string in the capture is zeros', () => {
    const text = readFileSync(join(import.meta.dir, '..', 'src', 'demo', 'capture.json'), 'utf8');
    const secrets = [...text.matchAll(/"secret":\s*\{"\$bytes":\s*"([^"]+)"/g)].map((m) => Buffer.from(m[1], 'base64'));
    expect(secrets.length).toBeGreaterThan(0);
    for (const s of secrets) {
      expect(s.length).toBe(64);
      expect(s.every((b) => b === 0)).toBe(true);
    }
    expect(demoCapture().apps.length).toBe(2);
  });

  it('holds no private content in its graph, by default or shown', async () => {
    for (const showPrivate of [false, true]) {
      const json = JSON.stringify(await demoGraph({ showPrivate }));
      expect(json).not.toContain('"secret"');
    }
  });
});

describe('/api/graph', () => {
  it('leaves private content out by default and puts it in only with ?private=1', async () => {
    const server = serveGraph(
      (options) => graphFromCapture(capture, async () => [], options),
      0,
      { title: 't', roles: {}, defaultRole: null } as never
    );
    await new Promise((r) => server.once('listening', r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const plain = await (await fetch(`${base}/api/graph`)).text();
      for (const secret of SECRETS) expect(plain).not.toContain(secret);
      expect(JSON.parse(plain).showPrivate).toBe(false);
      for (const q of ['?private=0', '?private=true', '?private=']) {
        for (const secret of SECRETS) expect(await (await fetch(`${base}/api/graph${q}`)).text()).not.toContain(secret);
      }
      const shown = await (await fetch(`${base}/api/graph?private=1`)).text();
      for (const secret of SECRETS) expect(shown).toContain(secret);
      expect(JSON.parse(shown).showPrivate).toBe(true);
      expect((await fetch(`${base}/?x=1`)).status).toBe(200);
    } finally {
      server.close();
    }
  });
});
