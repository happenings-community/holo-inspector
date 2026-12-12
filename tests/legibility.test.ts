import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InspectorCapture } from '../src/capture.mts';
import { topology } from '../src/topology.mts';
import { BORDER_CONTRAST, contrast, hexToRgb, labelSize, matchTopology, wrapLabel, PAGE, spaceTone } from '../src/view.mts';

const load = (...path: string[]) =>
  JSON.parse(readFileSync(join(import.meta.dir, ...path), 'utf8'), (_k, v) =>
    v && typeof v === 'object' && typeof v.$bytes === 'string' ? new Uint8Array(Buffer.from(v.$bytes, 'base64')) : v
  ) as InspectorCapture;

const nondominium = load('fixtures', 'inspector-nondominium.json');
const exchange = load('..', 'src', 'demo', 'capture.json');
const html = readFileSync(join(import.meta.dir, '..', 'src', 'page', 'inspector.html'), 'utf8');

/** The `--name: #hex` tokens of one theme's block in the page's stylesheet. */
function tokens(block: RegExp): Record<string, string> {
  const body = block.exec(html)?.[1] ?? '';
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}
const light = tokens(/:root \{([^}]*)\}/);
const dark = tokens(/:root\[data-theme="dark"\] \{([^}]*)\}/);
const ratio = (t: Record<string, string>, fg: string, bg: string) => contrast(hexToRgb(t[fg]), hexToRgb(t[bg]));

describe('the page palette', () => {
  for (const [name, t] of [['light', light], ['dark', dark]] as const) {
    it(`keeps the page background in step with the contrast checks (${name})`, () => {
      expect(t.bg.toLowerCase()).toBe(PAGE[name]);
    });

    it(`keeps text at 4.5:1 on the page and on a panel (${name})`, () => {
      for (const fg of ['ink', 'muted', 'faint']) for (const bg of ['bg', 'panel']) expect(ratio(t, fg, bg)).toBeGreaterThanOrEqual(4.5);
    });

    it(`keeps control borders at 3:1 (${name})`, () => {
      for (const bg of ['bg', 'panel']) expect(ratio(t, 'edge', bg)).toBeGreaterThanOrEqual(3);
    });

    it(`reads an active control: its text on its solid fill at 4.5:1 (${name})`, () => {
      expect(ratio(t, 'on-accent', 'accent')).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t, 'on-gold', 'gold')).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('tells an active toggle from an inactive one without colour: every toggle carries aria-pressed and a mark', () => {
    for (const id of ['live', 'labels', 'group', 'unlinked', 'private', 'autofit']) {
      expect(new RegExp(`<button id="${id}" class="toggle[^"]*" aria-pressed="(true|false)"`).test(html)).toBe(true);
    }
    expect(html).toContain("button.toggle.on::before { content: '✓'");
    expect(html).toContain("button.toggle::before { content: '○'");
  });

  it('gives the search boxes a placeholder as readable as the other secondary text', () => {
    expect(html).toContain('input::placeholder { color: var(--muted); opacity: 1; }');
  });
});

describe('spaceTone: a box border that stands out in both themes', () => {
  for (const [label, capture] of [['Nondominium', nondominium], ['R&O demo', exchange]] as const) {
    for (const dark of [true, false]) {
      it(`keeps every border at ${BORDER_CONTRAST}:1 on the page and on its fill (${label}, ${dark ? 'dark' : 'light'})`, () => {
        const page = hexToRgb(dark ? PAGE.dark : PAGE.light);
        for (const s of topology(capture).spaces) {
          const tone = spaceTone(s, dark);
          expect(contrast(tone.lineRgb, page)).toBeGreaterThanOrEqual(BORDER_CONTRAST);
          expect(contrast(tone.lineRgb, tone.fillRgb)).toBeGreaterThanOrEqual(BORDER_CONTRAST);
        }
      });
    }
  }

  it('keeps clones of one role apart: siblings differ in lightness', () => {
    const t = topology(nondominium);
    const group = t.spaces.filter((s) => s.name.startsWith('group'));
    for (const dark of [true, false]) expect(new Set(group.map((s) => spaceTone(s, dark).line)).size).toBe(group.length);
  });

  it('is the same on every call', () => {
    const s = topology(nondominium).spaces[0];
    expect(spaceTone(s, true)).toEqual(spaceTone(s, true));
  });
});

describe('matchTopology: the Network find box', () => {
  const t = topology(nondominium);
  const find = (q: string, member?: (a: string | undefined) => string | undefined) => matchTopology(t, q, member);

  it('matches nothing for an empty text', () => {
    expect(find('  ')).toEqual({ cells: [], spaces: [] });
  });

  it('finds a role, with every clone of it', () => {
    const m = find('group');
    expect(m.cells.length).toBe(t.cells.filter((c) => c.role === 'group').length);
    expect(m.cells.length).toBeGreaterThan(1);
  });

  it('finds one clone by its clone id', () => {
    const clone = t.cells.find((c) => c.cloneId)!;
    const m = find(clone.cloneId!);
    expect(m.cells).toContain(clone.id);
    expect(m.spaces).toContain(clone.dnaHash);
  });

  it('finds an app', () => {
    expect(find('nondominium').cells.length).toBeGreaterThan(0);
  });

  it('finds a space by a part of its DNA hash, case-insensitively, and lights its box', () => {
    const sp = t.spaces[3];
    const m = find(sp.dnaHash.slice(4, 16).toUpperCase());
    expect(m.spaces).toEqual([sp.dnaHash]);
    expect(m.cells).toEqual(sp.cells);
  });

  it('finds a cell by its member name', () => {
    const agent = t.apps[0].agentKey;
    expect(find('member a', (k) => (k === agent ? 'member A' : undefined)).cells.length).toBe(t.cells.length);
  });

  it('finds nothing for text that is nowhere', () => {
    expect(find('zzz-not-here')).toEqual({ cells: [], spaces: [] });
  });
});

describe('labelSize', () => {
  it('keeps labels at their normal size when zoomed in', () => {
    expect(labelSize(1)).toBe(11.5);
    expect(labelSize(3)).toBe(10);
  });

  it('grows them as the view zooms out so they stay at least 11 px on screen, up to a cap', () => {
    for (const zoom of [0.7, 0.8, 0.9, 1, 1.25]) expect(labelSize(zoom) * zoom).toBeGreaterThanOrEqual(11);
    expect(labelSize(0.7)).toBeGreaterThan(labelSize(0.9));
    expect(labelSize(0.1)).toBe(18);
  });
});

describe('wrapLabel', () => {
  // One unit per character: the width of a string is its length.
  const chars = (s: string) => s.length;

  it('leaves a label that fits alone', () => {
    expect(wrapLabel('Offer', 10, 2, chars)).toBe('Offer');
  });

  it('breaks at a space, never mid-word when a space is near', () => {
    expect(wrapLabel('Offer: Rust tutoring', 12, 2, chars)).toBe('Offer: Rust\ntutoring');
  });

  it('ends the last line with an ellipsis when text is left, every line within the width', () => {
    const out = wrapLabel('Offer: Rust tutoring in Montreal for beginners', 12, 2, chars);
    expect(out.split('\n')).toHaveLength(2);
    expect(out.endsWith('…')).toBe(true);
    for (const line of out.split('\n')) expect(line.length).toBeLessThanOrEqual(12);
  });

  it('ends one word wider than a line with an ellipsis, never breaks it across lines', () => {
    expect(wrapLabel('Supercalifragilistic', 8, 2, chars)).toBe('Superca…');
    expect(wrapLabel('Supercalifragilistic', 8, 1, chars)).toBe('Superca…');
  });

  it('is empty for an empty label', () => {
    expect(wrapLabel('  ', 10, 2, chars)).toBe('');
  });
});
