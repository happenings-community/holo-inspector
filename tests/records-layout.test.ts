import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InspectorCapture } from '../src/capture.mts';
import { demoGraph, parseWithBytes } from '../src/demo.mts';
import { graphFromCapture, type GraphState } from '../src/server.mts';
import { clusteredLayout, collapseTypes, fitView, LABEL, labelSize, visibleGraph, VIEW, type Graph } from '../src/view.mts';

// The Records graph of every DNA in the two real captures, laid out as the page does by default
// (unlinked records off, large types grouped), for the canvas a 1248x743 window leaves it.
const PANE = { width: 578, height: 383 };

const nondominium = {
  ...(parseWithBytes(readFileSync(join(import.meta.dir, 'fixtures', 'inspector-nondominium.json'), 'utf8')) as object),
  takenAt: 0
} as InspectorCapture;

const defaultView = (g: GraphState['roles'][string]): Graph =>
  collapseTypes(visibleGraph(g as unknown as Graph, { hiddenTypes: new Set(), hideUnlinked: true }), { threshold: 6, expanded: new Set() });

const fixtures: Array<[string, GraphState]> = [
  ['R&O demo', await demoGraph()],
  ['Nondominium', await graphFromCapture(nondominium, async () => [])]
];

/** The box the layout fills, with the room the labels hang into (a label sits under its node). */
function box(graph: Graph, opts: Parameters<typeof clusteredLayout>[1]) {
  const { positions } = clusteredLayout(graph, opts);
  const ps = [...positions.values()];
  const x1 = Math.min(...ps.map((p) => p.x)) - 59;
  const x2 = Math.max(...ps.map((p) => p.x)) + 59;
  const y1 = Math.min(...ps.map((p) => p.y)) - 9;
  const y2 = Math.max(...ps.map((p) => p.y)) + 55;
  return { x1, y1, w: x2 - x1, h: y2 - y1 };
}

describe('the Records graph, laid out for its canvas', () => {
  for (const [name, state] of fixtures) {
    for (const [role, g] of Object.entries(state.roles)) {
      const graph = defaultView(g);
      if (!graph.nodes.length) continue;

      it(`${name} / ${role}: fits at a zoom that keeps every label at 11 px or more`, () => {
        const { zoom } = fitView(box(graph, { pane: PANE }), PANE.width, PANE.height);
        expect(labelSize(zoom) * zoom).toBeGreaterThanOrEqual(11);
      });

      it(`${name} / ${role}: fills the pane along the axis that binds it, unless the zoom ceiling stops it`, () => {
        const b = box(graph, { pane: PANE });
        const { zoom } = fitView(b, PANE.width, PANE.height);
        const fill = Math.max((b.w * zoom) / (PANE.width - 2 * VIEW.padding), (b.h * zoom) / (PANE.height - 2 * VIEW.padding));
        expect(zoom === VIEW.fitCeiling || fill >= 0.99).toBe(true);
      });

      it(`${name} / ${role}: never fits smaller than the layout packed for no pane in particular`, () => {
        const packed = fitView(box(graph, { pane: PANE }), PANE.width, PANE.height).zoom;
        const blind = fitView(box(graph, {}), PANE.width, PANE.height).zoom;
        expect(packed).toBeGreaterThanOrEqual(blind - 1e-9);
      });
    }
  }

  it('is the same for the same graph and pane', () => {
    const graph = defaultView(fixtures[0][1].roles.requests_and_offers);
    expect(clusteredLayout(graph, { pane: PANE }).positions).toEqual(clusteredLayout(graph, { pane: PANE }).positions);
  });

  it('packs a wide pane wide and a tall pane tall', () => {
    const graph = defaultView(fixtures[0][1].roles.requests_and_offers);
    const wide = box(graph, { pane: { width: 1200, height: 400 } });
    const tall = box(graph, { pane: { width: 400, height: 1200 } });
    expect(wide.w / wide.h).toBeGreaterThan(tall.w / tall.h);
  });

  it('holds a label to the cell it hangs in', () => {
    expect(LABEL.width).toBeLessThan(118);
    expect(LABEL.lines).toBe(2);
  });
});
