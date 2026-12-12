/**
 * Regenerates the PNGs in docs/src/images: starts the inspector in demo mode
 * (no conductor) and captures each view with Playwright's headless Chromium,
 * at a fixed viewport, in the light and the dark theme. A build-time asset
 * generator, not part of the package.
 *
 *   bunx playwright install chromium   # once
 *   bun run screenshots [--out <dir>]
 *
 * Each shot reloads the page, so none depends on the one before it.
 */
import { mkdirSync, rmSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { serveDemo } from '../src/demo.mts';

const VIEWPORT = { width: 1440, height: 900 };
const THEMES = ['light', 'dark'] as const;

type Theme = (typeof THEMES)[number];

/** The page's debug handle (window.__inspector), as far as the shots use it. */
type Handle = {
  state: { data: unknown; role: string };
  cy: { nodes: (sel?: string) => { map: <T>(f: (n: { id: () => string; data: (k: string) => unknown }) => T) => T[] } };
  net: { nodes: () => { map: <T>(f: (n: { id: () => string }) => T) => T[] } };
  select: (id: string | null, opts?: { centre?: boolean }) => void;
  selectCell: (id: string) => void;
  pushFocus: (id: string) => void;
};
declare global {
  interface Window {
    __inspector: Handle;
  }
}

type Shot = {
  name: string;
  /** What the shot is, for the log. */
  what: string;
  /** Puts the page in the state to capture; returns a clip rectangle, or nothing for the whole page. */
  setup: (page: Page) => Promise<{ x: number; y: number; width: number; height: number } | void>;
};

const settle = (page: Page, ms = 1300) => page.waitForTimeout(ms);

/** Picks a node id by its type (and optional label start) from the graph on screen. */
const nodeId = (page: Page, entryType: string, labelStart = '') =>
  page.evaluate(
    ([type, start]) => {
      const hit = window.__inspector.cy.nodes().map((n) => ({ id: n.id(), t: n.data('entryType'), l: String(n.data('full') ?? n.data('label')), r: Number(n.data('revs')) }));
      const found = hit.filter((n) => n.t === type && n.l.startsWith(start)).sort((a, b) => b.r - a.r)[0];
      if (!found) throw new Error(`no ${type} node on screen`);
      return found.id;
    },
    [entryType, labelStart]
  );

// A DNA switch re-lays the graph and flashes the chain's new rows for 1.6 s: wait it out.
const chooseRole = async (page: Page, role: string) => {
  await page.selectOption('#role', role);
  await settle(page, 2400);
};

/** The Fit button: refits the graph and turns Auto-fit back on. */
const fit = async (page: Page) => {
  await page.click('#fit');
  await settle(page, 1500);
};

const SHOTS: Shot[] = [
  { name: 'overview', what: 'the whole page on the first DNA, nothing selected', setup: async () => {} },
  {
    name: 'entry-graph',
    what: 'the second DNA\'s entry graph, clustered by type',
    setup: async (page) => {
      await chooseRole(page, 'hrea');
    }
  },
  {
    name: 'record-detail',
    what: 'a record selected: detail panel with its revisions and fields',
    setup: async (page) => {
      await chooseRole(page, 'hrea');
      await page.evaluate((id) => window.__inspector.select(id), await nodeId(page, 'Commitment'));
      await settle(page);
      await fit(page);
    }
  },
  {
    name: 'focus',
    what: 'a record and its neighbours in focus, with the breadcrumb',
    setup: async (page) => {
      await chooseRole(page, 'hrea');
      await page.evaluate((id) => window.__inspector.pushFocus(id), await nodeId(page, 'Commitment'));
      await settle(page, 1800);
      await fit(page);
    }
  },
  {
    name: 'source-chain',
    what: 'one member\'s source chain, with an action picked and its record selected',
    setup: async (page) => {
      const cell = await page.evaluate(() => window.__inspector.net.nodes().map((n) => n.id()).sort().filter((id) => id.endsWith('/requests_and_offers'))[1]);
      await page.evaluate((id) => window.__inspector.selectCell(id), cell);
      await settle(page);
      await page.locator('#chain li:not(.dim)').nth(3).click();
      await settle(page);
      await fit(page);
    }
  },
  {
    name: 'network',
    what: 'the network panel: cells by role, peer edges, one cell selected',
    setup: async (page) => {
      const cell = await page.evaluate(() => window.__inspector.net.nodes().map((n) => n.id()).sort()[0]);
      await page.evaluate((id) => window.__inspector.selectCell(id), cell);
      await settle(page);
      // The network panel, its summary line and the first rows of the chain it selected.
      return { x: 0, y: 44, width: 280, height: 520 };
    }
  },
  {
    name: 'network-spaces',
    what: 'the full-size Network view: one box per DHT space, the legend open',
    setup: async (page) => {
      await page.click('#tab-network');
      await settle(page, 1500);
      await page.click('#netlegend summary');
      await settle(page, 800);
    }
  },
  {
    name: 'search',
    what: 'a text search: the matches stay lit and the graph refits on them',
    setup: async (page) => {
      await page.fill('#search', 'Rust');
      await settle(page);
    }
  },
  {
    name: 'filters',
    what: 'grouping and Hide unlinked off, one type taken off the graph, author filter set',
    setup: async (page) => {
      await page.click('#group');
      await settle(page);
      await page.click('#unlinked');
      await settle(page, 1800);
      await page.locator('#types .chip').filter({ hasText: 'ServiceType' }).click();
      await settle(page);
      await page.selectOption('#author', { index: 1 });
      await settle(page, 1800);
    }
  },
  {
    name: 'edge-labels',
    what: 'All edge labels on, naming every field and link',
    setup: async (page) => {
      await chooseRole(page, 'hrea');
      await page.click('#labels');
      await settle(page);
    }
  },
  {
    name: 'legend',
    what: 'the legend open over the graph',
    setup: async (page) => {
      await page.click('#legend summary');
      await settle(page, 600);
    }
  }
];

async function capture(page: Page, base: string, theme: Theme, shot: Shot, out: string): Promise<number> {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem('inspector-theme', t);
    } catch {}
  }, theme);
  await page.goto(base);
  await page.waitForFunction(() => window.__inspector?.state.data);
  await page.click('#live'); // no refresh under the camera
  await settle(page, 2200); // the first layout, and the chain's "fresh" flash
  const clip = await shot.setup(page);
  await page.mouse.move(0, 0);
  const file = join(out, `${shot.name}-${theme}.png`);
  await page.screenshot({ path: file, ...(clip ? { clip } : {}) });
  return statSync(file).size;
}

const outArg = process.argv.indexOf('--out');
const out = resolve(outArg > 0 ? process.argv[outArg + 1] : 'docs/src/images');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const server = serveDemo(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
const browser = await chromium.launch();
try {
  for (const theme of THEMES) {
    // A fresh context per theme: fixed viewport, locale and time zone, so the times on the page do not move.
    const context = await browser.newContext({ viewport: VIEWPORT, locale: 'en-US', timezoneId: 'UTC', deviceScaleFactor: 1 });
    for (const shot of SHOTS) {
      const page = await context.newPage();
      const bytes = await capture(page, base, theme, shot, out);
      console.log(`${shot.name}-${theme}.png  ${(bytes / 1024).toFixed(0)} KB  ${shot.what}`);
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
