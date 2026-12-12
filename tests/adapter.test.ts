import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  composeZomeNames,
  configOf,
  genericAdapter,
  roleLabel,
  zomeNamesFromSource,
  type InspectorAdapter
} from '../src/adapter.mts';
import { HREA_ENTRY_TYPES, HREA_LINK_TYPES, hreaFragment, hreaZomeNames } from '../src/fragments/hrea.mts';
import { entryTypeName, zomeTypes } from '../src/types.mts';

const ROOT = join(import.meta.dir, '..');
const FIXTURE_ZOMES = join(import.meta.dir, 'fixtures', 'zomes');

const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)]));

describe('the inspector core knows no app', () => {
  it('names a type by its index when no adapter knows the zome', () => {
    const types = zomeTypes(['nondominium_integrity'], genericAdapter.zomeNames);
    expect(entryTypeName(types, 0, 2)).toBe('nondominium_integrity #2');
  });

  it('labels a role by its own name when the adapter has nothing for it', () => {
    expect(roleLabel(genericAdapter, 'resource')).toBe('resource');
    expect(genericAdapter.defaultRole).toBeUndefined();
  });

  it('keeps every R&O and hREA name out of the core files, the hREA fragment and the demo capture excepted', () => {
    // The demo capture (src/demo/*.json) is real data from a real hApp: it names its roles and zomes.
    const core = [...filesUnder(join(ROOT, 'src')), ...filesUnder(join(ROOT, 'bin'))].filter(
      (f) => !f.endsWith(join('fragments', 'hrea.mts')) && !f.includes(join('src', 'demo') + '/')
    );
    expect(core.length).toBeGreaterThan(8);
    for (const path of core) {
      const file = relative(ROOT, path);
      const src = readFileSync(path, 'utf8');
      expect({ file, hits: src.match(/requests_and_offers|hrea_integrity|\bhREA\b|R&amp;O|R&O/g) ?? [] }).toEqual({ file, hits: [] });
    }
  });
});

describe('zomeNamesFromSource', () => {
  const names = zomeNamesFromSource(FIXTURE_ZOMES);

  it('reads a zome crate\'s type enums, in declaration order, by the zome name minus _integrity', () => {
    const types = zomeTypes(['users_organizations_integrity'], names);
    expect(types[0].entries).toEqual(['User', 'Organization']);
    expect(types[0].links.length).toBeGreaterThan(0);
  });

  it('also finds a zome named exactly as its crate directory', () => {
    expect(names('offers')?.entries).toContain('Offer');
  });

  it('knows nothing of a zome with no source, so the page falls back to its index', () => {
    expect(names('no_such_integrity')).toBeNull();
  });
});

describe('the hREA fragment', () => {
  it('names hREA types for hrea_integrity and no other zome', () => {
    const types = zomeTypes(['hrea_integrity'], hreaZomeNames);
    expect(types[0].entries).toContain('Commitment');
    expect(types[0].links).toContain('CommitmentToFulfillingEconomicEvents');
    expect(hreaZomeNames('offers_integrity')).toBeNull();
    expect(hreaFragment.entries).toBe(HREA_ENTRY_TYPES);
    expect(hreaFragment.links).toBe(HREA_LINK_TYPES);
  });

  it('combines with a source reader: the first source that knows the zome wins', () => {
    const names = composeZomeNames(hreaZomeNames, zomeNamesFromSource(FIXTURE_ZOMES));
    expect(names('hrea_integrity')?.entries).toBe(HREA_ENTRY_TYPES);
    expect(names('users_organizations_integrity')?.entries).toEqual(['User', 'Organization']);
    expect(names('unknown_integrity')).toBeNull();
  });
});

describe('an adapter', () => {
  const adapter: InspectorAdapter = {
    title: 'Example inspector',
    roles: { main: { label: 'Main app', colour: '#4720b7' }, hrea: { label: 'hREA', colour: '#0ea5e9' } },
    defaultRole: 'main',
    zomeNames: composeZomeNames(hreaZomeNames, zomeNamesFromSource(FIXTURE_ZOMES))
  };

  it('gives the page its title, its role labels and the role to open on', () => {
    expect(roleLabel(adapter, 'hrea')).toBe('hREA');
    expect(roleLabel(adapter, 'main')).toBe('Main app');
    expect(roleLabel(adapter, 'clone')).toBe('clone');
    expect(adapter.defaultRole).toBe('main');
  });

  it('is sent to the page without its functions', () => {
    const config = configOf(adapter);
    expect(config).toEqual({ title: 'Example inspector', roles: adapter.roles, defaultRole: 'main' });
    expect('zomeNames' in config).toBe(false);
  });
});
