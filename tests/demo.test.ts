import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { zomeNamesFromSource } from '../src/adapter.mts';
import { DEMO_TAKEN_AT, demoAdapter, demoCapture, demoGraph, parseWithBytes, serveDemo } from '../src/demo.mts';
import { hreaZomeNames } from '../src/fragments/hrea.mts';
import { readFileSync } from 'node:fs';

const FIXTURES = join(import.meta.dir, 'fixtures');

describe('the bundled demo capture', () => {
  it('is the real exchange capture the tests use, byte for byte', () => {
    expect(readFileSync(join(import.meta.dir, '..', 'src', 'demo', 'capture.json'), 'utf8')).toBe(
      readFileSync(join(FIXTURES, 'inspector-exchange.json'), 'utf8')
    );
  });

  it('holds two members, each with two cells, taken at a fixed time', () => {
    const c = demoCapture();
    expect(c.apps.length).toBe(2);
    expect(Object.keys(c.cells).length).toBe(4);
    expect(c.takenAt).toBe(DEMO_TAKEN_AT);
    expect(c.apps[0].agent_pub_key).toBeInstanceOf(Uint8Array);
  });

  it('revives byte arrays', () => {
    expect(parseWithBytes('{"a":{"$bytes":"AQID"}}')).toEqual({ a: new Uint8Array([1, 2, 3]) });
  });
});

describe('the demo graph', () => {
  it('has a graph per DNA with every type named, none by index', async () => {
    const g = await demoGraph();
    expect(Object.keys(g.roles).sort()).toEqual(['hrea', 'requests_and_offers']);
    for (const graph of Object.values(g.roles)) {
      const entries = graph.nodes.filter((n) => n.kind === 'entry');
      expect(entries.length).toBeGreaterThan(0);
      for (const n of entries) expect(n.entryType).not.toMatch(/#\d+$/);
      for (const e of graph.edges.filter((x) => x.via === 'link')) expect(e.label).not.toMatch(/ link \d+$/);
    }
    expect(g.network.nodes.length).toBe(4);
  });

  it('names types as the bundled meta says, which is what zomeNamesFromSource and the hREA fragment give', () => {
    const meta = JSON.parse(readFileSync(join(import.meta.dir, '..', 'src', 'demo', 'meta.json'), 'utf8')) as {
      zomes: Record<string, Array<{ zome: string; entries: string[]; links: string[] }>>;
    };
    const own = zomeNamesFromSource(join(FIXTURES, 'zomes'));
    for (const role of Object.values(meta.zomes)) {
      for (const z of role) expect({ entries: z.entries, links: z.links }).toEqual((z.zome === 'hrea_integrity' ? hreaZomeNames : own)(z.zome)!);
    }
  });

  it('has an adapter with a title, role labels and a default role', () => {
    const a = demoAdapter();
    expect(a.title).toBeTruthy();
    expect(Object.keys(a.roles).length).toBe(2);
    expect(a.defaultRole && a.roles[a.defaultRole]).toBeTruthy();
  });
});

describe('serveDemo', () => {
  let server: Server;
  let base = '';
  beforeAll(async () => {
    server = serveDemo(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server.close());

  it('marks the config as demo data', async () => {
    const config = (await (await fetch(`${base}/api/config`)).json()) as { demo?: boolean; title: string };
    expect(config.demo).toBe(true);
    expect(config.title).toBeTruthy();
  });

  // /inspector-view.js is not asserted here: it needs Node type stripping, absent under Bun; the smoke run covers it.
  it('answers /api/graph without any conductor, and serves the page with its demo badge', async () => {
    const res = await fetch(`${base}/api/graph`);
    expect(res.status).toBe(200);
    const g = (await res.json()) as { summary: { members: unknown[]; takenAt: string } };
    expect(g.summary.members.length).toBe(2);
    expect(g.summary.takenAt).toBe(new Date(DEMO_TAKEN_AT).toISOString());
    const html = await (await fetch(`${base}/`)).text();
    expect(html).toContain('id="demo"');
    expect((await fetch(`${base}/vendor/cytoscape.min.js`)).status).toBe(200);
  });
});
