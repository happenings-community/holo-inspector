import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { serveDemo } from '../src/demo.mts';
import { listenErrorMessage, whenListening } from '../src/server.mts';

const BIN = join(import.meta.dir, '..', 'bin', 'holo-inspector.mts');

let blocker: Server;
let busy = 0;
beforeAll(async () => {
  blocker = createServer();
  await new Promise<void>((r) => blocker.listen(0, '127.0.0.1', r));
  busy = (blocker.address() as AddressInfo).port;
});
afterAll(() => blocker.close());

describe('listenErrorMessage', () => {
  it('names the port and the --port flag when the port is busy', () => {
    const m = listenErrorMessage(Object.assign(new Error('x'), { code: 'EADDRINUSE' }), 8765);
    expect(m).toContain('8765');
    expect(m).toContain('--port');
  });

  it('names the port for a refused port and for any other failure', () => {
    expect(listenErrorMessage(Object.assign(new Error('x'), { code: 'EACCES' }), 80)).toContain('80');
    expect(listenErrorMessage(Object.assign(new Error('boom'), { code: 'EOTHER' }), 9)).toContain('boom');
  });
});

describe('whenListening', () => {
  it('resolves once the server is listening', async () => {
    const server = serveDemo(0);
    await whenListening(server, 0);
    expect(server.listening).toBe(true);
    server.close();
  });

  it('rejects, without an unhandled error, when the port is taken', async () => {
    const server = serveDemo(busy);
    await expect(whenListening(server, busy)).rejects.toThrow(new RegExp(`port ${busy} is already in use.*--port`));
    expect(server.listening).toBe(false);
  });
});

describe('the CLI on a busy port', () => {
  it('prints a clear message, never the URL, and exits non-zero', async () => {
    const child = spawn('node', ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', BIN, '--demo', '--port', String(busy), '--no-open']);
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    const code = await new Promise<number | null>((r) => child.on('close', r));
    expect(code).not.toBe(0);
    expect(out).not.toContain('http://');
    expect(err).toContain(`port ${busy} is already in use`);
    expect(err).toContain('--port');
    expect(err).not.toContain('Unhandled');
    expect(err).not.toContain('    at ');
  });

  it('still starts and prints its URL on a free port', async () => {
    const child = spawn('node', ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', BIN, '--demo', '--no-open']);
    const line = await new Promise<string>((resolve) => child.stdout.once('data', (c) => resolve(String(c))));
    child.kill();
    expect(line).toMatch(/^\[holo-inspector\] http:\/\/localhost:\d+\//);
  });
});
