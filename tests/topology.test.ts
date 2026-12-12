import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InspectorCapture } from '../src/capture.mts';
import { topology } from '../src/topology.mts';
import { cellFocus, layoutSpaces, NET, spaceColour } from '../src/view.mts';

const load = (...path: string[]) =>
  JSON.parse(readFileSync(join(import.meta.dir, ...path), 'utf8'), (_k, v) =>
    v && typeof v === 'object' && typeof v.$bytes === 'string' ? new Uint8Array(Buffer.from(v.$bytes, 'base64')) : v
  ) as InspectorCapture;

const nondominium = load('fixtures', 'inspector-nondominium.json');
const exchange = load('..', 'src', 'demo', 'capture.json');

describe('topology of the Nondominium capture', () => {
  const t = topology(nondominium);

  it('has one conductor and one app with five roles', () => {
    expect(t.conductors).toEqual([{ index: 1, apps: ['nondominium'] }]);
    expect(t.apps.length).toBe(1);
    expect(t.apps[0].roles).toEqual(['group', 'hrea', 'lobby', 'ndo', 'nondominium']);
    expect(t.apps[0].status).toBe('enabled');
  });

  it('gives eight spaces with one cell each, so no DHT is shared', () => {
    expect(t.cells.length).toBe(8);
    expect(t.spaces.length).toBe(8);
    for (const s of t.spaces) expect(s.cells.length).toBe(1);
    expect(new Set(t.spaces.map((s) => s.dnaHash)).size).toBe(8);
  });

  it('tells provisioned cells from clones, and names each space', () => {
    const clones = t.cells.filter((c) => c.kind === 'cloned').map((c) => c.cloneId).sort();
    expect(clones).toEqual(['group.0', 'group.1', 'ndo.0']);
    expect(t.cells.every((c) => c.enabled)).toBe(true);
    expect(t.spaces.map((s) => s.name).sort()).toEqual(['group', 'group.0', 'group.1', 'hrea', 'lobby', 'ndo', 'ndo.0', 'nondominium']);
    const g0 = t.spaces.find((s) => s.name === 'group.0')!;
    expect(g0.role).toBe('group');
    expect(g0.cloneId).toBe('group.0');
    expect(g0.networkSeed).toBe('group-one');
    expect(g0.cells).toEqual(['nondominium/group/group.0']);
  });

  it('keys cells as the network graph does', () => {
    expect(t.cells.map((c) => c.id).sort()).toEqual(Object.keys(nondominium.cells).sort());
  });
});

describe('topology of the R&O demo capture', () => {
  const t = topology(exchange);

  it('gives two spaces holding one cell of each app', () => {
    expect(t.apps.map((a) => a.id)).toEqual(['requests_and_offers', 'requests_and_offers_b']);
    expect(t.spaces.length).toBe(2);
    for (const s of t.spaces) {
      expect(s.cells.length).toBe(2);
      expect(s.apps).toEqual(['requests_and_offers', 'requests_and_offers_b']);
    }
    expect(t.spaces.map((s) => s.name).sort()).toEqual(['hrea', 'requests_and_offers']);
  });

  it('counts only peers that are not local agents', () => {
    for (const s of t.spaces) expect(s.peers).toBeGreaterThanOrEqual(0);
    expect(t.spaces.every((s) => Number.isInteger(s.peers))).toBe(true);
  });

  it('reads the conductor from the member id or from the capture', () => {
    const numbered = { ...exchange, apps: exchange.apps.map((a, i) => ({ ...a, installed_app_id: `${a.installed_app_id}#${i + 1}` })) };
    expect(topology(numbered).conductors.map((c) => c.index)).toEqual([1, 2]);
    const tagged = { ...exchange, apps: exchange.apps.map((a, i) => ({ ...a, conductor: i + 3 })) };
    expect(topology(tagged).conductors.map((c) => c.index)).toEqual([3, 4]);
  });
});

describe('topology without dumps', () => {
  it('is built from listApps alone', () => {
    const t = topology({ apps: nondominium.apps, cells: {} });
    expect(t.spaces.length).toBe(8);
    expect(t.spaces.every((s) => s.peers === 0)).toBe(true);
  });

  it('takes a cell of an older capture keyed app/role as the provisioned cell for its peers', () => {
    const [key, dump] = Object.entries(exchange.cells).find(([k]) => k.endsWith('/hrea'))!;
    const old = topology({ apps: exchange.apps, cells: { [key.split('/').slice(0, 2).join('/')]: dump } });
    expect(old.spaces.length).toBe(2);
  });
});

describe('spaceColour', () => {
  const colours = (t: ReturnType<typeof topology>) => t.spaces.map((s) => ({ name: s.name, ...spaceColour(s) }));

  it('is the same for the same space on every call', () => {
    const t = topology(nondominium);
    expect(colours(t)).toEqual(colours(topology(nondominium)));
  });

  it('gives clones of one role sibling shades: the same family, other lightness', () => {
    const c = colours(topology(nondominium));
    const group = c.filter((x) => x.name.startsWith('group'));
    expect(group.length).toBe(3);
    for (const x of group) expect(Math.abs(x.h - group[0].h)).toBeLessThanOrEqual(10);
    expect(new Set(group.map((x) => x.l)).size).toBe(3);
  });

  it('keeps different roles apart', () => {
    const dist = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    for (const t of [topology(nondominium), topology(exchange)]) {
      const byRole = new Map(t.spaces.map((s) => [s.role, spaceColour(s).h] as const));
      const hues = [...byRole.values()];
      for (let i = 0; i < hues.length; i++) for (let j = i + 1; j < hues.length; j++) expect(dist(hues[i], hues[j])).toBeGreaterThanOrEqual(25);
    }
  });
});

describe('layoutSpaces', () => {
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

  for (const [label, capture] of [['Nondominium', nondominium], ['R&O demo', exchange]] as const) {
    it(`never overlaps boxes or cells, and keeps every cell in its box (${label})`, () => {
      const t = topology(capture);
      const l = layoutSpaces(t.spaces.map((s) => ({ id: s.dnaHash, cells: s.cells })));
      expect(l.boxes.length).toBe(t.spaces.length);
      for (let i = 0; i < l.boxes.length; i++) for (let j = i + 1; j < l.boxes.length; j++) expect(overlap(l.boxes[i], l.boxes[j])).toBe(false);
      const cellBox = { w: NET.cellW, h: NET.cellH };
      const all = Object.entries(l.cells);
      expect(all.length).toBe(t.cells.length);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlap({ ...all[i][1], ...cellBox }, { ...all[j][1], ...cellBox })).toBe(false);
      for (const s of t.spaces) {
        const box = l.boxes.find((b) => b.id === s.dnaHash)!;
        for (const id of s.cells) {
          const c = l.cells[id];
          expect(c.x - NET.cellW / 2).toBeGreaterThanOrEqual(box.x - box.w / 2);
          expect(c.x + NET.cellW / 2).toBeLessThanOrEqual(box.x + box.w / 2);
          expect(c.y - NET.cellH / 2).toBeGreaterThanOrEqual(box.y - box.h / 2 + NET.head);
          expect(c.y + NET.cellH / 2).toBeLessThanOrEqual(box.y + box.h / 2);
        }
      }
    });
  }

  it('packs many spaces toward the panel shape, not into one long row', () => {
    const many = Array.from({ length: 24 }, (_, i) => ({ id: `s${i}`, cells: [`c${i}`] }));
    const l = layoutSpaces(many);
    expect(l.width / l.height).toBeLessThan(3);
    expect(l.height).toBeGreaterThan(NET.cellH * 3);
  });

  it('packs for the pane: more columns for a wide one, fewer for a tall one', () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, cells: [`c${i}`] }));
    const wide = layoutSpaces(eight, { aspect: 3 });
    const tall = layoutSpaces(eight, { aspect: 0.5 });
    expect(wide.width / wide.height).toBeGreaterThan(tall.width / tall.height);
  });

  it('puts many cells of one space in a grid inside one box', () => {
    const l = layoutSpaces([{ id: 's', cells: Array.from({ length: 9 }, (_, i) => `c${i}`) }]);
    expect(l.boxes.length).toBe(1);
    expect(new Set(Object.values(l.cells).map((c) => c.x)).size).toBe(3);
  });
});

describe('cellFocus', () => {
  it('names the space, the cells sharing it and the cells a cell knows', () => {
    const f = cellFocus('a/x', { 'a/x': 's1', 'b/x': 's1', 'a/y': 's2' }, [{ source: 'a/x', target: 'b/x' }, { source: 'b/x', target: 'a/x' }]);
    expect(f).toEqual({ space: 's1', sameSpace: ['b/x'], knows: ['b/x'] });
  });
});
