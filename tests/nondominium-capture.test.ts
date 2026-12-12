import { describe, expect, it } from 'bun:test';
import { decode } from '@msgpack/msgpack';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InspectorCapture } from '../src/capture.mts';

// A capture from a real Holochain 0.7 conductor: one Nondominium install with
// cloned `group` and `ndo` cells, and a person's private data (an app entry type
// declared `visibility = "private"`). Uint8Arrays are stored as {"$bytes": base64};
// see the fixture's "note" field.
const raw = readFileSync(join(import.meta.dir, 'fixtures', 'inspector-nondominium.json'), 'utf8');
const fixture = JSON.parse(raw, (_key, value) =>
  value && typeof value === 'object' && typeof value.$bytes === 'string'
    ? new Uint8Array(Buffer.from(value.$bytes, 'base64'))
    : value
) as Omit<InspectorCapture, 'takenAt'> & { note: string };

const SECRET_NAME = 'ALICE-SECRET-LEGAL-NAME';

describe('the Nondominium capture', () => {
  it('has a note saying how it was captured and how cells are keyed', () => {
    expect(fixture.note).toContain('clone_id');
    expect(fixture.note).toContain('PrivatePersonData');
  });

  it('holds two or more cloned cells in apps[].cell_info', () => {
    const cloned = fixture.apps.flatMap((a) =>
      Object.values(a.cell_info).flatMap((infos) => infos.filter((i) => i.type === 'cloned'))
    );
    expect(cloned.length).toBeGreaterThanOrEqual(2);
    const roles = fixture.apps.flatMap((a) =>
      Object.entries(a.cell_info)
        .filter(([, infos]) => infos.some((i) => i.type === 'cloned'))
        .map(([role]) => role)
    );
    expect(roles).toContain('group');
    expect(roles).toContain('ndo');
  });

  it('keys every provisioned or cloned cell by app, role and clone id', () => {
    const keys = Object.keys(fixture.cells);
    expect(keys.some((k) => /\/group\/group\.\d+$/.test(k))).toBe(true);
    expect(keys.some((k) => /\/ndo\/ndo\.\d+$/.test(k))).toBe(true);
    expect(keys.some((k) => k.endsWith('/nondominium/provisioned'))).toBe(true);
  });

  describe('the private entry (PrivatePersonData, visibility = "private")', () => {
    const key = Object.keys(fixture.cells).find((k) => k.endsWith('/nondominium/provisioned'))!;
    const dump = fixture.cells[key];
    const records = dump.source_chain_dump.records as Array<{
      action: { header: { action_seq: number }; data: { type: string; entry_type?: { App?: { visibility: string } } } };
      entry?: { entry_type: string; entry: Uint8Array };
    }>;
    const privateRecord = records.find((r) => r.action.data.entry_type?.App?.visibility === 'Private');

    it("is in the author's source chain with its content: dumpFullState returns it", () => {
      expect(privateRecord).toBeDefined();
      expect(privateRecord!.entry?.entry_type).toBe('App');
      const content = decode(privateRecord!.entry!.entry) as { legal_name: string; email: string };
      expect(content.legal_name).toBe(SECRET_NAME);
      expect(content.email).toBe('alice-secret@example.org');
    });

    it('is nowhere else in the dump (the integrated ops, untrimmed, carry none of it)', () => {
      const needle = Buffer.from(SECRET_NAME);
      let hits = 0;
      const walk = (value: unknown): void => {
        if (value instanceof Uint8Array) hits += Buffer.from(value).includes(needle) ? 1 : 0;
        else if (value && typeof value === 'object') Object.values(value).forEach(walk);
      };
      walk(dump);
      expect(hits).toBe(1);
    });
  });
});
