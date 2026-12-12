/**
 * What the inspector's entry graph puts on screen, from the graph model
 * (graph.mts): types collapsed into counted nodes, filters, the
 * focus around a node and the order the arrow keys walk its neighbours.
 * Pure and dependency-free: the server strips its types and serves it to the
 * page as /inspector-view.js, and the unit tests import it as it is.
 */

export type ViewNode = {
  id: string;
  kind: 'entry' | 'agent' | 'group';
  entryType: string;
  label: string;
  author?: string;
  deleted?: boolean;
  revisions?: unknown[];
  /** For a group: how many records it stands for. */
  count?: number;
  [field: string]: unknown;
};

export type ViewEdge = {
  id: string;
  source: string;
  target: string;
  label: string;
  via: 'link' | 'field';
  deleted: boolean;
  /** For an edge into or out of a group: how many edges it stands for. */
  count?: number;
};

export type Graph = { nodes: ViewNode[]; edges: ViewEdge[] };

export const groupId = (entryType: string) => `group:${entryType}`;

/**
 * Every type with more than `threshold` records becomes one node carrying its
 * count, unless it is in `expanded`. Edges to and from its records go to the
 * group instead, merged per source, target and label.
 */
export function collapseTypes(graph: Graph, opts: { threshold: number; expanded: Set<string> }): Graph {
  const perType = new Map<string, number>();
  for (const n of graph.nodes) if (n.kind === 'entry') perType.set(n.entryType, (perType.get(n.entryType) ?? 0) + 1);
  const collapsed = new Set([...perType].filter(([t, c]) => c > opts.threshold && !opts.expanded.has(t)).map(([t]) => t));
  const home = new Map<string, string>();
  const nodes: ViewNode[] = [];
  for (const n of graph.nodes) {
    if (n.kind === 'entry' && collapsed.has(n.entryType)) home.set(n.id, groupId(n.entryType));
    else nodes.push(n);
  }
  for (const t of collapsed) {
    nodes.push({ id: groupId(t), kind: 'group', entryType: t, label: `${t} ×${perType.get(t)}`, count: perType.get(t) });
  }
  const edges = new Map<string, ViewEdge>();
  for (const e of graph.edges) {
    const source = home.get(e.source) ?? e.source;
    const target = home.get(e.target) ?? e.target;
    if (source === target) continue;
    const merged = source !== e.source || target !== e.target;
    const id = merged ? `${source}|${target}|${e.label}` : e.id;
    const known = edges.get(id);
    if (known) {
      known.count = (known.count ?? 1) + 1;
      known.deleted = known.deleted && e.deleted;
    } else edges.set(id, { ...e, id, source, target, ...(merged ? { count: 1 } : {}) });
  }
  return { nodes, edges: [...edges.values()] };
}

/** The graph left once hidden types, and optionally every record with no edge, are taken out. */
export function visibleGraph(graph: Graph, opts: { hiddenTypes: Set<string>; hideUnlinked: boolean }): Graph {
  let nodes = graph.nodes.filter((n) => !opts.hiddenTypes.has(n.entryType));
  let ids = new Set(nodes.map((n) => n.id));
  const edges = graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  if (opts.hideUnlinked) {
    const linked = new Set(edges.flatMap((e) => [e.source, e.target]));
    nodes = nodes.filter((n) => linked.has(n.id));
    ids = new Set(nodes.map((n) => n.id));
  }
  return { nodes, edges: edges.filter((e) => ids.has(e.source) && ids.has(e.target)) };
}

/** The node and every node within `depth` edges of it, edges read both ways. */
export function focusSet(edges: Array<Pick<ViewEdge, 'source' | 'target'>>, id: string, depth = 1): Set<string> {
  const seen = new Set([id]);
  let frontier = [id];
  for (let d = 0; d < depth && frontier.length; d++) {
    const next: string[] = [];
    for (const e of edges) {
      for (const [from, to] of [[e.source, e.target], [e.target, e.source]]) {
        if (frontier.includes(from) && !seen.has(to)) {
          seen.add(to);
          next.push(to);
        }
      }
    }
    frontier = next;
  }
  return seen;
}

/** The neighbours the arrow keys step through: by label, then id, so the order never shifts between refreshes. */
export function neighbourOrder(
  edges: Array<Pick<ViewEdge, 'source' | 'target'>>,
  id: string,
  labelOf: (id: string) => string
): string[] {
  return [...focusSet(edges, id, 1)]
    .filter((n) => n !== id)
    .sort((a, b) => labelOf(a).localeCompare(labelOf(b)) || a.localeCompare(b));
}

// ---- Layout ---------------------------------------------------------------

export type Point = { x: number; y: number };

/** One entry type's block: its records on a grid, in a frame of its own. */
export type Cluster = {
  entryType: string;
  /** The compound node framing the block, or null for a block of one node, which needs no frame. */
  parent: string | null;
  ids: string[];
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ClusterLayout = { positions: Map<string, Point>; clusters: Cluster[] };

/**
 * Sizes in model pixels, which are screen pixels at zoom 1. A cell is wider than a node's longest
 * label line (the page wraps labels at `LABEL.width`), so no two labels can touch.
 */
export const LAYOUT = {
  cellWidth: 118,
  cellHeight: 64,
  /** Where a record's centre sits in its cell, from the top: the label hangs below it, so the cell holds the node and two lines. */
  nodeOffset: 13,
  /** Space inside a frame, and the band at its top that carries the type's name. */
  padding: 10,
  header: 24,
  /** Space between two frames. */
  gap: 24,
  /** Width over height the blocks are packed towards: the graph pane's usual shape. */
  aspect: 1.6
};

export const clusterId = (entryType: string) => `cluster:${entryType}`;

/**
 * The order the blocks are laid in: start from the type with the most edges to
 * other types, then always take the type most connected to those already laid,
 * so the types that point at each other sit side by side. Ties go by name.
 */
export function typeOrder(graph: Graph): string[] {
  const typeOf = new Map(graph.nodes.map((n) => [n.id, n.entryType]));
  const types = [...new Set(graph.nodes.map((n) => n.entryType))].sort();
  const weight = new Map<string, number>();
  const total = new Map<string, number>(types.map((t) => [t, 0]));
  for (const e of graph.edges) {
    const a = typeOf.get(e.source);
    const b = typeOf.get(e.target);
    if (!a || !b || a === b) continue;
    for (const k of [`${a}\u0000${b}`, `${b}\u0000${a}`]) weight.set(k, (weight.get(k) ?? 0) + 1);
    total.set(a, (total.get(a) ?? 0) + 1);
    total.set(b, (total.get(b) ?? 0) + 1);
  }
  const order: string[] = [];
  const left = new Set(types);
  const pull = new Map<string, number>(types.map((t) => [t, 0]));
  while (left.size) {
    const next = [...left].sort(
      (a, b) => pull.get(b)! - pull.get(a)! || total.get(b)! - total.get(a)! || a.localeCompare(b)
    )[0];
    order.push(next);
    left.delete(next);
    for (const t of left) pull.set(t, pull.get(t)! + (weight.get(`${next}\u0000${t}`) ?? 0));
  }
  return order;
}

/**
 * Where every node goes, as a pure function of the graph: one block per entry
 * type, its records on a grid in creation order (so a new record joins the end
 * of its block), the blocks packed into rows. Nodes never overlap, types never
 * mix, and the same graph always gets the same positions, so a refresh that
 * changes nothing moves nothing.
 *
 * Given the `pane` it will be shown in (px), the packing is the one that fits it
 * at the largest zoom: every block shape and every row width the blocks allow is
 * tried, so a short, wide pane gets a short, wide picture and the labels stay
 * large at Fit. Without a pane, the packing nearest the `aspect` ratio.
 */
export function clusteredLayout(graph: Graph, opts: Partial<typeof LAYOUT> & { pane?: { width: number; height: number } } = {}): ClusterLayout {
  const { pane, ...rest } = opts;
  const o = { ...LAYOUT, ...rest };
  const byType = new Map<string, ViewNode[]>();
  for (const n of graph.nodes) byType.set(n.entryType, [...(byType.get(n.entryType) ?? []), n]);
  const created = (n: ViewNode) => (typeof n.createdAt === 'string' ? n.createdAt : '');
  const order = typeOrder(graph);
  for (const t of order) byType.get(t)!.sort((a, b) => created(a).localeCompare(created(b)) || a.id.localeCompare(b.id));
  // A block's columns: roughly square on screen (bias 1), or wider (bias above 1).
  const shape = (bias: number) =>
    order.map((t) => {
      const nodes = byType.get(t)!;
      const cols = Math.max(1, Math.min(nodes.length, Math.ceil(Math.sqrt((nodes.length * o.cellHeight * bias) / o.cellWidth))));
      const rows = Math.ceil(nodes.length / cols);
      const framed = nodes.length > 1;
      const inner = framed ? o.padding : 0;
      return {
        entryType: t,
        nodes,
        cols,
        framed,
        inner,
        top: framed ? o.header + o.padding : 0,
        width: cols * o.cellWidth + 2 * inner,
        height: rows * o.cellHeight + (framed ? o.header + 2 * o.padding : 0)
      };
    });
  type Block = ReturnType<typeof shape>[number];
  type Packed = { blocks: Block[]; at: Point[]; width: number; height: number };
  const pack = (blocks: Block[], rowWidth: number): Packed => {
    const at: Point[] = [];
    let x = 0;
    let y = 0;
    let rowHeight = 0;
    let width = 0;
    for (const b of blocks) {
      if (x > 0 && x + b.width > rowWidth) {
        x = 0;
        y += rowHeight + o.gap;
        rowHeight = 0;
      }
      at.push({ x, y });
      width = Math.max(width, x + b.width);
      x += b.width + o.gap;
      rowHeight = Math.max(rowHeight, b.height);
    }
    return { blocks, at, width, height: y + rowHeight };
  };
  // Skyline packing: each block, in order, goes to the lowest place within `limit` wide where it fits,
  // so a short block fills the gap beside a tall one instead of leaving it empty.
  const skyline = (blocks: Block[], limit: number): Packed => {
    const step = o.cellWidth / 4;
    const slots = Math.max(1, Math.ceil(limit / step));
    const top = new Array<number>(slots).fill(0);
    const at: Point[] = [];
    let width = 0;
    let height = 0;
    for (const b of blocks) {
      const span = Math.min(slots, Math.ceil((b.width + o.gap) / step));
      let bestX = 0;
      let bestY = Infinity;
      for (let x = 0; x + span <= slots || x === 0; x++) {
        let y = 0;
        for (let k = x; k < Math.min(slots, x + span); k++) y = Math.max(y, top[k]);
        if (y < bestY - 1e-9) {
          bestY = y;
          bestX = x;
        }
        if (x + span >= slots) break;
      }
      for (let k = bestX; k < Math.min(slots, bestX + span); k++) top[k] = bestY + b.height + o.gap;
      at.push({ x: bestX * step, y: bestY });
      width = Math.max(width, bestX * step + b.width);
      height = Math.max(height, bestY + b.height);
    }
    return { blocks, at, width, height };
  };
  // The row widths worth trying: those of every run of consecutive blocks side by side, and none (a column).
  const widths = (blocks: Block[]) => {
    const set = new Set<number>([0]);
    for (let i = 0; i < blocks.length; i++) {
      let w = 0;
      for (let j = i; j < blocks.length; j++) {
        w += (j > i ? o.gap : 0) + blocks[j].width;
        set.add(w);
      }
    }
    return [...set].sort((a, b) => a - b);
  };
  let best: Packed;
  if (pane && pane.width > 0 && pane.height > 0) {
    const roomW = Math.max(1, pane.width - 2 * VIEW.padding);
    const roomH = Math.max(1, pane.height - 2 * VIEW.padding);
    // The zoom Fit would pick, and how much of the pane that leaves used.
    const zoomOf = (p: Packed) => Math.min(roomW / Math.max(1, p.width), roomH / Math.max(1, p.height), VIEW.fitCeiling);
    const fillOf = (p: Packed) => Math.max((p.width * zoomOf(p)) / roomW, (p.height * zoomOf(p)) / roomH);
    best = pack(shape(1), 0);
    for (const bias of [1, 1.6, 2.5]) {
      const blocks = shape(bias);
      for (const w of widths(blocks)) {
        for (const p of [pack(blocks, w), ...(w > 0 ? [skyline(blocks, w)] : [])]) {
          const dz = zoomOf(p) - zoomOf(best);
          // Equal zoom (a small graph stopped by the ceiling): the packing that fills more of the pane's longer side, then the smaller.
          const df = fillOf(p) - fillOf(best);
          if (dz > 1e-9 || (Math.abs(dz) <= 1e-9 && (df > 1e-9 || (Math.abs(df) <= 1e-9 && p.width * p.height < best.width * best.height - 1e-9)))) best = p;
        }
      }
    }
  } else {
    // Pack the blocks into rows at each width the blocks themselves allow (the first one, two, three...
    // side by side), and keep the packing whose overall shape is closest to the pane's aspect.
    const blocks = shape(1);
    const misfit = (p: Packed) => (p.height > 0 ? Math.abs(Math.log(p.width / p.height / o.aspect)) : 0);
    best = pack(blocks, 0);
    for (let k = 1, w = 0; k <= blocks.length; k++) {
      w += (k > 1 ? o.gap : 0) + blocks[k - 1].width;
      const p = pack(blocks, w);
      if (misfit(p) < misfit(best) - 1e-9) best = p;
    }
  }
  const positions = new Map<string, Point>();
  const clusters: Cluster[] = [];
  best.blocks.forEach((b, j) => {
    const { x, y } = best.at[j];
    b.nodes.forEach((n, i) => {
      positions.set(n.id, {
        x: x + b.inner + (i % b.cols) * o.cellWidth + o.cellWidth / 2,
        y: y + b.top + Math.floor(i / b.cols) * o.cellHeight + o.nodeOffset
      });
    });
    clusters.push({
      entryType: b.entryType,
      parent: b.framed ? clusterId(b.entryType) : null,
      ids: b.nodes.map((n) => n.id),
      x,
      y,
      width: b.width,
      height: b.height
    });
  });
  return { positions, clusters };
}

// ---- Viewport -------------------------------------------------------------

export type Box = { x1: number; y1: number; w: number; h: number };
export type Viewport = { zoom: number; pan: Point };

export const VIEW = {
  /** Space kept free around the graph when it is fitted, in screen pixels. */
  padding: 20,
  /** A fit never zooms past this, so a graph of three records does not fill the pane. */
  fitCeiling: 1.25,
  minZoom: 0.1,
  maxZoom: 3
};

/** The zoom and pan that show `box` whole in a `width` × `height` pane, centred. */
export function fitView(box: Box, width: number, height: number, opts: Partial<typeof VIEW> = {}): Viewport {
  const o = { ...VIEW, ...opts };
  const room = (pane: number, size: number) => (size > 0 ? Math.max(1, pane - 2 * o.padding) / size : Infinity);
  const zoom = Math.min(Math.max(Math.min(room(width, box.w), room(height, box.h), o.fitCeiling), o.minZoom), o.maxZoom);
  return {
    zoom,
    pan: { x: width / 2 - zoom * (box.x1 + box.w / 2), y: height / 2 - zoom * (box.y1 + box.h / 2) }
  };
}

/** What a record's label is held to: its width in graph units, and its lines. */
export const LABEL = { width: LAYOUT.cellWidth - 10, lines: 2, screenPx: 11.5 };

/**
 * The label font, in graph units, that shows at about `screenPx` on screen at `zoom`:
 * it grows as the view zooms out so a fitted graph keeps readable labels, never
 * under `min` (zoomed in, labels stay their normal size) nor over `max` (so two
 * neighbours' labels, one cell apart, cannot touch). Rounded to half a unit.
 */
export function labelSize(zoom: number, opts: { screenPx?: number; min?: number; max?: number } = {}): number {
  const { screenPx = LABEL.screenPx, min = 10, max = 18 } = opts;
  const raw = zoom > 0 ? screenPx / zoom : max;
  return Math.round(Math.min(max, Math.max(min, raw)) * 2) / 2;
}

/**
 * A label broken into at most `maxLines` lines no wider than `maxWidth`, the last one ended with an
 * ellipsis when text is left over. `measure` is the width of a string in the label's font.
 */
export function wrapLabel(text: string, maxWidth: number, maxLines: number, measure: (s: string) => number): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  const fits = (s: string) => measure(s) <= maxWidth;
  const lines: string[] = [];
  let rest = clean;
  while (rest && lines.length < maxLines) {
    if (fits(rest)) {
      lines.push(rest);
      break;
    }
    if (lines.length === maxLines - 1) {
      let t = rest;
      while (t.length > 1 && !fits(`${t}…`)) t = t.slice(0, -1);
      lines.push(`${t.trimEnd()}…`);
      break;
    }
    let n = rest.length;
    while (n > 1 && !fits(rest.slice(0, n))) n--;
    const space = rest.lastIndexOf(' ', n);
    if (space <= 0) {
      // One long word: end it with an ellipsis rather than break it across lines.
      let t = rest;
      while (t.length > 1 && !fits(`${t}…`)) t = t.slice(0, -1);
      lines.push(`${t.trimEnd()}…`);
      break;
    }
    const cut = space;
    lines.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  return lines.join('\n');
}

/**
 * The zoom level after one wheel event: proportional to how far the wheel or
 * trackpad moved, so a trackpad's many small events glide and a mouse notch
 * steps about a fifth. A pinch arrives as a wheel event with ctrlKey and small
 * deltas, so it gets a stronger gain. One event never more than doubles or halves.
 */
export function wheelZoom(
  zoom: number,
  e: { deltaY: number; deltaMode?: number; ctrlKey?: boolean },
  opts: Partial<typeof VIEW> = {}
): number {
  const o = { ...VIEW, ...opts };
  const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
  const factor = Math.min(2, Math.max(0.5, Math.exp(-px * (e.ctrlKey ? 0.01 : 0.002))));
  return Math.min(o.maxZoom, Math.max(o.minZoom, zoom * factor));
}

/**
 * What wakes the auto-fit, and what puts it to sleep.
 * - These refit only while it is on: `layout` (Re-layout), `dna` (another DNA,
 *   or the first load), `filter` (a type chip, Hide unlinked, Group large types),
 *   `author` (the author filter), `search` (the page fits the matches, or
 *   everything once the search is cleared), `structure` (a refresh added or
 *   removed records), `expand` (a group opened or closed) and `resize`.
 * - `manual`: the reader panned, zoomed, focused or centred on a record. It turns
 *   off, so the view never moves under him.
 * - `fit` (F, the Fit button, Esc) fits and turns it back on; `toggle` flips it.
 */
export type FitTrigger =
  | 'layout'
  | 'dna'
  | 'filter'
  | 'author'
  | 'search'
  | 'structure'
  | 'expand'
  | 'resize'
  | 'manual'
  | 'fit'
  | 'toggle';

export function autoFit(on: boolean, trigger: FitTrigger): { on: boolean; fit: boolean } {
  switch (trigger) {
    case 'manual':
      return { on: false, fit: false };
    case 'fit':
      return { on: true, fit: true };
    case 'toggle':
      return on ? { on: false, fit: false } : { on: true, fit: true };
    default:
      return { on, fit: on };
  }
}

// ---- The Network view: boxes by DHT space -----------------------------

/** FNV-1a, 32 bits: a small stable hash of a string, so colours do not change between refreshes or machines. */
export function hashOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/**
 * The colour of a DHT space as hue (0-360), saturation and lightness (percent).
 * The hue comes from the role, so every space of a role shares a family; a clone
 * takes a sibling shade of it by its clone number (`group.2`), and the DNA hash
 * adds a few degrees so two clones numbered alike in different networks still
 * differ. Pure: the same space is the same colour everywhere.
 */
export function spaceColour(space: { dnaHash: string; role: string; cloneId: string | null }): { h: number; s: number; l: number } {
  const base = hashOf(space.role) % 360;
  const nth = Number(/(\d+)$/.exec(space.cloneId ?? '')?.[1] ?? NaN);
  const shades = [58, 38, 68, 30, 48];
  const l = space.cloneId === null ? 46 : shades[(Number.isNaN(nth) ? hashOf(space.cloneId) : nth) % shades.length];
  const jitter = (hashOf(space.dnaHash) % 11) - 5;
  return { h: (base + jitter + 360) % 360, s: 62, l };
}

// ---- Contrast -----------------------------------------------------------

/** The page background of each theme: what a box border has to stand out against (the page's `--bg`). */
export const PAGE = { light: '#f3f4f8', dark: '#141826' };

type Rgb = [number, number, number];

/** HSL (degrees, percent, percent) to 8-bit RGB. */
export function hslToRgb(h: number, s: number, l: number): Rgb {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
}

/** `#rrggbb` to 8-bit RGB. */
export function hexToRgb(hex: string): Rgb {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

/** WCAG 2 contrast ratio between two RGB colours, 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = ([r, g, bl]: Rgb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bl);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The least contrast a box border keeps against the page and against its own fill, in both themes. */
export const BORDER_CONTRAST = 4.5;

/**
 * The line and fill colours of a space's box, as CSS `hsl()` strings, for a theme.
 * The family and the sibling order come from `spaceColour`; the lightness is then
 * set inside the band where the border keeps `BORDER_CONTRAST` against the page
 * and the box's own fill, whatever the hue (a blue or a red needs a lighter line
 * on navy than a green does). Pure: same space, same theme, same colours.
 */
export function spaceTone(
  space: { dnaHash: string; role: string; cloneId: string | null },
  dark: boolean
): { line: string; fill: string; lineRgb: Rgb; fillRgb: Rgb } {
  const c = spaceColour(space);
  const page = hexToRgb(dark ? PAGE.dark : PAGE.light);
  const fillS = dark ? 34 : 60;
  const fillL = dark ? 17 : 93;
  const fillRgb = hslToRgb(c.h, fillS, fillL);
  const ok = (l: number) => {
    const rgb = hslToRgb(c.h, c.s, l);
    return contrast(rgb, page) >= BORDER_CONTRAST && contrast(rgb, fillRgb) >= BORDER_CONTRAST;
  };
  // The first lightness, walking from the middle toward the page's far pole, at which the line is clear;
  // the sibling shades of one role then sit in a band beyond it, so they stay apart and stay clear.
  const SPAN = 22;
  let edge = dark ? 30 : 70;
  while (!ok(edge) && edge > 5 && edge < 95) edge += dark ? 1 : -1;
  const t = (c.l - 30) / 38;
  const l = Math.round(dark ? Math.min(92, edge + t * SPAN) : Math.max(8, edge - (1 - t) * SPAN));
  return { line: `hsl(${c.h}, ${c.s}%, ${l}%)`, fill: `hsl(${c.h}, ${fillS}%, ${fillL}%)`, lineRgb: hslToRgb(c.h, c.s, l), fillRgb };
}

/**
 * What the Network view's find box matches: a space when its DNA hash, role,
 * clone id, network seed or name holds the text, a cell when its id, app,
 * role, clone id or member does, or when its space matches. Case-insensitive,
 * any part of the text. Returns the ids of the matching cells and of the
 * spaces to light with them (a space with a matching cell lights too).
 */
export function matchTopology(
  t: {
    spaces: Array<{ dnaHash: string; name: string; role: string; cloneId: string | null; networkSeed: string | null }>;
    cells: Array<{ id: string; appId: string; role: string; cloneId: string | null; dnaHash: string }>;
    apps: Array<{ id: string; agentKey: string }>;
  },
  query: string,
  memberOf: (agentKey: string | undefined) => string | undefined = () => undefined
): { cells: string[]; spaces: string[] } {
  const q = query.trim().toLowerCase();
  if (!q) return { cells: [], spaces: [] };
  const has = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join(' ').toLowerCase().includes(q);
  const agentOf = new Map(t.apps.map((a) => [a.id, a.agentKey]));
  const cells = new Set<string>();
  const spaces = new Set<string>();
  for (const sp of t.spaces) {
    const own = has(sp.dnaHash, sp.name, sp.role, sp.cloneId, sp.networkSeed);
    for (const c of t.cells.filter((x) => x.dnaHash === sp.dnaHash)) {
      const agent = agentOf.get(c.appId);
      if (own || has(c.id, c.appId, c.role, c.cloneId, agent, memberOf(agent))) {
        cells.add(c.id);
        spaces.add(sp.dnaHash);
      }
    }
  }
  return { cells: [...cells], spaces: [...spaces] };
}

/** Sizes, in graph units, of what the Network view lays out. */
export const NET = { cellW: 196, cellH: 50, gap: 10, pad: 12, head: 56, boxGap: 28, minBoxW: 244, aspect: 1.6 };

export type NetBox = { id: string; x: number; y: number; w: number; h: number };

/**
 * Places each space as a box with its cells in a grid inside, the boxes packed
 * in shelves toward `aspect` (width over height). Positions are centres. Boxes
 * and cells never overlap, whatever the sizes: the box is sized from its grid,
 * not from a force layout, so the page gets the same picture on every load.
 */
export function layoutSpaces(
  spaces: Array<{ id: string; cells: string[] }>,
  size: Partial<typeof NET> = {}
): { boxes: NetBox[]; cells: Record<string, { x: number; y: number }>; width: number; height: number } {
  const k = { ...NET, ...size };
  const sized = spaces.map((s) => {
    const cols = Math.max(1, Math.ceil(Math.sqrt(s.cells.length)));
    const rows = Math.max(1, Math.ceil(s.cells.length / cols));
    const w = Math.max(k.minBoxW, cols * k.cellW + (cols - 1) * k.gap + 2 * k.pad);
    const h = k.head + rows * k.cellH + (rows - 1) * k.gap + 2 * k.pad;
    return { ...s, cols, w, h };
  });
  // Try each row width that fits a whole number of boxes and keep the picture that fills a pane of shape `aspect` best (the largest fit scale).
  const widest = Math.max(...sized.map((s) => s.w));
  const pack = (rowWidth: number) => {
    const boxes: NetBox[] = [];
    const cells: Record<string, { x: number; y: number }> = {};
    let x = 0, y = 0, shelf = 0, width = 0;
    for (const s of sized) {
      if (x > 0 && x + s.w > rowWidth) { x = 0; y += shelf + k.boxGap; shelf = 0; }
      boxes.push({ id: s.id, x: x + s.w / 2, y: y + s.h / 2, w: s.w, h: s.h });
      const gridW = s.cols * k.cellW + (s.cols - 1) * k.gap;
      s.cells.forEach((id, i) => {
        const col = i % s.cols, row = Math.floor(i / s.cols);
        cells[id] = { x: x + (s.w - gridW) / 2 + col * (k.cellW + k.gap) + k.cellW / 2, y: y + k.head + k.pad + row * (k.cellH + k.gap) + k.cellH / 2 };
      });
      x += s.w + k.boxGap; shelf = Math.max(shelf, s.h); width = Math.max(width, x - k.boxGap);
    }
    return { boxes, cells, width, height: y + shelf };
  };
  let best = pack(widest);
  const scale = (p: { width: number; height: number }) => Math.min(k.aspect / p.width, 1 / p.height);
  for (let n = 2; n <= sized.length; n++) {
    const p = pack(n * (widest + k.boxGap));
    if (scale(p) > scale(best)) best = p;
  }
  return best;
}

/** `uhC0kqjU…ucc5`: the start and end of a hash, enough to tell DNAs apart. */
export function shortHash(hash: string): string {
  return hash.length > 16 ? `${hash.slice(0, 9)}…${hash.slice(-4)}` : hash;
}

/** What a cell, its space and its peers are when a cell is hovered or selected: the cell, every cell sharing its DHT, and the cells it knows as peers. */
export function cellFocus(
  cell: string,
  cellSpace: Record<string, string>,
  knows: Array<{ source: string; target: string }>
): { space: string | undefined; sameSpace: string[]; knows: string[] } {
  const space = cellSpace[cell];
  return {
    space,
    sameSpace: Object.keys(cellSpace).filter((id) => id !== cell && cellSpace[id] === space),
    knows: [...new Set(knows.filter((e) => e.source === cell).map((e) => e.target))]
  };
}
