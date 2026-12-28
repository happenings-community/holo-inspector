import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { get as httpGet, type Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { zomeNamesFromSource } from '../src/adapter.mts';
import { DEMO_TAKEN_AT, demoAdapter, demoCapture, demoGraph, parseWithBytes, serveDemo } from '../src/demo.mts';
import { isAllowedHost, isAllowedOrigin } from '../src/server.mts';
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

describe('Host and Origin checks (DNS rebinding)', () => {
  let server: Server;
  let port = 0;
  beforeAll(async () => {
    server = serveDemo(0);
    await new Promise((r) => server.once('listening', r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => server.close());

  // fetch cannot set Host or Origin (forbidden headers), so these go through node:http.
  const get = (path: string, headers: Record<string, string>) =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      httpGet({ host: '127.0.0.1', port, path, headers, setHost: false }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      }).on('error', reject);
    });

  it('answers each loopback spelling of its own host and port', async () => {
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`, `LOCALHOST:${port}`]) {
      expect((await get('/api/config', { host })).status).toBe(200);
    }
  });

  it('answers the page itself, whose own fetches carry its origin', async () => {
    expect((await get('/', { host: `localhost:${port}` })).status).toBe(200);
    expect((await get('/api/graph?private=1', { host: `localhost:${port}`, origin: `http://localhost:${port}` })).status).toBe(200);
  });

  it('refuses a foreign Host with 403, private graph included', async () => {
    for (const path of ['/', '/api/config', '/api/graph', '/api/graph?private=1']) {
      const r = await get(path, { host: 'evil.example:80', origin: 'http://evil.example' });
      expect(r.status).toBe(403);
      expect(r.body).not.toContain('"nodes"');
    }
  });

  it('refuses a rebound Host that keeps a loopback name but another port, or a suffix trick', async () => {
    for (const host of ['localhost', 'localhost:1', `localhost:${port}.evil.example`, `127.0.0.1.evil.example:${port}`, `evil.example:${port}`]) {
      expect((await get('/api/graph', { host })).status).toBe(403);
    }
  });

  it('refuses a request with no Host header', async () => {
    const r = await new Promise<number>((resolve, reject) => {
      const sock = connect(port, '127.0.0.1', () => sock.write('GET /api/config HTTP/1.0\r\n\r\n'));
      let raw = '';
      sock.on('data', (c) => (raw += c));
      sock.on('end', () => resolve(Number(raw.split(' ')[1])));
      sock.on('error', reject);
    });
    expect(r).toBe(403);
  });

  it('refuses a cross-site Origin on API routes even with a good Host', async () => {
    const host = `127.0.0.1:${port}`;
    for (const origin of ['http://evil.example', 'null', `https://localhost:${port}`, `http://localhost:${port + 1}`]) {
      expect((await get('/api/graph?private=1', { host, origin })).status).toBe(403);
    }
  });

  it('allows an implicit HTTP port only when listening on port 80', () => {
    for (const name of ['localhost', '127.0.0.1', '[::1]']) {
      expect(isAllowedHost(name, 80)).toBe(true);
      expect(isAllowedOrigin(`http://${name}`, 80)).toBe(true);
      expect(isAllowedHost(name, 8080)).toBe(false);
      expect(isAllowedOrigin(`http://${name}`, 8080)).toBe(false);
    }
  });

  it('exports the two checks as pure functions', () => {
    expect(isAllowedHost('localhost:80', 80)).toBe(true);
    expect(isAllowedHost('localhost:81', 80)).toBe(false);
    expect(isAllowedHost(undefined, 80)).toBe(false);
    expect(isAllowedOrigin(undefined, 80)).toBe(true);
    expect(isAllowedOrigin('http://[::1]:80', 80)).toBe(true);
    expect(isAllowedOrigin('http://evil.example', 80)).toBe(false);
  });
});
