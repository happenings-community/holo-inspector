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
  it('never starts the browser when opening is enabled but binding fails', async () => {
    // Intercept spawn synchronously in the child, before the CLI imports it.
    // A detached opener could otherwise outlive the test or launch a real browser.
    const stub = `
      import processes from 'node:child_process';
      import { syncBuiltinESMExports } from 'node:module';
      processes.spawn = () => process.exit(99);
      syncBuiltinESMExports();
    `;
    const child = spawn('node', [
      '--experimental-strip-types', '--import', `data:text/javascript,${encodeURIComponent(stub)}`,
      BIN, '--demo', '--port', String(busy)
    ], { env: { ...process.env, WEB_OPEN: '1' } });
    let err = '';
    child.stderr.on('data', (chunk) => (err += chunk));
    const code = await new Promise<number | null>((resolve, reject) => {
      child.once('error', reject);
      child.once('close', resolve);
    });
    expect(err).toContain(`port ${busy} is already in use`);
    expect(code).toBe(1);
  });

  it('prints a clear message, never the URL, and exits with code 1', async () => {
    const child = spawn('node', ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', BIN, '--demo', '--port', String(busy), '--no-open']);
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    const code = await new Promise<number | null>((r) => child.on('close', r));
    expect(code).toBe(1);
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
